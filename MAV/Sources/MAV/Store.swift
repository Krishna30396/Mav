import SwiftUI
import ActivityKit
import Observation
import MAVShared

// MARK: - Models (mirror console/server.py, docs/api-contract-v2.md §3)
// The v1 fields keep their v1 types; every v2 field is optional, so an older console still decodes.

/// A member of staff, a family member or the escalation contact. `photoUrl` nil = show the monogram.
struct Person: Codable, Equatable, Hashable {
    var id: String?
    var name: String
    var role: String?
    var kind: String?
    var initials: String?
    var photoUrl: String?
    var message: String?
    var trade: String?

    var monogram: String { initials ?? name.initials }
    var firstName: String { name.split(separator: " ").first.map(String.init) ?? name }
}

struct ChatMessage: Codable, Identifiable, Equatable {
    let id: String
    let from: String          // "resident" | "manager" | "system"
    let text: String
    let ts: Double
    var kind: String?         // text | booking | ticket | promise
    var ticketID: String?
    var bookingId: String?
    var promiseId: String?
    var queryId: String?
}

/// The exact fitting a repair is about (the 3D tap): id, label and room.
struct TicketFixture: Codable, Equatable {
    var id: String
    var label: String?
    var room: String?
}

struct TicketEvent: Codable, Equatable {
    var status: String
    var label: String
    var ts: Double
    var by: String?
}

struct TicketCompletion: Codable, Equatable {
    var photoUrl: String?
    var note: String?
    var ts: Double?
    var by: String?
}

struct TicketConfirmation: Codable, Equatable {
    var fixed: Bool
    var ts: Double?
    var note: String?
}

struct TicketEscalation: Codable, Equatable {
    var level: Int?
    var ts: Double?
    var reason: String?
    var to: Person?
}

/// Where in the 3D home a repair is (v3: the tapped room and surface).
struct TicketRoom: Codable, Equatable {
    var id: String?
    var name: String?
}

/// One of the server's five stages: Received → Assigned → On the way → Arrived → Done.
struct TicketStage: Codable, Equatable {
    var id: String
    var label: String
    var reached: Bool
}

struct Ticket: Codable, Identifiable, Equatable {
    let id: String
    var title: String
    var location: String
    var category: String
    var status: String        // raised | assigned | on_way | arrived | done | rated | cancelled
    var tech: String?
    var techRole: String?
    var etaTs: Double?
    var slaMinutes: Double?   // the demo response time can be half a minute
    var createdTs: Double
    var source: String        // chat | 3d | plan | qr
    var note: String?
    var rating: Int?
    // v2
    var kind: String?         // repair | service
    var statusLabel: String?
    var fixture: TicketFixture?
    var photoUrl: String?
    var technician: Person?
    var slaDueTs: Double?
    var slaState: String?     // ok | due_soon | lapsed | met | missed
    var escalated: Bool?
    var escalation: TicketEscalation?
    var escalatedTo: String?
    var timeline: [TicketEvent]?
    var completion: TicketCompletion?
    var confirmation: TicketConfirmation?
    var ratingComment: String?
    var reopenCount: Int?
    var scheduledTs: Double?
    var when: String?
    // v3 (console phase 3): the 3D tap, the five stages and the escalation level
    var room: TicketRoom?
    var surface: String?
    var stage: String?
    var stages: [TicketStage]?
    var escalationLevel: Int?
    var messageId: String?

    static let repairCategories: Set<String> = ["Electrical", "Plumbing", "HVAC", "Carpentry"]

    /// Only repairs get the technician Live Activity, the Raised → Fixed steps, the confirm step and the rating.
    var isRepair: Bool {
        if let kind { return kind == "repair" }
        return source == "3d" || Self.repairCategories.contains(category)
    }
    var eta: Date? { etaTs.map { Date(timeIntervalSince1970: $0) } }
    var created: Date { Date(timeIntervalSince1970: createdTs) }
    var slaDue: Date { Date(timeIntervalSince1970: slaDueTs ?? (createdTs + (slaMinutes ?? 240) * 60)) }
    var isOpen: Bool { !["done", "rated", "cancelled"].contains(status) }
    var isEscalated: Bool { escalation != nil || escalated == true }
    var stepIndex: Int { ["raised", "assigned", "on_way", "arrived", "done", "rated"].firstIndex(of: status) ?? 0 }
    /// The technician, from the v2 object or the v1 strings.
    var person: Person? { technician ?? tech.map { Person(name: $0, role: techRole) } }

    /// One wording per status, shared by the app, notifications and the Live Activity.
    var techName: String { person?.name ?? tech ?? "Technician" }
    var statusHeadline: String {
        switch status {
        case "assigned": "\(techName) is assigned"
        case "on_way": "\(techName) is on the way"
        case "arrived": "\(techName) has arrived"
        case "done", "rated": isRepair ? "Fixed" : "Done"
        case "cancelled": "Cancelled"
        default: isRepair ? "Raised" : "Received"
        }
    }
    /// What the fitting is called, without the issue: "Pendant light".
    var subject: String { fixture?.label ?? title.components(separatedBy: ":").first ?? title }

    // MARK: The live card (the server's stages first, the status as the fallback for an older console)

