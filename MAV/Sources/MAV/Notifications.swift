import UserNotifications
import UIKit
import MAVShared

/// Local notifications for the demo (production uses APNs push, DPR §7.2).
/// Shown as banners even while MAV is open, so the room sees them.
/// The gate notification carries "Let in" / "Decline": notification actions run without App Intents metadata,
/// which the xtool (Linux) build cannot produce, so they work from the lock screen where intent buttons cannot.
final class Notifier: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Notifier()

    static let gateCategory = "GUEST_AT_GATE"
    static let letIn = "LET_IN"
    static let decline = "DECLINE"

    /// The gate notification's id for a guest, so it can be taken away once she has answered.
    static func gateID(_ guestID: String) -> String { "gate-\(guestID)" }

    func setUp() {
        let c = UNUserNotificationCenter.current()
        c.delegate = self
        let letIn = UNNotificationAction(identifier: Self.letIn, title: "Let in", options: [.authenticationRequired])
        let decline = UNNotificationAction(identifier: Self.decline, title: "Decline", options: [.authenticationRequired, .destructive])
        c.setNotificationCategories([UNNotificationCategory(identifier: Self.gateCategory, actions: [decline, letIn],
                                                            intentIdentifiers: [], options: [])])
        c.requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    }

    func post(title: String, body: String, thread: String, id: String = UUID().uuidString,
              category: String? = nil, info: [String: String] = [:]) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.threadIdentifier = thread
        content.interruptionLevel = .timeSensitive
        if let category { content.categoryIdentifier = category }
        content.userInfo = info
        let req = UNNotificationRequest(identifier: id, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(req)
    }

    /// The guest has been answered (here, on the Live Activity, or at the console): the gate notification goes.
    func clearGate(_ guestID: String) {
        let id = Self.gateID(guestID)
        let c = UNUserNotificationCenter.current()
        c.removeDeliveredNotifications(withIdentifiers: [id])
        c.removePendingNotificationRequests(withIdentifiers: [id])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }

    /// "Let in" / "Decline" on the gate notification: send the decision to the console, then close the Live Activity.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let action = response.actionIdentifier
        guard action == Self.letIn || action == Self.decline,
              let guestID = response.notification.request.content.userInfo["guestID"] as? String else {
            completionHandler(); return
        }
        let allow = action == Self.letIn
        Task { @MainActor in
            let bg = UIApplication.shared.beginBackgroundTask(withName: "guest-decision")
            switch await GuestDecision.send(guestID: guestID, allow: allow) {
            case .recorded: await GuestDecision.finishActivities(guestID: guestID, allow: allow)
            case .unknownGuest: await GuestDecision.endAsGone(guestID: guestID)
            case .notSent:
                await GuestDecision.markNotSent(guestID: guestID)
                post(title: "Not sent to the gate", body: "Open MAV to let your guest in or decline.", thread: "gate")
            }
            completionHandler()
            UIApplication.shared.endBackgroundTask(bg)
        }
    }
}
