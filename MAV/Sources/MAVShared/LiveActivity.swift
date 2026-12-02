import Foundation
import ActivityKit
import AppIntents

/// One Live Activity type covers both lock-screen moments in the DPR:
/// a guest waiting at the gate, and a technician on the way.
public struct MAVActivityAttributes: ActivityAttributes {
    public enum Kind: String, Codable, Hashable, Sendable { case guest, technician }

    public struct ContentState: Codable, Hashable, Sendable {
        public var headline: String      // "Arjun Mehta is at Gate 2"
        public var detail: String        // "Walk-in · photo verified"
        public var status: String        // "waiting" | "approved" | "declined" | "on_way" | "arrived" | "done"
        public var eta: Date?            // technician arrival
        public init(headline: String, detail: String, status: String, eta: Date? = nil) {
            self.headline = headline; self.detail = detail; self.status = status; self.eta = eta
        }
    }

    public var kind: Kind
    public var refID: String            // guest id or ticket id on the console
    public var community: String        // "IRIS" / "Wave"
    public var accentHex: String        // community accent, so the lock screen wears the brand
    public init(kind: Kind, refID: String, community: String, accentHex: String) {
        self.kind = kind; self.refID = refID; self.community = community; self.accentHex = accentHex
    }
}

/// Where the demo console lives. Stored in the app's standard defaults; Live Activity
/// intents run in the app process, so they can read it too.
public enum ConsoleConfig {
    public static let key = "consoleURL"
    public static var baseURL: URL {
        let s = UserDefaults.standard.string(forKey: key) ?? "http://192.168.2.178:5700"
        return URL(string: s) ?? URL(string: "http://192.168.2.178:5700")!
    }
}

/// "Let in" / "Decline" straight from the lock screen.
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
        var req = URLRequest(url: ConsoleConfig.baseURL.appendingPathComponent("api/guest/decision"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["id": guestID, "decision": allow ? "approved" : "declined"])
        _ = try? await URLSession.shared.data(for: req)

        for activity in Activity<MAVActivityAttributes>.activities where activity.attributes.refID == guestID {
            let state = MAVActivityAttributes.ContentState(
                headline: allow ? "Guest let in" : "Guest declined",
                detail: allow ? "Lift waiting at the lobby" : "Gate informed",
                status: allow ? "approved" : "declined")
            await activity.end(ActivityContent(state: state, staleDate: nil), dismissalPolicy: .after(.now + 8))
        }
        return .result()
    }
}