    static let defaultStages = ["Received", "Assigned", "On the way", "Arrived", "Done"]
    var stageLabels: [String] {
        guard let stages, stages.count == 5 else { return Self.defaultStages }
        return stages.map(\.label)
    }
    /// 0…4: how far along the five stages it is.
    var stageIndex: Int {
        if let stages, !stages.isEmpty { return max(0, (stages.lastIndex(where: \.reached) ?? 0)) }
        return min(stepIndex, 4)
    }
    var liveLabel: String { statusLabel ?? stageLabels[stageIndex] }
    /// The room it is in: the 3D tap's room, the fitting's room, or the first part of the location.
    var roomName: String? { room?.name ?? fixture?.room ?? location.components(separatedBy: " · ").first }

    var level: Int { escalationLevel ?? escalation?.level ?? (isEscalated ? 1 : 0) }
    /// One gentle line: "Taking longer than promised · Meera is on it", and at level 2
    /// "… · Sanjay Menon, Head of Facilities, is on it". The names come from escalation.to.
    func escalationLine(fallback: String) -> String? {
        guard isOpen, level > 0 else { return nil }
        return "Taking longer than promised · \(escalationWho(fallback: fallback)) is on it"
    }
    func escalationWho(fallback: String) -> String {
        guard let to = escalation?.to else { return fallback }
        if level >= 2 { return to.role.map { "\(to.name), \($0)," } ?? to.name }
        // a person by first name; a desk ("Wave Concierge") by its name
        return (to.role ?? "").lowercased().contains("desk") ? to.name : to.firstName
    }
}

struct Guest: Codable, Identifiable, Equatable {
    let id: String
    var name: String
    var detail: String
    var status: String        // waiting | approved | declined
    var ts: Double
    var inviteId: String?
    var host: String?
    var windowLabel: String?
    var decidedTs: Double?

    /// The gate's detail cut to two parts: "Invited by Ananya · Gate 2".
    var shortDetail: String {
        detail.components(separatedBy: " · ").filter { !$0.localizedCaseInsensitiveContains("verified") }
            .prefix(2).joined(separator: " · ")
    }
}

struct SkyStatus: Codable, Equatable {
    var status: String        // open | caution | closed
    var windKmh: Int
    var tempC: Int
    var aqi: Int
    var note: String
    var capacityNow: Int
    var capacityMax: Int
    // v2: the live feed
    var conditions: String?
    var weatherCode: Int?
    var gustKmh: Int?
    var humidity: Int?
    var isDay: Bool?
    var sunriseLabel: String?
    var sunsetLabel: String?
    var openUntil: String?
    var mode: String?         // live | manual
    var source: String?       // live | cached | console
    var updatedTs: Double?

    static let placeholder = SkyStatus(status: "open", windKmh: 12, tempC: 24, aqi: 48, note: "Calm and clear", capacityNow: 18, capacityMax: 60)

    /// "Clear · 22° · wind 7 km/h"
    var liveLine: String {
        let weather = [conditions, "\(tempC)°"].compactMap { $0 }.joined(separator: " · ")
        return "\(weather) · wind \(windKmh) km/h"
    }
    var updated: Date? { updatedTs.map { Date(timeIntervalSince1970: $0) } }
}

struct Booking: Codable, Identifiable, Equatable {
    let id: String
    var title: String
    var when: String
    var place: String
    var icon: String
    // v2
    var status: String?       // requested | confirmed | cancelled
    var startTs: Double?
    var guests: Int?
    var note: String?

    var isConfirmed: Bool { (status ?? "confirmed") == "confirmed" }
    var isCancelled: Bool { status == "cancelled" }
}

struct Notice: Codable, Identifiable, Equatable {
    let id: String
    var title: String
    var body: String
    var ts: Double
    var dateLabel: String?
    var sample: Bool?
}

struct Invite: Codable, Identifiable, Equatable {
    let id: String
    var name: String
    var host: String?
    var hostHome: String?
    var windowStartTs: Double
    var windowEndTs: Double
    var windowLabel: String
    var note: String?
    var code: String?
    var codeDisplay: String?
    var status: String        // invited | arrived | approved | declined | cancelled | expired
    var createdTs: Double?
    var arrivedTs: Double?
    var decidedTs: Double?
    var gateEventId: String?
    var link: String?
    var url: String?

    var shareURL: URL? { url.flatMap(URL.init(string:)) }
    var statusText: String {
        switch status {
        case "arrived": "At the gate"
        case "approved": "Let in"
        case "declined": "Declined"
        case "cancelled": "Cancelled"
        case "expired": "Expired"
        default: "Invited"
        }
    }
}

/// One line of the day's plans on Home.
struct Plan: Codable, Identifiable, Equatable {
    let id: String
    var type: String          // booking | visit | service
    var title: String
    var timeLabel: String
    var startTs: Double
    var place: String?
    var icon: String?
    var status: String?
}

struct Evidence: Codable, Identifiable, Equatable, Hashable {
    let id: String
    var type: String          // certificate | photo
    var title: String
    var url: String?
    var pdfUrl: String?
    var asset: String?
    var sample: Bool?
}

/// A Promise Ledger item.
struct LedgerItem: Codable, Identifiable, Equatable {
    let id: String
    var category: String      // Your home | Tower | Community
    var categoryLabel: String?
    var title: String
    var detail: String?
    var status: String?
    var deliveredOn: String?
    var signedOffBy: String?
    var evidenceSummary: String?
    var heroAsset: String?
    var heroUrl: String?
    var evidence: [Evidence]?
    var queryState: String?   // nil | open | answered
    var openQueries: Int?

    var isDelivered: Bool { (status ?? "delivered") == "delivered" }
}

