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

/// Home's "Today's plan": the day's sessions as one timeline that fills the page. The console's plans for today, then
/// sample sessions for the community until the day has at least three.
struct TodayPlan: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        let c = store.community
        let plans = Self.day(store)
        VStack(alignment: .leading, spacing: 9) {
            Overline("Today's plan").padding(.leading, 4)
            VStack(spacing: 0) {
                ForEach(plans) { p in
                    Button { Haptics.tap(); store.tab = p.type == "visit" ? .access : .events } label: { PlanTimelineLine(plan: p) }
                        .buttonStyle(.plain)
                    if p.id != plans.last?.id { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1).padding(.leading, 86) }
                }
            }
            .glass(radius: Radius.tile)
        }
    }

    static func day(_ store: AppStore) -> [Plan] {
        let real = store.plansToday
        guard real.count < 3 else { return real }
        let have = Set(real.map(\.title))
        let cal = Calendar.current, today = cal.startOfDay(for: .now)
        func at(_ h: Int, _ m: Int) -> Double { (cal.date(bySettingHour: h, minute: m, second: 0, of: today) ?? today).timeIntervalSince1970 }
        let c = store.community
        let sample: [Plan] = c.isSignature ? [
            Plan(id: "s-yoga", type: "booking", title: "Morning yoga", timeLabel: "7:00 AM", startTs: at(7, 0), place: "Sky Island deck", icon: "figure.yoga", status: "confirmed"),
            Plan(id: "s-house", type: "service", title: "Housekeeping", timeLabel: "11:00 AM", startTs: at(11, 0), place: store.homeLabel, icon: "sparkles", status: "assigned"),
            Plan(id: "s-swim", type: "booking", title: "Swim coaching · Ira", timeLabel: "5:00 PM", startTs: at(17, 0), place: "Clubhouse pool", icon: "figure.pool.swim", status: "confirmed"),
            Plan(id: "s-dinner", type: "booking", title: "Dinner at the Sky Island", timeLabel: "8:00 PM", startTs: at(20, 0), place: c.skyName, icon: "fork.knife", status: "confirmed"),
        ] : [
            Plan(id: "s-swim", type: "booking", title: "Sunrise swim", timeLabel: "6:30 AM", startTs: at(6, 30), place: "Rooftop pool", icon: "figure.pool.swim", status: "confirmed"),
            Plan(id: "s-house", type: "service", title: "Housekeeping", timeLabel: "11:00 AM", startTs: at(11, 0), place: store.homeLabel, icon: "sparkles", status: "assigned"),
            Plan(id: "s-golf", type: "booking", title: "Golf night", timeLabel: "7:00 PM", startTs: at(19, 0), place: "Golf simulator", icon: "figure.golf", status: "confirmed"),
        ]
        return (real + sample.filter { !have.contains($0.title) }).sorted { $0.startTs < $1.startTs }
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
            if let s = PlanStatus.label(plan) { Text(s.0).font(.caption).foregroundStyle(c.inkSoft).fixedSize() }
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
            if let s = PlanStatus.label(plan) { Text(s.0).font(.caption).foregroundStyle(c.inkSoft).fixedSize() }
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
            // rows on the page, a hairline under each: the title on the left, "Today" on the right, then the words
            VStack(alignment: .leading, spacing: 9) {
                Overline("Notices").padding(.leading, 4)
                VStack(spacing: 0) {
                    ForEach(Array(store.notices.prefix(3))) { n in
                        VStack(alignment: .leading, spacing: 3) {
                            HStack(alignment: .firstTextBaseline) {
                                Text(n.title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                                    .multilineTextAlignment(.leading).layoutPriority(1)
                                Spacer(minLength: Space.s)
                                if let d = n.dateLabel { Text(d).font(.caption).foregroundStyle(c.inkSoft) }
                            }
                            Text(n.body).font(.caption).foregroundStyle(c.inkSoft)
                                .lineSpacing(2).fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.leading, 4).padding(.trailing, 2).padding(.vertical, 13)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
                        .accessibilityElement(children: .combine)
                    }
                }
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


// MARK: - The live request (console phase 3)

/// The request that is open now, live: who is coming and their trade, the server's five stages
/// (Received → Assigned → On the way → Arrived → Done) as thin hairlines, and the time they'll be with her.
/// No box: hairlines above and below, under the manager line on Home and at the top of Requests.
/// It follows the newest open request, from the 3D home, a form or the chat, and updates with the long-poll.
struct LiveTicketCard: View {
    @Environment(AppStore.self) private var store
    var open: (() -> Void)? = nil

    var body: some View {
        if let t = store.liveTicket {
            Group {
                if let open {
                    Button { Haptics.tap(); open() } label: { card(t) }.buttonStyle(PressStyle())
                } else {
                    card(t)
                }
            }
            .transition(.opacity)
        }
    }

    private func card(_ t: Ticket) -> some View {
        let c = store.community
        let tech = t.person
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                // no mark until someone is assigned (the manager line above already has one); then their initials
                if let tech {
                    Monogram(initials: tech.monogram, size: 32).accessibilityHidden(true)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Group {
                        if let tech {
                            Text(tech.name).fontWeight(.medium).foregroundStyle(c.ink)
                                + Text(" · \(tech.trade ?? t.category)").foregroundStyle(c.inkSoft)
                        } else {
                            Text("Finding the right technician").fontWeight(.medium).foregroundStyle(c.ink)
                        }
                    }
                    .font(.subheadline)
                    Text(detail(t)).font(.system(size: 12)).foregroundStyle(c.inkSoft)
                }
                .lineLimit(1).truncationMode(.tail)
                .multilineTextAlignment(.leading)
                .layoutPriority(1)
                Spacer(minLength: 8)
                Text(t.liveLabel)
                    .font(.caption.weight(.medium)).foregroundStyle(c.accent)
                    .contentTransition(.opacity)
            }
            HStack(spacing: 4) {
                ForEach(0..<5, id: \.self) { i in
                    Rectangle().fill(i <= t.stageIndex ? c.accent : c.line.opacity(0.14)).frame(height: 1)
                }
            }
            .accessibilityHidden(true)
            if ["raised", "assigned", "on_way"].contains(t.status), let line = t.escalationLine(fallback: store.managerFirst) {
                Text(line)
                    .font(.caption).foregroundStyle(c.ink2)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .transition(.opacity)
            }
        }
        .padding(.vertical, 12)
        .padding(.leading, 22 - Layout.side)               // the words start at the 22 pt margin
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .overlay(alignment: .top) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
        .contentShape(Rectangle())
        .animation(c.motionSpring, value: t.stageIndex)
        .animation(c.motionSpring, value: t.level)
        .accessibilityElement(children: .combine)
        .accessibilityHint(open == nil ? "" : "Opens your requests")
    }

    /// "With you by 8:10 AM", "Suresh is with you now", "Someone will be with you by 9:33 AM" (received and not late,
    /// by the response deadline); otherwise what the request is.
    private func detail(_ t: Ticket) -> String {
        let time: (Date) -> String = { $0.formatted(date: .omitted, time: .shortened) }
        switch t.status {
        case "assigned", "on_way":
            if let eta = t.eta { return "With you by \(time(eta))" }
        case "arrived":
            return "\(t.person?.firstName ?? "The technician") is with you now"
        case "raised":
            if t.level == 0, t.slaDue > .now { return "Someone will be with you by \(time(t.slaDue))" }
        default: break
        }
        return [t.subject, t.when ?? t.roomName].compactMap { $0 }.joined(separator: " · ")
    }
}
