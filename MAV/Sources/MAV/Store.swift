import SwiftUI
import ActivityKit
import Observation
import MAVShared

// MARK: - Models (mirror console/server.py)

struct ChatMessage: Codable, Identifiable, Equatable {
    let id: String
    let from: String          // "resident" | "manager" | "system"
    let text: String
    let ts: Double
    var ticketID: String?
}

struct Ticket: Codable, Identifiable, Equatable {
    let id: String
    var title: String
    var location: String
    var category: String
    var status: String        // raised | assigned | on_way | arrived | done | rated
    var tech: String?
    var techRole: String?
    var etaTs: Double?
    var slaMinutes: Int
    var createdTs: Double
    var source: String        // chat | 3d
    var note: String?
    var rating: Int?

    var eta: Date? { etaTs.map { Date(timeIntervalSince1970: $0) } }
    var created: Date { Date(timeIntervalSince1970: createdTs) }
    var slaDue: Date { created.addingTimeInterval(Double(slaMinutes) * 60) }
    var isOpen: Bool { !["done", "rated"].contains(status) }
    var stepIndex: Int { ["raised", "assigned", "on_way", "arrived", "done", "rated"].firstIndex(of: status) ?? 0 }

    /// One wording per status, shared by the app, notifications and the Live Activity.
    var techName: String { tech ?? "Technician" }
    var statusHeadline: String {
        switch status {
        case "assigned": "\(techName) is assigned"
        case "on_way": "\(techName) is on the way"
        case "arrived": "\(techName) has arrived"
        case "done", "rated": "Fixed"
        default: "Raised"
        }
    }
}

struct Guest: Codable, Identifiable, Equatable {
    let id: String
    var name: String
    var detail: String
    var status: String        // waiting | approved | declined
    var ts: Double
}

struct SkyStatus: Codable, Equatable {
    var status: String        // open | caution | closed
    var windKmh: Int
    var tempC: Int
    var aqi: Int
    var note: String
    var capacityNow: Int
    var capacityMax: Int
    static let placeholder = SkyStatus(status: "open", windKmh: 12, tempC: 24, aqi: 48, note: "Calm and clear", capacityNow: 18, capacityMax: 60)
}

struct Booking: Codable, Identifiable, Equatable {
    let id: String
    var title: String
    var when: String
    var place: String
    var icon: String
}

struct Notice: Codable, Identifiable, Equatable {
    let id: String
    var title: String
    var body: String
    var ts: Double
}

struct ConsoleState: Codable {
    var version: Int
    var chat: [ChatMessage]
    var tickets: [Ticket]
    var guest: Guest?
    var sky: SkyStatus
    var bookings: [Booking]
    var notices: [Notice]?
}

// MARK: - Store

@MainActor
@Observable
final class AppStore {
    var community: Community = .iris
    var signedIn = false
    var residentName = "Ananya Rao"
    var firstName: String { residentName.components(separatedBy: " ").first ?? residentName }

    var chat: [ChatMessage] = []
    var tickets: [Ticket] = []
    var guest: Guest?
    var sky: SkyStatus = .placeholder
    var bookings: [Booking] = []
    var connected = false
    var version = -1
    var managerTyping = false

    var consoleURL: String {
        didSet { UserDefaults.standard.set(consoleURL, forKey: ConsoleConfig.key) }
    }

    private var pollTask: Task<Void, Never>?
    private var startedGuestActivities = Set<String>()
    private var techActivityState: [String: String] = [:]

    init() {
        consoleURL = UserDefaults.standard.string(forKey: ConsoleConfig.key) ?? Self.defaultConsole
        if consoleURL == "http://192.168.1.10:5700" { consoleURL = Self.defaultConsole }
    }

    /// The presenter's laptop on the demo Wi-Fi (editable in Profile → Demo console).
    static let defaultConsole = "http://192.168.2.178:5700"

    // What we have already notified about, so each event notifies once.
    private var seenMessageIDs = Set<String>()
    private var seenTicketStatus: [String: String] = [:]
    private var seenNoticeIDs = Set<String>()
    private var seenGuestIDs = Set<String>()
    private var primed = false

    private func notifyChanges(_ s: ConsoleState) {
        let c = community
        defer { primed = true }
        for m in s.chat where !seenMessageIDs.contains(m.id) {
            seenMessageIDs.insert(m.id)
            guard primed else { continue }
            if m.from == "manager" { Notifier.shared.post(title: c.manager.name, body: m.text, thread: "chat") }
            if m.from == "system" { Notifier.shared.post(title: "\(c.name) · Request confirmed", body: m.text, thread: "chat") }
        }
        for t in s.tickets {
            let prev = seenTicketStatus[t.id]
            seenTicketStatus[t.id] = t.status
            guard primed, prev != nil, prev != t.status else { continue }
            let body: String? = switch t.status {
            case "assigned": "\(t.statusHeadline). Arriving in about \(max(1, Int((t.eta?.timeIntervalSinceNow ?? 600) / 60))) min."
            case "on_way", "arrived": "\(t.statusHeadline)."
            case "done": "Fixed. Tap to rate."
            default: nil
            }
            if let body { Notifier.shared.post(title: t.title, body: body, thread: "tickets") }
        }
        if let g = s.guest, !seenGuestIDs.contains(g.id) {
            seenGuestIDs.insert(g.id)
            if primed, g.status == "waiting" {
                Notifier.shared.post(title: "\(g.name) is at the gate", body: g.detail, thread: "gate")
            }
        }
        for n in s.notices ?? [] where !seenNoticeIDs.contains(n.id) {
            seenNoticeIDs.insert(n.id)
            if primed { Notifier.shared.post(title: "\(c.name) · \(n.title)", body: n.body, thread: "notices") }
        }
    }

