import Foundation
import ActivityKit
import AppIntents

/// One Live Activity type covers both lock-screen moments in the DPR:
/// a guest waiting at the gate, and a technician on the way.
public struct MAVActivityAttributes: ActivityAttributes {
    public enum Kind: String, Codable, Hashable, Sendable { case guest, technician }

    public struct ContentState: Codable, Hashable, Sendable {
        public var headline: String      // "Arjun Mehta is at the gate"
        public var detail: String        // "Invited by Ananya · Gate 2 · pass verified"
        public var status: String        // "waiting" | "approved" | "declined" | "assigned" | "on_way" | "arrived" | "done"
        public var eta: Date?            // technician arrival
        public var initials: String?     // the person's monogram (guest or technician)
        public var photo: Data?          // a tiny JPEG of the technician, when the console has a real photo (≤ 2.2 KB)
        public init(headline: String, detail: String, status: String, eta: Date? = nil, initials: String? = nil, photo: Data? = nil) {
            self.headline = headline; self.detail = detail; self.status = status; self.eta = eta
            self.initials = initials; self.photo = photo
        }
    }

    public var kind: Kind
    public var refID: String            // guest id or ticket id on the console
    public var community: String        // "IRIS" / "Wave"
    public var accentHex: String        // community accent, so the lock screen wears the brand
    public var bgHex: String            // community background (IRIS deep olive / Wave navy)
    public var onAccentHex: String      // text on the accent
    public var inkHex: String           // primary text
    public init(kind: Kind, refID: String, community: String, accentHex: String,
                bgHex: String = "#131910", onAccentHex: String = "#1F170B", inkHex: String = "#EFE9DA") {
        self.kind = kind; self.refID = refID; self.community = community; self.accentHex = accentHex
        self.bgHex = bgHex; self.onAccentHex = onAccentHex; self.inkHex = inkHex
    }
}

/// Where the demo console lives. Stored in the app's standard defaults; Live Activity
/// intents run in the app process, so they can read it too.
/// Order tried: the presenter's address, the address that last answered, then the default.
public enum ConsoleConfig {
    public static let key = "consoleURL"                 // what the presenter typed
    public static let activeKey = "consoleActiveURL"     // the address that answered last
    public static let defaultURL = "http://192.168.2.179:5700"   // the laptop on the current demo Wi-Fi

    public static var candidates: [URL] {
        let d = UserDefaults.standard
        var out: [URL] = []
        for s in [d.string(forKey: key), d.string(forKey: activeKey), defaultURL].compactMap({ $0 }) {
            let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
            if let u = URL(string: t), u.scheme != nil, !out.contains(u) { out.append(u) }
        }
        return out
    }
    public static var baseURL: URL { candidates.first ?? URL(string: defaultURL)! }
}

/// Did the console record the resident's decision? (contract §6.3: check before ending the Live Activity.)
public enum GuestDecisionOutcome: Sendable { case recorded, unknownGuest, notSent }

public enum GuestDecision {
    /// POSTs `/api/guest/decision` and reports what the console said.
    public static func send(guestID: String, allow: Bool) async -> GuestDecisionOutcome {
        let body = try? JSONSerialization.data(withJSONObject: ["id": guestID, "decision": allow ? "approved" : "declined"])
        for base in ConsoleConfig.candidates {
            var req = URLRequest(url: base.appendingPathComponent("api/guest/decision"))
            req.httpMethod = "POST"
            req.timeoutInterval = 5
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = body
            guard let (data, resp) = try? await URLSession.shared.data(for: req), let http = resp as? HTTPURLResponse else {
                continue        // no answer here: try the next address
            }
            if http.statusCode == 200,
               let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], json["ok"] as? Bool == true {
                return .recorded
            }
            return http.statusCode == 404 ? .unknownGuest : .notSent
        }
        return .notSent
    }

    /// The console has the decision: close the gate activity with it.
    public static func finishActivities(guestID: String, allow: Bool) async {
        for activity in Activity<MAVActivityAttributes>.activities where activity.attributes.refID == guestID {
            var state = activity.content.state
            let name = state.headline.components(separatedBy: " is at the gate").first.flatMap { $0.isEmpty || $0 == state.headline ? nil : $0 } ?? "Your guest"
            state.headline = allow ? "\(name) is on the way in." : "\(name) was not let in."
            state.detail = allow ? "The lift is waiting at the lobby." : "The gate has been told."
            state.status = allow ? "approved" : "declined"
            await activity.end(ActivityContent(state: state, staleDate: nil), dismissalPolicy: .after(.now + 8))
        }
    }

    /// The console no longer has this gate event (cleared or reset): close the activity quietly.
    public static func endAsGone(guestID: String) async {
        for activity in Activity<MAVActivityAttributes>.activities where activity.attributes.refID == guestID {
            var state = activity.content.state
            state.headline = "This visit has ended."
            state.detail = "Nothing more to do."
            state.status = "declined"
            await activity.end(ActivityContent(state: state, staleDate: nil), dismissalPolicy: .after(.now + 4))
        }
    }

    /// The decision didn't reach the console: keep the buttons and say so, calmly.
    public static func markNotSent(guestID: String) async {
        for activity in Activity<MAVActivityAttributes>.activities where activity.attributes.refID == guestID {
            var state = activity.content.state
            state.detail = "Not sent yet. Tap again."
            state.status = "waiting"
            await activity.update(ActivityContent(state: state, staleDate: nil))
        }
    }
}

/// mav://guest?id=<guest id>&allow=1|0 — the Live Activity's Let in / Decline open MAV with this, and MAV sends it.
public enum GuestLink {
    public static let scheme = "mav"
    public static func url(guestID: String, allow: Bool) -> URL {
        var c = URLComponents()
        c.scheme = scheme; c.host = "guest"
        c.queryItems = [URLQueryItem(name: "id", value: guestID), URLQueryItem(name: "allow", value: allow ? "1" : "0")]
        return c.url!
    }
    /// (guest id, allow) from a link, or nil when it isn't one.
    public static func parse(_ url: URL) -> (String, Bool)? {
        guard url.scheme == scheme, url.host == "guest",
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let id = items.first(where: { $0.name == "id" })?.value, !id.isEmpty,
              let allow = items.first(where: { $0.name == "allow" })?.value else { return nil }
        return (id, allow == "1")
    }
}

/// "Let in" / "Decline" straight from the lock screen (kept for an Xcode build, which produces the intent metadata).
public struct GuestDecisionIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Respond to guest"
    public static var openAppWhenRun: Bool = false

    @Parameter(title: "Guest ID") public var guestID: String
    @Parameter(title: "Allow") public var allow: Bool

    public init() {}
    public init(guestID: String, allow: Bool) {
        self.guestID = guestID
        self.allow = allow
    }

    public func perform() async throws -> some IntentResult {
        switch await GuestDecision.send(guestID: guestID, allow: allow) {
        case .recorded: await GuestDecision.finishActivities(guestID: guestID, allow: allow)
        case .unknownGuest: await GuestDecision.endAsGone(guestID: guestID)
        case .notSent: await GuestDecision.markNotSent(guestID: guestID)
        }
        return .result()
    }
}