struct PromiseQuery: Codable, Identifiable, Equatable {
    let id: String
    var promiseId: String
    var promiseTitle: String?
    var text: String
    var from: String?
    var status: String        // open | answered
    var ts: Double
    var answer: String?
    var answeredTs: Double?
    var answeredBy: String?
}

struct People: Codable, Equatable {
    var manager: Person?
    var technicians: [Person]?
    var estateManager: Person?
}

struct Resident: Codable, Equatable {
    var name: String
    var firstName: String?
    var role: String?
    var phoneMasked: String?
    var initials: String?
}

struct HomeInfo: Codable, Equatable {
    var community: String?
    var label: String
    var tower: String?
    var unit: String?
    var code: String?
    var type: String?
    var address: String?
    var modelled: Bool?
}

struct FamilyMember: Codable, Identifiable, Equatable {
    let id: String
    var name: String
    var relation: String?
    var initials: String?
    var photoUrl: String?
    var status: String? = nil     // where they are now ("At home", "At school · back 3:30"), shown on Home
}

struct Vehicle: Codable, Identifiable, Equatable {
    let id: String
    var make: String
    var model: String
    var colour: String?
    var plate: String?
    var parking: String?
}

struct Profile: Codable, Equatable {
    var sample: Bool?
    var resident: Resident?
    var home: HomeInfo?
    var family: [FamilyMember]?
    var vehicles: [Vehicle]?
}

struct ConsoleSettings: Codable, Equatable {
    var demoSlaMinutes: Double?
}

struct ConsoleState: Codable {
    var version: Int
    var chat: [ChatMessage]
    var tickets: [Ticket]
    var guest: Guest?
    var sky: SkyStatus
    var bookings: [Booking]
    var notices: [Notice]?
    // v2
    var serverTime: Double?
    var invites: [Invite]?
    var plansToday: [Plan]?
    var plansUpcoming: [Plan]?
    var promises: [LedgerItem]?
    var promiseCategories: [String]?
    var queries: [PromiseQuery]?
    var people: People?
    var profile: Profile?
    var settings: ConsoleSettings?
}

private struct VersionProbe: Decodable { let version: Int }
private struct UpdatesProbe: Decodable { let version: Int; let changed: Bool? }

/// A message the resident wrote that the console has not acknowledged yet.
struct OutgoingMessage: Identifiable, Equatable {
    let id: String
    let text: String
    let ts: Double
    var failed: Bool
}

/// The outcome of a write to the console: HTTP status (0 = no answer) and the JSON body.
struct PostResult {
    let status: Int
    let json: [String: Any]?
    var ok: Bool { status == 200 && (json?["ok"] as? Bool ?? true) }

    func decode<T: Decodable>(_ type: T.Type, key: String) -> T? {
        guard let obj = json?[key], JSONSerialization.isValidJSONObject(obj),
              let data = try? JSONSerialization.data(withJSONObject: obj) else { return nil }
        return try? JSONDecoder.mav.decode(T.self, from: data)
    }
}

// MARK: - Store

@MainActor
@Observable
final class AppStore {
    var community: Community = .iris
    var signedIn = false {
        // re-read the state on sign-in, so the first console event afterwards notifies
        didSet { if signedIn && !oldValue { version = -1 } }
    }
    var residentName: String { profile?.resident?.name ?? "Ananya Rao" }
    var firstName: String { profile?.resident?.firstName ?? residentName.components(separatedBy: " ").first ?? residentName }

    var chat: [ChatMessage] = []
    var tickets: [Ticket] = []
    var guest: Guest?
    var sky: SkyStatus = .placeholder
    var bookings: [Booking] = []
    var notices: [Notice] = []
    var invites: [Invite] = []
    var plansToday: [Plan] = []
    var plansUpcoming: [Plan] = []
    var promises: [LedgerItem]?
    var promiseCategories: [String] = ["Your home", "Tower", "Community"]
    var queries: [PromiseQuery] = []
    var people: People?
    var profile: Profile?
    var settings: ConsoleSettings?
    var connected = false
    var version = -1
    /// The typing dots: only while a reply is plausible (cleared by the reply, or after 20 s).
    private(set) var managerTyping = false
    private var typingTask: Task<Void, Never>?

