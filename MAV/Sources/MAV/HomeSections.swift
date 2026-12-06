import SwiftUI

// Pieces both worlds' Home screens share: the day's plans, notices, and the Residence Manager's one-time introduction.

// MARK: - Residence Manager introduction (first open after sign-in, once per world)

struct ManagerIntroSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let c = store.community
        let m = store.manager
        ScrollView {
            VStack(spacing: Space.xl) {
                Text(c.isSignature ? "Your residence manager" : "Your concierge desk")
                    .overlineStyle(c)
                    .padding(.top, Space.xxl)
                PersonPhoto(m, size: 108, halo: true)
                    .padding(.vertical, Space.l)
                VStack(spacing: 6) {
                    Text(m.name).display(38, relativeTo: .title).foregroundStyle(c.ink)
                        .multilineTextAlignment(.center)
                        .accessibilityAddTraits(.isHeader)
                    Text(c.manager.presence).font(.caption).foregroundStyle(c.inkSoft)
                }
                Text("Hello, \(store.firstName). \(m.message ?? c.manager.intro)")
                    .font(.body).foregroundStyle(c.ink.mix(with: c.ink2, by: 0.2))
                    .lineSpacing(3)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, Space.xl).padding(.vertical, Space.l)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .glass(radius: Radius.tile)
                VStack(spacing: Space.m) {
                    Button("Message \(c.manager.short)") {
                        Haptics.tap()
                        dismiss()
                        store.tab = .concierge
                    }
                    .buttonStyle(.primary)
                    Button("Not now") { dismiss() }.buttonStyle(.secondary)
                }
                .padding(.top, Space.s)
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
    }
}

// MARK: - The day's plans

/// Today's plans from the console (bookings, visits, scheduled services), then what's coming up.
struct PlansSection: View {
    enum Style { case rows, timeline }
    @Environment(AppStore.self) private var store
    var style: Style = .rows

    var body: some View {
        let c = store.community
        let today = store.plansToday, upcoming = Array(store.plansUpcoming.prefix(3))
        VStack(alignment: .leading, spacing: Layout.section) {
            if !today.isEmpty { group("Today's plans", today, showDay: false) }
            if !upcoming.isEmpty { group("Coming up", upcoming, showDay: true) }
            if today.isEmpty && upcoming.isEmpty {
                VStack(alignment: .leading, spacing: Space.m) {
                    Overline("Today's plans").padding(.leading, 4)
                    GlassRow(leading: { LineIcon(systemName: "calendar", size: 24) }, title: "Nothing planned today",
                             subtitle: "Ask \(c.manager.short) for a booking or a service", chevron: false)
                }
            }
        }
    }

    @ViewBuilder private func group(_ title: String, _ plans: [Plan], showDay: Bool) -> some View {
        let c = store.community
        VStack(alignment: .leading, spacing: Space.m) {
            Overline(title).padding(.leading, 4)
            switch style {
            case .rows:
                ForEach(plans) { p in
                    Button { open(p) } label: { PlanLine(plan: p, showDay: showDay) }.buttonStyle(PressStyle())
                }
            case .timeline:
                VStack(spacing: 0) {
                    ForEach(plans) { p in
                        Button { open(p) } label: { PlanTimelineLine(plan: p, showDay: showDay) }.buttonStyle(.plain)
                        if p.id != plans.last?.id { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1).padding(.leading, 86) }
                    }
                }
                .glass(radius: Radius.tile)
            }
        }
    }

    private func open(_ p: Plan) {
        Haptics.tap()
        store.tab = p.type == "visit" ? .access : .concierge
    }
}

enum PlanStatus {
    /// Calm words for a plan's state, and whether it is settled (champagne) or still pending (tan).
    static func label(_ p: Plan) -> (String, Color?)? {
        guard let s = p.status else { return nil }
        switch (p.type, s) {
        case ("booking", "confirmed"): return ("Confirmed", StatusTone.good)
        case ("booking", "requested"): return ("Requested", nil)
        case ("visit", "invited"): return ("Invited", nil)
        case ("visit", "arrived"): return ("At the gate", nil)
        case ("visit", "approved"): return ("Let in", StatusTone.good)
        case ("service", "raised"): return ("Received", nil)
        case ("service", "assigned"): return ("Confirmed", StatusTone.good)
        case ("service", "on_way"): return ("On the way", nil)
        case ("service", "arrived"): return ("Arrived", nil)
        case ("service", "done"), ("service", "rated"): return ("Done", StatusTone.good)
        default: return nil
        }
    }