    // MARK: Polling (1 s; good enough for a live room demo, WebSockets in production)

    func startPolling() {
        pollTask?.cancel()
        pollTask = Task { [weak self] in
            while !Task.isCancelled {
                await self?.refresh()
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    func refresh() async {
        guard let url = URL(string: consoleURL + "/api/state?community=\(community.id)") else { return }
        do {
            var req = URLRequest(url: url); req.timeoutInterval = 3
            let (data, _) = try await URLSession.shared.data(for: req)
            let s = try JSONDecoder.mav.decode(ConsoleState.self, from: data)
            connected = true
            guard s.version != version else { return }
            if signedIn { notifyChanges(s) }
            let hadManagerCount = chat.filter { $0.from == "manager" }.count
            version = s.version
            withAnimation(community.motionSpring) {
                chat = s.chat; tickets = s.tickets; guest = s.guest; sky = s.sky; bookings = s.bookings
            }
            if chat.filter({ $0.from == "manager" }).count > hadManagerCount { managerTyping = false; Haptics.soft() }
            syncLiveActivities()
        } catch {
            connected = false
        }
    }

    // MARK: Actions → console

    func send(_ text: String) async {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        managerTyping = true
        await post("api/chat", ["from": "resident", "text": t, "community": community.id])
        await refresh()
    }

    func raiseTicket(title: String, location: String, category: String, note: String) async {
        await post("api/tickets", ["title": title, "location": location, "category": category, "note": note, "source": "3d", "community": community.id])
        await refresh()
    }

    func rate(_ ticket: Ticket, stars: Int) async {
        await post("api/tickets/\(ticket.id)", ["status": "rated", "rating": stars])
        await refresh()
    }

    func decideGuest(_ allow: Bool) async {
        guard let g = guest else { return }
        await post("api/guest/decision", ["id": g.id, "decision": allow ? "approved" : "declined"])
        for a in Activity<MAVActivityAttributes>.activities where a.attributes.refID == g.id {
            let st = MAVActivityAttributes.ContentState(headline: allow ? "Guest let in" : "Guest declined",
                                                        detail: allow ? "Lift waiting at the lobby" : "Gate informed",
                                                        status: allow ? "approved" : "declined")
            await a.end(ActivityContent(state: st, staleDate: nil), dismissalPolicy: .after(.now + 6))
        }
        await refresh()
    }

    func switchCommunity(_ c: Community) {
        withAnimation(.easeInOut(duration: 0.6)) { community = c }
        version = -1
        primed = false   // don't replay the other world's history as notifications
        Task { await refresh() }
    }

    private func post(_ path: String, _ body: [String: Any]) async {
        guard let url = URL(string: consoleURL + "/" + path) else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 4
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        _ = try? await URLSession.shared.data(for: req)
    }

    // MARK: Live Activities (lock screen + Dynamic Island)

    private func syncLiveActivities() {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }

        if let g = guest, g.status == "waiting", !startedGuestActivities.contains(g.id) {
            startedGuestActivities.insert(g.id)
            Haptics.alert()
            let attrs = MAVActivityAttributes(kind: .guest, refID: g.id, community: community.name, accentHex: community.accentHex)
            let st = MAVActivityAttributes.ContentState(headline: "\(g.name) is at the gate", detail: g.detail, status: "waiting")
            _ = try? Activity.request(attributes: attrs, content: ActivityContent(state: st, staleDate: .now + 600))
        }

        for t in tickets {
            let prev = techActivityState[t.id]
            guard prev != t.status else { continue }
            techActivityState[t.id] = t.status
            let existing = Activity<MAVActivityAttributes>.activities.first { $0.attributes.refID == t.id }
            switch t.status {
            case "assigned", "on_way", "arrived":
                let st = MAVActivityAttributes.ContentState(headline: t.statusHeadline, detail: "\(t.title) · \(t.location)",
                                                            status: t.status, eta: t.status == "arrived" ? nil : t.eta)
                if let a = existing {
                    Task { await a.update(ActivityContent(state: st, staleDate: nil)) }
                } else if prev == nil || prev == "raised" {
                    let attrs = MAVActivityAttributes(kind: .technician, refID: t.id, community: community.name, accentHex: community.accentHex)
                    _ = try? Activity.request(attributes: attrs, content: ActivityContent(state: st, staleDate: nil))
                }
            case "done", "rated":
                if let a = existing {
                    let st = MAVActivityAttributes.ContentState(headline: "Fixed", detail: t.title, status: "done")
                    Task { await a.end(ActivityContent(state: st, staleDate: nil), dismissalPolicy: .after(.now + 20)) }
                }
            default: break
            }
        }
    }
}

extension JSONDecoder {
    static let mav: JSONDecoder = {
        JSONDecoder()   // server sends camelCase keys
    }()
}

enum Haptics {
    static func soft() { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }
    static func tap() { UISelectionFeedbackGenerator().selectionChanged() }
    static func alert() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
}