    private func showTyping() {
        managerTyping = true
        typingTask?.cancel()
        typingTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(20))
            guard !Task.isCancelled else { return }
            self?.managerTyping = false
        }
    }

    private func clearTyping() {
        typingTask?.cancel()
        typingTask = nil
        managerTyping = false
    }

    /// Messages on their way to the console, or that failed to reach it (shown in the thread with a retry).
    var outbox: [OutgoingMessage] = []
    /// The guest decision is in flight, or did not reach the console.
    var decidingGuest = false
    var guestDecisionError: String?

    /// Calm copy for any write that did not reach the console.
    static let notSent = "Not sent yet. Check your connection and try again."

    // navigation shared by every screen (the floating tab bar, and service tiles that jump between tabs)
    var tab: Tab = .home
    var tabBarHidden = false
    /// What the resident has booked from the app (confirmed at once; shown in Your plans until the console has it too).
    var booked: [Booking] = []
    /// The confirmation on screen after a booking (Root shows it as a sheet).
    var lastBooked: BookedConfirmation?

    /// Books straight away: confirmed in the console, a confirmation on screen, and an event in the phone's calendar.
    func book(_ title: String, when: String, start: Date, minutes: Int, place: String, guests: Int? = nil, icon: String = "calendar") async {
        guard !booked.contains(where: { $0.title == title && $0.when == when }) else { return }
        let local = Booking(id: "app-\(UUID().uuidString.prefix(6))", title: title, when: when, place: place, icon: icon,
                            status: "confirmed", startTs: start.timeIntervalSince1970, guests: guests)
        booked.insert(local, at: 0)
        Haptics.success()
        var conf = BookedConfirmation(title: title, when: when, place: place, icon: icon, calendar: .adding)
        lastBooked = conf
        var body: [String: Any] = ["title": title, "when": when, "place": place, "icon": icon, "status": "confirmed",
                                   "startTs": start.timeIntervalSince1970, "source": "app", "community": community.id]
        if let guests { body["guests"] = guests }
        async let sent = post("api/bookings", body)
        conf.calendar = await CalendarSync.add(title: title, start: start, minutes: minutes, place: place,
                                               note: "Booked with MAV · \(community.name). \(community.manager.shortAtStart) has the details.")
        if lastBooked?.id == conf.id { lastBooked = conf }
        let r = await sent
        if r.ok, let saved = r.decode(Booking.self, key: "booking"), let i = booked.firstIndex(where: { $0.id == local.id }) {
            booked[i] = Booking(id: saved.id, title: title, when: when, place: place, icon: icon, status: "confirmed",
                                startTs: local.startTs, guests: guests)
        }
        await refresh()
    }

    /// Cancels a booking made here (the calendar event stays; MAV only has "add events" access).
    func cancelBooking(_ title: String, when: String) async {
        guard let b = booked.first(where: { $0.title == title && $0.when == when }) else { return }
        booked.removeAll { $0.id == b.id }
        if !b.id.hasPrefix("app-") { await post("api/bookings/\(b.id)", ["status": "cancelled", "community": community.id]) }
        await refresh()
    }
    var tabBarSpace: CGFloat = Layout.tabBarFallback   // measured height of the tab bar (+ gap)
    /// Where Home's greeting sits from the top of its page, per world, so the Events heading lands on the same line.
    var homeHeadTop: [String: CGFloat] = [:]

    // MARK: Who and where (server first, the brand layer as the fallback)

    /// The resident's Residence Manager (or Wave's concierge desk), with the console's photo when there is one.
    var manager: Person {
        people?.manager ?? Person(id: nil, name: community.manager.name, role: community.manager.role,
                                  initials: community.manager.initials, message: community.manager.intro)
    }
    /// "Tower 1 · Flat D"
    var homeLabel: String { profile?.home?.label ?? community.home }

    /// "Meera" (Wave: its concierge desk), for lines like "… · Meera is on it".
    var managerFirst: String { community.isSignature ? manager.firstName : manager.name }

    /// The request the live card follows: the newest open one, from the 3D, a form or the chat.
    var liveTicket: Ticket? {
        tickets.filter(\.isOpen).max { $0.createdTs < $1.createdTs }
    }

    // MARK: Console address
    // The presenter's typed address is tried first, then the default; whichever answers is used for everything.

    /// What the presenter typed in Profile → Demo console (saved).
    var consoleURL: String {
        didSet { UserDefaults.standard.set(consoleURL, forKey: ConsoleConfig.key) }
    }
    /// The address that answered last; every request and media URL uses it.
    private(set) var activeConsole: String {
        didSet { UserDefaults.standard.set(activeConsole, forKey: ConsoleConfig.activeKey) }
    }

    /// The presenter's laptop on the demo Wi-Fi.
    static let defaultConsole = ConsoleConfig.defaultURL

    private var consoleCandidates: [String] {
        var out: [String] = []
        for s in [Self.normalise(consoleURL), Self.defaultConsole] where !s.isEmpty && !out.contains(s) { out.append(s) }
        return out
    }

    /// "192.168.1.6" → "http://192.168.1.6:5700"; trims spaces and a trailing slash.
    static func normalise(_ raw: String) -> String {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return "" }
        while s.hasSuffix("/") { s.removeLast() }
        if !s.lowercased().hasPrefix("http://") && !s.lowercased().hasPrefix("https://") { s = "http://" + s }
        if let u = URL(string: s), u.port == nil, let host = u.host { s = "\(u.scheme ?? "http")://\(host):5700" }
        return s
    }

    /// Use the address the presenter just entered straight away.
    func applyConsoleURL() {
        let s = Self.normalise(consoleURL)
        guard !s.isEmpty else { return }
        consoleURL = s
        activeConsole = s
        version = -1
        Task { await refresh() }
    }

    /// A root-relative media path from the console ("/media/p-1.jpg") as a full URL on the active console.
    func mediaURL(_ path: String?) -> URL? {
        guard let path, !path.isEmpty else { return nil }
        if path.hasPrefix("http://") || path.hasPrefix("https://") { return URL(string: path) }
        return URL(string: activeConsole + (path.hasPrefix("/") ? path : "/" + path))
    }

    private var pollTask: Task<Void, Never>?
    private var startedGuestActivities = Set<String>()
    private var techActivityState: [String: String] = [:]
    private var thumbCache: [String: Data] = [:]

    init() {
        let saved = UserDefaults.standard.string(forKey: ConsoleConfig.key) ?? ConsoleConfig.defaultURL
        consoleURL = saved
        activeConsole = Self.normalise(saved).isEmpty ? ConsoleConfig.defaultURL : Self.normalise(saved)
        UserDefaults.standard.set(activeConsole, forKey: ConsoleConfig.activeKey)   // the lock-screen intent reads it
    }

    // What we have already notified about, so each event notifies once.
    private var seenMessageIDs = Set<String>()
    private var seenTicketStatus: [String: String] = [:]
    private var seenEscalations = Set<String>()
    private var seenNoticeIDs = Set<String>()
    private var seenGuestIDs = Set<String>()
    private var primed = false

    private func notifyChanges(_ s: ConsoleState) {
        let c = community
        let desk = (s.people?.manager?.name) ?? c.manager.name
        defer { primed = true }
        for m in s.chat where !seenMessageIDs.contains(m.id) {
            seenMessageIDs.insert(m.id)
            guard primed else { continue }
            if m.from == "manager" { Notifier.shared.post(title: desk, body: m.text, thread: "chat") }
            if m.from == "system" {
                let title = m.kind == "booking" ? "\(c.name) · Booking" : "\(c.name) · Your request"
                Notifier.shared.post(title: title, body: m.systemLine(c), thread: "chat")
            }
        }
        for t in s.tickets {
            let prev = seenTicketStatus[t.id]
            seenTicketStatus[t.id] = t.status
            // once per level: Meera first, then the Head of Facilities
            let escKey = "\(t.id)|\(t.level)"
            if t.isEscalated, !seenEscalations.contains(escKey) {
                seenEscalations.insert(escKey)
                if primed, t.isOpen {
                    Notifier.shared.post(title: "Taking longer than promised",
                                         body: "\(t.subject) · \(t.escalationWho(fallback: managerFirst)) is on it", thread: "tickets")
                }
            }
            // service requests confirm in the chat; only repairs notify their steps
            guard primed, t.isRepair, prev != nil, prev != t.status else { continue }
            let body: String? = switch t.status {
            case "assigned" where prev == "done": nil      // the resident reopened it
            case "assigned": t.eta.map { "\(t.statusHeadline). With you by \($0.formatted(date: .omitted, time: .shortened))." } ?? "\(t.statusHeadline)."
            case "on_way", "arrived": "\(t.statusHeadline)."
            case "done": "Fixed. Please confirm it's working, then rate the visit."
            default: nil
            }
            if let body { Notifier.shared.post(title: t.title, body: body, thread: "tickets") }
        }
        if let g = s.guest, !seenGuestIDs.contains(g.id) {
            seenGuestIDs.insert(g.id)
            if primed, g.status == "waiting" {
                Notifier.shared.post(title: "\(g.name) is at the gate", body: g.detail, thread: "gate",
                                     id: Notifier.gateID(g.id), category: Notifier.gateCategory, info: ["guestID": g.id])
            }
        }
        // answered anywhere (app, lock screen, console): the gate notification doesn't stay behind
        if let g = s.guest, g.status != "waiting" { Notifier.shared.clearGate(g.id) }
        if s.guest == nil { seenGuestIDs.forEach { Notifier.shared.clearGate($0) } }   // cleared or reset at the console
        for n in s.notices ?? [] where !seenNoticeIDs.contains(n.id) {
            seenNoticeIDs.insert(n.id)
            if primed { Notifier.shared.post(title: "\(c.name) · \(n.title)", body: n.body, thread: "notices") }
        }
    }

    // MARK: Live updates
    // One loop. It long-polls /api/updates (the console answers at once when anything changes, else after 25 s),
    // and reads the full state when something did. An older console without /api/updates, or none at all,
    // falls back quietly to the 1 s poll of /api/state.

    var isPolling: Bool { pollTask != nil }

    func startPolling() {
        pollTask?.cancel()
        pollTask = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                if self.connected, self.version >= 0, let changed = await self.waitForUpdate() {
                    if changed { await self.refresh() }
                    continue
                }
                guard !Task.isCancelled else { return }
                await self.refresh()
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    /// In the background the loop stops (after the short grace period MAVApp keeps); it starts again on return.
    func stopPolling() {
        pollTask?.cancel()
        pollTask = nil
    }

    /// One long-poll. True = something changed, false = nothing in 25 s, nil = no /api/updates here (or no answer).
    private func waitForUpdate() async -> Bool? {
        let cid = community.id, since = version, base = activeConsole
        guard let url = URL(string: base + "/api/updates?community=\(cid)&since=\(since)&wait=25") else { return nil }
        var req = URLRequest(url: url)
        req.timeoutInterval = 35
        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              (resp as? HTTPURLResponse)?.statusCode == 200,
              let probe = try? JSONDecoder.mav.decode(UpdatesProbe.self, from: data) else { return nil }
        // the world or the address changed while we waited: read the state again
        guard cid == community.id, base == activeConsole, since == version else { return true }
        return probe.changed ?? (probe.version != since)
    }

    func refresh() async {
        if await poll(activeConsole, timeout: 3) { return }
        connected = false
        // the active address did not answer: try the presenter's address, then the default
        for base in consoleCandidates where base != activeConsole {
            if await poll(base, timeout: 2) {
                activeConsole = base
                return
            }
        }
    }

    /// One poll of `/api/state` on `base`. True when the console answered with a state we could read.
    private func poll(_ base: String, timeout: TimeInterval) async -> Bool {
        let cid = community.id
        guard let url = URL(string: base + "/api/state?community=\(cid)") else { return false }
        do {
            var req = URLRequest(url: url); req.timeoutInterval = timeout
            let (data, resp) = try await URLSession.shared.data(for: req)
            guard (resp as? HTTPURLResponse)?.statusCode == 200 else { return false }
            let probe = try JSONDecoder.mav.decode(VersionProbe.self, from: data)
            guard cid == community.id else { return true }          // the world changed while we waited
            connected = true
            guard probe.version != version || base != activeConsole else { return true }
            let s = try JSONDecoder.mav.decode(ConsoleState.self, from: data)
            apply(s)
            return true
        } catch {
            return false
        }
    }

    private func apply(_ s: ConsoleState) {
        if signedIn { notifyChanges(s) }
        let hadManagerCount = chat.filter { $0.from == "manager" }.count
        version = s.version
        withAnimation(community.motionSpring) {
            chat = s.chat; tickets = s.tickets; guest = s.guest; sky = s.sky; bookings = s.bookings
            notices = s.notices ?? []
            invites = s.invites ?? []
            plansToday = s.plansToday ?? []
            plansUpcoming = s.plansUpcoming ?? []
            if let p = s.promises { promises = p }
            if let pc = s.promiseCategories, !pc.isEmpty { promiseCategories = pc }
            queries = s.queries ?? []
            if let p = s.people { people = p }
            if let p = s.profile { profile = p }
            settings = s.settings
        }
        // a message the console already has no longer needs its local copy (even if its reply was lost on the way back)
        outbox.removeAll { o in chat.contains { $0.from == "resident" && $0.text == o.text && abs($0.ts - o.ts) < 120 } }
        if chat.filter({ $0.from == "manager" }).count > hadManagerCount { clearTyping(); Haptics.soft() }
        if guest?.status != "waiting" { guestDecisionError = nil }
        if guest?.status == "waiting" { guestAtGateThisLaunch = true }
        syncLiveActivities()
    }

    // MARK: Automatic guest arrival (as on the Android / web build)

    /// Once per launch, a few seconds after the resident first lands on IRIS Home.
    private var autoGuestArmed = false
    /// A guest has been at the gate during this launch (so one was already waiting, or has been let in / declined).
    private var guestAtGateThisLaunch = false

    /// Rohan arrives at the gate ~4.5 s after the first Home, unless a guest is waiting or was handled this launch.
    /// It goes through the console's own "Guest arrives at gate" (POST /api/guest), so the console, the notification,
    /// the Live Activity and the Home row all behave as for a real gate event; without a console, only the row arrives.
    func scheduleAutoGuest() {
        guard signedIn, !autoGuestArmed else { return }
        autoGuestArmed = true
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(4.5))
            guard let self, self.signedIn,
                  !self.guestAtGateThisLaunch, self.guest?.status != "waiting" else { return }
            let name = "Rohan Mehta"
            let r = await self.post("api/guest", ["community": self.community.id, "name": name])
            guard !self.guestAtGateThisLaunch else { return }
            if r.ok {
                await self.refresh()
            } else if self.guest?.status != "waiting" {
                // the console is out of reach: the guest still arrives on Home (the console's walk-in wording)
                self.guest = Guest(id: "G-local-\(UUID().uuidString.prefix(6))", name: name, detail: "Walk-in at Gate 2 · photo verified",
                                   status: "waiting", ts: Date.now.timeIntervalSince1970)
                self.guestAtGateThisLaunch = true
            }
        }
    }

    // MARK: Actions → console

    /// Sends a chat message. It shows in the thread at once; if the console can't be reached it stays there with a retry.
    func send(_ text: String) async {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        let m = OutgoingMessage(id: UUID().uuidString, text: t, ts: Date.now.timeIntervalSince1970, failed: false)
        outbox.append(m)
        await deliver(m.id)
    }

    func retry(_ id: String) async {
        guard let i = outbox.firstIndex(where: { $0.id == id }) else { return }
        outbox[i].failed = false
        await deliver(id)
    }

    private func deliver(_ id: String) async {
        guard let m = outbox.first(where: { $0.id == id }) else { return }
        let r = await post("api/chat", ["from": "resident", "text": m.text, "community": community.id])
        if r.ok {
            if let msg = r.decode(ChatMessage.self, key: "message"), !chat.contains(where: { $0.id == msg.id }) {
                withAnimation(community.motionSpring) { chat.append(msg) }
            }
            outbox.removeAll { $0.id == id }
            showTyping()
            await refresh()
        } else if let i = outbox.firstIndex(where: { $0.id == id }) {
            withAnimation(community.motionSpring) { outbox[i].failed = true }
        }
    }

    /// Uploads a JPEG (`/api/photos`) and returns its root-relative URL, or nil if it didn't reach the console.
    func uploadPhoto(_ jpeg: Data, kind: String = "ticket") async -> String? {
        let r = await postData("api/photos?community=\(community.id)", data: jpeg, contentType: "image/jpeg")
        guard r.ok, let photo = r.json?["photo"] as? [String: Any] else { return nil }
        return photo["url"] as? String
    }

    /// A repair from the 3D home (or the floor plan): the exact fitting, the issue, an optional note and photo.
    /// From the 3D shell (`tap`) it also carries the room `{id, name}`, the surface and the point `{x, y, z}` (console phase 3).
    func raiseRepair(fixture: Fixture, issue: String, note: String, photoUrl: String?, tap: Tap3D? = nil) async -> Bool {
        var body: [String: Any] = [
            "community": community.id, "kind": "repair", "source": community.isSignature ? "3d" : "plan",
            "title": "\(fixture.name): \(issue.lowercased())", "category": fixture.category,
            "fixture": ["id": fixture.id, "label": fixture.name, "room": fixture.room],
            "location": "\(fixture.room) · \(homeLabel)",
        ]
        if let tap {
            body["source"] = "3d"
            var room: [String: Any] = ["name": tap.roomWord ?? "Home"]
            if let id = tap.roomId { room["id"] = id }
            body["room"] = room
            body["surface"] = tap.surface
            if tap.point.count >= 3 { body["point"] = ["x": tap.point[0], "y": tap.point[1], "z": tap.point[2]] }
        }
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if !n.isEmpty { body["note"] = n }
        if let photoUrl { body["photoUrl"] = photoUrl }
        let r = await post("api/tickets", body)
        if r.ok { await refresh() }
        return r.ok
    }

    /// A report from a QR code in a common area: the spot id tells the console exactly where, and who sent it.
    func reportAtSpot(_ spot: QRSpot, text: String, photoUrl: String?) async -> Bool {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let first = t.split(whereSeparator: { ".!?\n".contains($0) }).first.map(String.init) ?? t
        var body: [String: Any] = ["community": community.id, "kind": "repair", "source": "qr", "qr": ["spot": spot.id],
                                   "title": "\(spot.kind): \(first.prefix(70))", "note": t, "reporter": residentName]
        if let photoUrl { body["photoUrl"] = photoUrl }
        let r = await post("api/tickets", body)
        if r.ok { await refresh() }
        return r.ok
    }
    /// A QR report opened from outside (the iPhone Camera scanning a sign opens MAV with mav://report?…).
    var openSpot: QRSpot?

    /// "Yes, it's fixed" (then the stars) or "Not fixed" (reopens it with the same technician).
    func confirmFixed(_ ticket: Ticket, fixed: Bool) async -> Bool {
        let r = await post("api/tickets/\(ticket.id)/confirm", ["fixed": fixed])
        if r.ok { await refresh() }
        return r.ok
    }

    func rate(_ ticket: Ticket, stars: Int) async -> Bool {
        let r = await post("api/tickets/\(ticket.id)/rate", ["rating": stars])
        if r.ok { await refresh() }
        return r.ok
    }

    // MARK: Guests

    func createInvite(name: String, start: Date, end: Date) async -> Invite? {
        let r = await post("api/invites", ["community": community.id, "name": name,
                                           "startTs": start.timeIntervalSince1970, "endTs": end.timeIntervalSince1970])
        guard r.ok, let inv = r.decode(Invite.self, key: "invite") else { return nil }
        if !invites.contains(where: { $0.id == inv.id }) { invites.insert(inv, at: 0) }
        await refresh()
        return inv
    }

    func cancelInvite(_ inv: Invite) async -> Bool {
        let r = await post("api/invites/\(inv.id)/cancel", ["community": community.id])
        if r.ok { await refresh() }
        return r.ok
    }

    /// Approve or decline the guest at the gate. The Live Activity ends only once the console has the decision.
    func decideGuest(_ allow: Bool) async {
        guard let g = guest, !decidingGuest else { return }
        decidingGuest = true
        guestDecisionError = nil
        let outcome = await GuestDecision.send(guestID: g.id, allow: allow)
        decidingGuest = false
        switch outcome {
        case .recorded:
            if allow { Haptics.success() }
            Notifier.shared.clearGate(g.id)
            await GuestDecision.finishActivities(guestID: g.id, allow: allow)
        case .unknownGuest:
            await GuestDecision.endAsGone(guestID: g.id)
        case .notSent:
            guestDecisionError = Self.notSent
            Haptics.alert()
        }
        await refresh()
    }

    /// Let in / Decline from the lock-screen Live Activity (mav://guest?id=…&allow=…), which opened the app.
    func decideGuest(id: String, allow: Bool) async {
        guard !decidingGuest else { return }
        decidingGuest = true
        guestDecisionError = nil
        let outcome = await GuestDecision.send(guestID: id, allow: allow)
        decidingGuest = false
        switch outcome {
        case .recorded:
            if allow { Haptics.success() }
            Notifier.shared.clearGate(id)
            await GuestDecision.finishActivities(guestID: id, allow: allow)
        case .unknownGuest:
            Notifier.shared.clearGate(id)
            await GuestDecision.endAsGone(guestID: id)
        case .notSent:
            guestDecisionError = Self.notSent
            await GuestDecision.markNotSent(guestID: id)
            Haptics.alert()
        }
        await refresh()
    }

    // MARK: Promise Ledger

    func askAboutPromise(_ item: LedgerItem, text: String) async -> Bool {
        let r = await post("api/promises/\(item.id)/query", ["community": community.id, "text": text])
        if r.ok { await refresh() }
        return r.ok
    }

    // MARK: Community and session

    func switchCommunity(_ c: Community) {
        guard c != community else { return }
        withAnimation(.easeInOut(duration: 0.6)) { community = c }
        version = -1
        primed = false   // don't replay the other world's history as notifications
        people = nil; profile = nil; promises = nil
        outbox.removeAll()
        clearTyping()
        guestDecisionError = nil
        // the other world's lock-screen activities no longer apply
        Task {
            for a in Activity<MAVActivityAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
        }
        startedGuestActivities.removeAll(); techActivityState.removeAll()
        Task { await refresh() }
    }

    func introSeen(_ c: Community) -> Bool { UserDefaults.standard.bool(forKey: "managerIntroSeen.\(c.id)") }
    func markIntroSeen(_ c: Community) { UserDefaults.standard.set(true, forKey: "managerIntroSeen.\(c.id)") }

    /// Signing out returns to the first-open state, so the Residence Manager introduces themselves again.
    func signOut() {
        for c in Community.all { UserDefaults.standard.removeObject(forKey: "managerIntroSeen.\(c.id)") }
        signedIn = false
        tab = .home
    }

    // MARK: Networking

    @discardableResult
    private func post(_ path: String, _ body: [String: Any]) async -> PostResult {
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { return PostResult(status: 0, json: nil) }
        return await postData(path, data: data, contentType: "application/json")
    }

    private func postData(_ path: String, data: Data, contentType: String) async -> PostResult {
        guard let url = URL(string: activeConsole + "/" + path) else { return PostResult(status: 0, json: nil) }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = contentType.hasPrefix("image/") ? 30 : 6
        req.setValue(contentType, forHTTPHeaderField: "Content-Type")
        req.httpBody = data
        guard let (body, resp) = try? await URLSession.shared.data(for: req), let http = resp as? HTTPURLResponse else {
            return PostResult(status: 0, json: nil)
        }
        return PostResult(status: http.statusCode, json: (try? JSONSerialization.jsonObject(with: body)) as? [String: Any])
    }

    // MARK: Live Activities (lock screen + Dynamic Island)

    private func syncLiveActivities() {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let c = community

        if let g = guest, g.status == "waiting", !startedGuestActivities.contains(g.id) {
            startedGuestActivities.insert(g.id)
            Haptics.alert()
            let attrs = MAVActivityAttributes(kind: .guest, refID: g.id, community: c.name, accentHex: c.accentHex, bgHex: c.bgHex, onAccentHex: c.onAccentHex, inkHex: c.inkHex)
            let st = MAVActivityAttributes.ContentState(headline: "\(g.name) is at the gate.", detail: "Shall we let them in?", status: "waiting",
                                                        initials: g.name.initials)
            _ = try? Activity.request(attributes: attrs, content: ActivityContent(state: st, staleDate: .now + 600))
        }

        // the technician activity is for repairs only: a car wash or a booking never starts one
        for t in tickets where t.isRepair {
            let key = "\(t.status)|\(t.level)|\(t.person?.photoUrl ?? "")|\(t.etaTs ?? 0)"
            let prev = techActivityState[t.id]
            guard prev != key else { continue }
            techActivityState[t.id] = key
            let live = Activity<MAVActivityAttributes>.activities.first {
                $0.attributes.refID == t.id && ($0.activityState == .active || $0.activityState == .stale)
            }
            switch t.status {
            case "assigned", "on_way", "arrived":
                let st = technicianState(t, photo: t.person?.photoUrl.flatMap { thumbCache[$0] })
                if let a = live {
                    Task { await a.update(ActivityContent(state: st, staleDate: nil)) }
                } else {
                    let attrs = MAVActivityAttributes(kind: .technician, refID: t.id, community: c.name, accentHex: c.accentHex, bgHex: c.bgHex, onAccentHex: c.onAccentHex, inkHex: c.inkHex)
                    _ = try? Activity.request(attributes: attrs, content: ActivityContent(state: st, staleDate: nil))
                }
                loadThumbnail(for: t)
            case "done", "rated", "cancelled":
                if let a = live {
                    let st = MAVActivityAttributes.ContentState(headline: t.status == "cancelled" ? "Cancelled" : "Fixed",
                                                                detail: t.status == "cancelled" ? t.subject : "\(t.subject) · please confirm in MAV",
                                                                status: "done", initials: t.person?.monogram)
                    Task { await a.end(ActivityContent(state: st, staleDate: nil), dismissalPolicy: .after(.now + 20)) }
                }
            default: break
            }
        }
    }

    private func technicianState(_ t: Ticket, photo: Data?) -> MAVActivityAttributes.ContentState {
        let place = t.roomName ?? t.location.components(separatedBy: " · ").first ?? t.location
        // escalated: the same gentle line as the live card ("Taking longer than promised · Meera is on it")
        let detail = t.escalationLine(fallback: managerFirst) ?? "\(t.subject) · \(place)"
        return MAVActivityAttributes.ContentState(headline: t.statusHeadline, detail: detail, status: t.status,
                                                  eta: t.status == "arrived" ? nil : t.eta,
                                                  initials: t.person?.monogram, photo: photo)
    }

    /// The technician's photo for the lock screen: a small JPEG thumbnail carried in the activity's state
    /// (kept well under ActivityKit's 4 KB payload limit; otherwise the monogram is shown).
    private func loadThumbnail(for t: Ticket) {
        guard let path = t.person?.photoUrl, thumbCache[path] == nil, let url = mediaURL(path) else { return }
        let id = t.id
        Task {
            guard let (data, _) = try? await URLSession.shared.data(from: url), let img = UIImage(data: data) else { return }
            let side: CGFloat = 56
            let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
            let thumb = UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: fmt).image { _ in
                let s = img.size, k = max(side / s.width, side / s.height)
                let w = s.width * k, h = s.height * k
                img.draw(in: CGRect(x: (side - w) / 2, y: (side - h) / 2, width: w, height: h))
            }
            guard let jpg = thumb.jpegData(compressionQuality: 0.55), jpg.count <= 2200 else { return }
            thumbCache[path] = jpg
            guard let t = tickets.first(where: { $0.id == id }), ["assigned", "on_way", "arrived"].contains(t.status),
                  let a = Activity<MAVActivityAttributes>.activities.first(where: { $0.attributes.refID == id && $0.activityState == .active })
            else { return }
            await a.update(ActivityContent(state: technicianState(t, photo: jpg), staleDate: nil))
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