    /// "Tomorrow · 6:00 AM" / "Sat · 6:00 AM" for plans beyond today.
    static func day(_ p: Plan) -> String {
        let d = Date(timeIntervalSince1970: p.startTs)
        let cal = Calendar.current
        let dayWord = cal.isDateInTomorrow(d) ? "Tomorrow" : d.formatted(.dateTime.weekday(.abbreviated))
        return "\(dayWord) · \(p.timeLabel)"
    }
}

/// A plan as a glass row: icon, title, time and place, its state.
struct PlanLine: View {
    @Environment(AppStore.self) private var store
    let plan: Plan
    var showDay = false
    var body: some View {
        let c = store.community
        HStack(spacing: 15) {
            LineIcon(systemName: plan.icon ?? "calendar", size: 24)
            VStack(alignment: .leading, spacing: 2) {
                Text(plan.title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                Text([showDay ? PlanStatus.day(plan) : plan.timeLabel, plan.place].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(c.inkSoft)
            }
            .multilineTextAlignment(.leading)
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            if let s = PlanStatus.label(plan) { StatusPill(text: s.0, tone: s.1) }
        }
        .padding(.leading, 16).padding(.trailing, 14).padding(.vertical, 12)
        .frame(minHeight: 62)
        .glass(radius: Radius.tile)
        .accessibilityElement(children: .combine)
    }
}

/// Wave's plans: the time leads, like an itinerary.
struct PlanTimelineLine: View {
    @Environment(AppStore.self) private var store
    let plan: Plan
    var showDay = false
    var body: some View {
        let c = store.community
        HStack(alignment: .center, spacing: 0) {
            VStack(alignment: .leading, spacing: 1) {
                if showDay {
                    Text(PlanStatus.day(plan).components(separatedBy: " · ").first ?? "")
                        .font(.caption2.weight(.medium)).tracking(0.8).textCase(.uppercase).foregroundStyle(c.inkSoft)
                }
                Text(plan.timeLabel.components(separatedBy: " – ").first ?? plan.timeLabel)
                    .font(.footnote.weight(.semibold).monospacedDigit()).foregroundStyle(c.accent)
                    .lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(width: 70, alignment: .leading)
            Rectangle().fill(c.accent.opacity(0.35)).frame(width: 1, height: 34).padding(.trailing, 15).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(plan.title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                if let place = plan.place, !place.isEmpty { Text(place).font(.caption).foregroundStyle(c.inkSoft) }
            }
            .multilineTextAlignment(.leading)
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            if let s = PlanStatus.label(plan) { StatusPill(text: s.0, tone: s.1) }
        }
        .padding(.leading, 16).padding(.trailing, 14).padding(.vertical, 12)
        .frame(minHeight: 62)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Notices

struct NoticesSection: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        if !store.notices.isEmpty {
            VStack(alignment: .leading, spacing: Space.m) {
                Overline("Notices").padding(.leading, 4)
                VStack(spacing: 0) {
                    let items = Array(store.notices.prefix(3))
                    ForEach(items) { n in
                        HStack(alignment: .top, spacing: 15) {
                            LineIcon(systemName: "newspaper", size: 22).padding(.top, 2)
                            VStack(alignment: .leading, spacing: 3) {
                                HStack(alignment: .firstTextBaseline) {
                                    Text(n.title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                                        .multilineTextAlignment(.leading).layoutPriority(1)
                                    Spacer(minLength: Space.s)
                                    if let d = n.dateLabel { Text(d).font(.caption2).foregroundStyle(c.inkFaint) }
                                }
                                Text(n.body).font(.caption).foregroundStyle(c.inkSoft)
                                    .lineSpacing(2).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .padding(.leading, 16).padding(.trailing, 16).padding(.vertical, 13)
                        .accessibilityElement(children: .combine)
                        if n.id != items.last?.id { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1) }
                    }
                }
                .glass(radius: Radius.tile)
            }
        }
    }
}

// MARK: - Retry line

/// A calm "not sent" line with a retry, used wherever a write to the console can fail.
struct NotSentLine: View {
    @Environment(AppStore.self) private var store
    var text: String = AppStore.notSent
    var body: some View {
        let c = store.community
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            Image(systemName: "arrow.clockwise").font(.caption2.weight(.medium))
            Text(text).font(.caption).fixedSize(horizontal: false, vertical: true)
        }
        .foregroundStyle(c.inkSoft.mix(with: c.gold, by: 0.25))
        .accessibilityElement(children: .combine)
    }
}
