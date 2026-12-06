import SwiftUI

/// Access (mockup: "Guest Arrival"): who is at the gate, where the approval is, approve / decline, invite a guest,
/// and the guests the resident has invited, with their state. Sizes and spacing follow preview/app.html (#access).
struct AccessView: View {
    @Environment(AppStore.self) private var store
    @State private var showInvite = false
    @State private var openPass: Invite?

    var c: Community { store.community }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    TopBar(root: "Guest Arrival") {
                        Menu {
                            Button("Invite a guest", systemImage: "person.badge.plus") { showInvite = true }
                            Button("Ask \(c.manager.short) about a visitor", systemImage: "bubble.left") { store.tab = .concierge }
                        } label: { NavIcon(systemName: "ellipsis") }
                        .accessibilityLabel("More")
                    }
                    .padding(.horizontal, -Layout.side)
                    Group {
                        if let g = store.guest { guestBody(g) } else { emptyBody }
                    }
                    .padding(.leading, 12)
                    invitesSection
                        .padding(.top, 34)
                }
                .padding(.horizontal, Layout.side)
                .padding(.bottom, Space.xl)
                .contentColumn()
                .animation(c.motionSpring, value: store.guest?.status)
            }
            .scrollIndicators(.hidden)
            .tabBarClearance()
            .background {
                ScreenBackground(image: c.guestImage, imageHeight: 760, grade: .arrival, veil: .arrival,
                                 frameHeight: c.id == "iris" ? 1000 : nil, frameOffset: CGSize(width: -520, height: -318))
            }
            .toolbar(.hidden, for: .navigationBar)
        }
        .sheet(isPresented: $showInvite) {
            InviteGuestSheet()
                .themedSheet(c)
                .presentationDetents([.large])
        }
        .sheet(item: $openPass) { inv in
            InvitePassView(invite: inv)
                .themedSheet(c)
                .presentationDetents([.large])
        }
    }

    // MARK: the resident's guests

    @ViewBuilder private var invitesSection: some View {
        let list = store.invites.filter { $0.status != "cancelled" }
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: Space.m) {
                Overline("Your guests") {
                    LinkAction(title: "Invite") { showInvite = true }
                }
                .padding(.leading, 4)
                ForEach(list) { inv in
                    Button { Haptics.tap(); openPass = inv } label: { InviteRow(invite: inv) }
                        .buttonStyle(PressStyle())
                }
            }
        }
    }

    // MARK: guest present

    @ViewBuilder private func guestBody(_ g: Guest) -> some View {
        let time = Date(timeIntervalSince1970: g.ts)
        VStack(alignment: .leading, spacing: 17) {
            StackedDisplay(lines: headline(g), size: 34, lineHeight: 37, style: .largeTitle, color: c.ink)
            HStack(spacing: Space.s) {
                Text(time, style: .time)
                Text("•").accessibilityHidden(true)
                Text("Gate 2")
            }
            .font(.body).tracking(0.16).foregroundStyle(c.ink2.mix(with: c.ink, by: 0.3))
        }
        .padding(.top, 24)

        // the Guest card (preview .g-card, 270 × 143): translucent frosted olive
        HStack(spacing: 19) {
            Monogram(initials: g.name.initials, size: 92, halo: true)
            VStack(alignment: .leading, spacing: 0) {
                Text(g.name).heading(18.5, relativeTo: .title2).foregroundStyle(c.ink)
                Text("Guest  •  \(g.detail)").font(.caption2).foregroundStyle(c.inkSoft)
                    .padding(.top, 9).padding(.bottom, 19)
                StatusPill(text: pill(g), tone: g.status == "declined" ? StatusTone.bad : (g.status == "approved" ? StatusTone.good : nil))
            }
            .padding(.top, 8)
            .layoutPriority(1)
        }
        .padding(.leading, 7).padding(.trailing, Space.xl).padding(.vertical, 12)
        .frame(minWidth: 270, minHeight: 143, alignment: .leading)
        .glass(radius: Radius.xl, fill: c.guestCard, blur: 0.5)
        .padding(.top, 67)

        VStack(alignment: .leading, spacing: 0) {
            switch g.status {
            case "waiting":
                TimelineStep(title: "Approval Pending", detail: "Since \(time.formatted(date: .omitted, time: .shortened))", state: .current, isFirst: true)
                TimelineStep(title: "At the Gate", detail: "Security is holding the visitor", state: .upcoming, isLast: true)
            case "approved":
                TimelineStep(title: "Approved", detail: "Just now · the gate has been told", state: .current, isFirst: true)
                TimelineStep(title: "On the Way Up", detail: "Security is escorting your guest", state: .upcoming, isLast: true)
            default:
                TimelineStep(title: "Declined", detail: time.formatted(date: .omitted, time: .shortened), state: .current, isFirst: true)
                TimelineStep(title: "Security Informed", detail: "The visitor has been turned away", state: .upcoming, isLast: true)
            }
        }
        .padding(.top, 22)
        .padding(.leading, -8)

        Group {
            switch g.status {
            case "waiting":
                // Approve is the outline button, Decline the champagne one; Decline sits left, Approve right (as on the web twin)
                VStack(alignment: .leading, spacing: Space.m) {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 19) { decline.frame(width: 164); approve }
                        VStack(spacing: Space.m) { decline; approve }
                    }
                    .disabled(store.decidingGuest)
                    // the decision didn't reach the gate: say so calmly and keep the buttons
                    if let err = store.guestDecisionError { NotSentLine(text: err).padding(.leading, 6) }
                }
            case "approved":
                Button("Message \(g.name.split(separator: " ").first.map(String.init) ?? g.name)") { Haptics.tap(); store.tab = .concierge }
                    .buttonStyle(.secondary)
            default:
                Button("Invite another guest") { showInvite = true }.buttonStyle(.secondary)
            }
        }
        .padding(.top, 22)
        .padding(.leading, -8).padding(.trailing, 4)
    }

    private var approve: some View {
        Button("Approve") { Task { await store.decideGuest(true) } }.buttonStyle(.secondary)
    }
    private var decline: some View {
        Button("Decline") { Haptics.tap(); Task { await store.decideGuest(false) } }.buttonStyle(.primary)
    }

    private func headline(_ g: Guest) -> [String] {
        switch g.status {
        case "waiting": ["A guest is", "at the gate"]
        case "approved": ["Your guest", "is on the way"]
        default: ["Visit", "declined"]
        }
    }
    private func pill(_ g: Guest) -> String {
        switch g.status { case "waiting": "Pending"; case "approved": "Approved"; default: "Declined" }
    }

    // MARK: nobody expected

    @ViewBuilder private var emptyBody: some View {
        VStack(alignment: .leading, spacing: 17) {
            StackedDisplay(lines: ["No guests", "expected"], size: 34, lineHeight: 37, style: .largeTitle, color: c.ink)
            Text("When someone arrives at Gate 2, you'll see them here and on your lock screen.")
                .font(.subheadline).foregroundStyle(c.ink2.mix(with: c.ink, by: 0.3))
                .frame(maxWidth: 300, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 24)

        VStack(alignment: .leading, spacing: 0) {
            TimelineStep(title: "Invite a Guest", detail: "Send them a pass with their name and time", state: .current, isFirst: true)
            TimelineStep(title: "Pass Ready at the Gate", detail: "Security is told before they arrive", state: .upcoming, isLast: true)
        }
        .padding(.top, 40)
        .padding(.leading, -8)

        Button("Invite a guest") { showInvite = true }.buttonStyle(.primary)
            .padding(.top, 22)
            .padding(.leading, -8).padding(.trailing, 2)
    }
}
