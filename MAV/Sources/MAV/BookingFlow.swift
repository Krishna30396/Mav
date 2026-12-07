import SwiftUI
import EventKit

/// Every booking is made at once (no "requested" step): the console gets it as confirmed, the resident sees a
/// confirmation, and it goes into the phone's calendar.

/// Shown once a booking is made: what, when, where, and whether it reached the calendar.
struct BookedConfirmation: Identifiable, Equatable {
    let id = UUID()
    let title: String
    let when: String
    let place: String
    let icon: String
    var calendar: CalendarResult
}

enum CalendarResult: Equatable { case adding, added, denied, failed }

/// Adds bookings to the phone's calendar. Asks for "add events only" access, the lightest permission iOS has.
enum CalendarSync {
    private static let store = EKEventStore()

    static func add(title: String, start: Date, minutes: Int, place: String, note: String) async -> CalendarResult {
        let granted = (try? await store.requestWriteOnlyAccessToEvents()) ?? false
        guard granted else { return .denied }
        let e = EKEvent(eventStore: store)
        e.title = title
        e.location = place
        e.notes = note
        e.startDate = start
        e.endDate = start.addingTimeInterval(Double(minutes) * 60)
        e.calendar = store.defaultCalendarForNewEvents
        e.addAlarm(EKAlarm(relativeOffset: -30 * 60))
        do { try store.save(e, span: .thisEvent); return .added } catch { return .failed }
    }
}

/// Turns the app's plain-words times ("Today · 7:00 PM", "Sunrise · 6:00 AM", "Fri · 6:30 PM", "Evening") into a date.
enum BookingTime {
    static func start(dayOffset: Int, slot: String, now: Date = .now) -> Date {
        let cal = Calendar.current
        let day = cal.date(byAdding: .day, value: dayOffset, to: cal.startOfDay(for: now)) ?? now
        let (h, m) = clock(slot)
        return cal.date(bySettingHour: h, minute: m, second: 0, of: day) ?? day
    }

    /// "Fri · 6:30 PM" → the next Friday at 6:30 PM (today if it is still to come).
    static func start(weekdayLabel when: String, now: Date = .now) -> Date {
        let parts = when.components(separatedBy: " · ")
        let names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
        let cal = Calendar.current
        let today = cal.component(.weekday, from: now) - 1
        var offset = 0
        if let i = names.firstIndex(where: { parts.first?.lowercased().hasPrefix($0) == true }) {
            offset = (i - today + 7) % 7
        } else if parts.first?.lowercased() == "tomorrow" { offset = 1 }
        let d = start(dayOffset: offset, slot: parts.last ?? "", now: now)
        return d < now ? cal.date(byAdding: .day, value: 7, to: d) ?? d : d
    }

    /// How long to hold in the calendar.
    static func minutes(_ slot: String, sky: Bool = false) -> Int {
        let s = slot.lowercased()
        if s.contains("full day") { return 480 }
        if s.contains("morning") && !s.contains(":") || s.contains("afternoon") { return 180 }
        return sky ? 90 : 60
    }

    private static func clock(_ slot: String) -> (Int, Int) {
        let s = slot.lowercased()
        if let r = s.range(of: #"(\d{1,2}):(\d{2})\s*(am|pm)"#, options: .regularExpression) {
            let t = s[r]
            let hm = t.split(whereSeparator: { !$0.isNumber })
            var h = Int(hm[0]) ?? 9
            let m = Int(hm[1]) ?? 0
            if t.hasSuffix("pm"), h < 12 { h += 12 }
            if t.hasSuffix("am"), h == 12 { h = 0 }
            return (h, m)
        }
        if s.contains("lunch") { return (12, 30) }
        if s.contains("afternoon") { return (14, 0) }
        if s.contains("evening") { return (19, 0) }
        if s.contains("night") { return (20, 0) }
        return (9, 0)   // morning, full day
    }
}

/// The confirmation: a check, what was booked, when and where, and the calendar line.
struct BookedSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let confirmation: BookedConfirmation

    var body: some View {
        let c = store.community
        let live = store.lastBooked?.id == confirmation.id ? store.lastBooked! : confirmation
        VStack(spacing: 0) {
            ZStack {
                Circle().fill(LinearGradient(colors: [c.accentHi, c.accent, c.accentLo], startPoint: .topLeading, endPoint: .bottomTrailing))
                Image(systemName: "checkmark").font(.system(size: 30, weight: .semibold)).foregroundStyle(c.onAccent)
            }
            .frame(width: 72, height: 72)
            .padding(.top, 34)
            Text("Booked").overlineStyle(c, size: 11).padding(.top, 18)
            Text(live.title).display(TypeScale.title).foregroundStyle(c.ink).multilineTextAlignment(.center)
                .padding(.top, 6).padding(.horizontal, Layout.side)
            Text([live.when, live.place].filter { !$0.isEmpty }.joined(separator: " · "))
                .font(.subheadline).foregroundStyle(c.inkSoft).multilineTextAlignment(.center).padding(.top, 6)

            HStack(spacing: 12) {
                LineIcon(systemName: calendarIcon(live.calendar), size: 22).frame(width: 26)
                VStack(alignment: .leading, spacing: 2) {
                    Text(calendarTitle(live.calendar)).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                    Text(calendarDetail(live.calendar)).font(.caption).foregroundStyle(c.inkSoft)
                }
                Spacer(minLength: 0)
                if live.calendar == .adding { ProgressView().tint(c.accent) }
            }
            .padding(.horizontal, Space.l).frame(minHeight: 64)
            .glass(radius: Radius.tile)
            .padding(.horizontal, Layout.side).padding(.top, 26)

            HStack(spacing: 12) {
                LineIcon(systemName: "bubble.left", size: 22).frame(width: 26)
                Text("\(c.manager.shortAtStart) has the details and will look after you on the day.")
                    .font(.caption).foregroundStyle(c.inkSoft).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Layout.side + Space.l).padding(.top, 14)

            Spacer(minLength: Space.l)
            Button("Done") { dismiss() }.buttonStyle(.primary)
                .padding(.horizontal, Layout.side).padding(.bottom, Space.l)
        }
        .accessibilityElement(children: .contain)
    }

    private func calendarIcon(_ r: CalendarResult) -> String {
        r == .added ? "calendar.badge.checkmark" : r == .adding ? "calendar" : "calendar.badge.exclamationmark"
    }
    private func calendarTitle(_ r: CalendarResult) -> String {
        switch r {
        case .adding: "Adding to your calendar"
        case .added: "Added to your calendar"
        case .denied: "Not in your calendar"
        case .failed: "Couldn't add to your calendar"
        }
    }
    private func calendarDetail(_ r: CalendarResult) -> String {
        switch r {
        case .adding: "One moment"
        case .added: "With a reminder 30 minutes before"
        case .denied: "Allow MAV to add events in Settings › Privacy › Calendars"
        case .failed: "Your booking is still confirmed"
        }
    }
}
