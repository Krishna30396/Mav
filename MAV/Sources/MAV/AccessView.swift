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
                    TopBar(root: "Guest Arrival")
                        .padding(.horizontal, -Layout.side)
                    Group {
                        if let g = store.guest { guestBody(g) } else { emptyBody }
                    }
                    .padding(.leading, 22 - Layout.side)          // every left edge at 22
                    invitesSection
                        .padding(.top, 34)
                }
                .padding(.horizontal, Layout.side)
                .padding(.bottom, Space.xl + 96)                // "Your guests / Invite" clears the tab bar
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
                .padding(.leading, 22 - Layout.side)          // at the 22 pt margin
                // rows on the page, a hairline under each
                VStack(spacing: 0) {
                    ForEach(list) { inv in
                        Button { Haptics.tap(); openPass = inv } label: { InviteRow(invite: inv) }
                            .buttonStyle(PressStyle())
                    }
                }
            }
        }
    }

    // MARK: guest present

    @ViewBuilder private func guestBody(_ g: Guest) -> some View {
        let time = Date(timeIntervalSince1970: g.ts)
        VStack(alignment: .leading, spacing: 17) {
            StackedDisplay(lines: headline(g), size: displaySize, lineHeight: displayLine, style: .largeTitle, color: c.displayInk)
            HStack(spacing: Space.s) {
                Text(time, style: .time)
                Text("•").accessibilityHidden(true)
                Text("Gate 2")
            }
            .font(.body).tracking(0.16).foregroundStyle(c.ink2.mix(with: c.ink, by: 0.3))
        }
        .padding(.top, 24)

        // the guest, on the background: a 64 pt monogram in a 1 pt champagne ring, name, visit and state (no panel, no halo)
        HStack(spacing: 16) {
            Monogram(initials: g.name.initials, size: 64)
            VStack(alignment: .leading, spacing: 0) {
                Text(g.name).heading(18.5, relativeTo: .title2).foregroundStyle(c.ink)
                Text(visit(g)).font(.caption).foregroundStyle(c.inkSoft)
                    .padding(.top, 4).padding(.bottom, 8)
                // the state in plain words beside a dot, not a pill
                StatusDot(text: pill(g), color: g.status == "declined" ? StatusTone.bad : (g.status == "approved" ? c.accent : c.gold))
            }
            .layoutPriority(1)
        }
        .padding(.top, 40)

        VStack(alignment: .leading, spacing: 0) {
            switch g.status {
            case "waiting":
                TimelineStep(title: "Waiting for you", detail: "Since \(time.formatted(date: .omitted, time: .shortened))", state: .current, isFirst: true)
                TimelineStep(title: "At the gate", detail: "Security will walk them up once you say yes", state: .upcoming, isLast: true)
            case "approved":
                TimelineStep(title: "Let in", detail: "Just now · the gate has been told", state: .current, isFirst: true)
                TimelineStep(title: "On the way up", detail: "Security is walking your guest up", state: .upcoming, isLast: true)
            default:
                TimelineStep(title: "Declined", detail: time.formatted(date: .omitted, time: .shortened), state: .current, isFirst: true)
                TimelineStep(title: "Security told", detail: "The visitor has been turned away", state: .upcoming, isLast: true)
            }
        }
        .padding(.top, 22)
        .padding(.leading, -8)

        Group {
            switch g.status {
            case "waiting":
                // Let them in is the champagne button, Decline the quiet outline one; Decline sits left, Approve right
                VStack(alignment: .leading, spacing: Space.m) {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 19) { decline.frame(width: 128); approve }   // Decline: the quieter, narrower one
                        VStack(spacing: Space.m) { approve; decline }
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
        .padding(.trailing, 22 - Layout.side)          // buttons span 22 to 22
    }

    private var approve: some View {
        Button("Let them in") { Task { await store.decideGuest(true) } }.buttonStyle(.primary)
    }
    private var decline: some View {
        Button("Decline") { Haptics.tap(); Task { await store.decideGuest(false) } }.buttonStyle(.secondary)
    }

    private func headline(_ g: Guest) -> [String] {
        switch g.status {
        case "waiting": ["A guest is", "at the gate"]
        case "approved": ["Your guest", "is on the way"]
        default: ["Visit", "declined"]
        }
    }
    /// Home's display size: IRIS 46/46, Wave its own display type at 44.
    private var displaySize: CGFloat { c.isSignature ? 46 : 44 }
    private var displayLine: CGFloat? { c.isSignature ? 46 : nil }

    /// "First visit" for "1 Visit"; otherwise the gate's detail in two parts, as she'd say it:
    /// "Invited by you · Gate 2" (never the raw "pass XXX verified").
    private func visit(_ g: Guest) -> String {
        let d = g.detail.trimmingCharacters(in: .whitespaces)
        if d.lowercased() == "1 visit" || d.lowercased() == "first visit" { return "First visit" }
        let parts = d.components(separatedBy: " · ")
            .filter { !$0.localizedCaseInsensitiveContains("verified") }
            .map { $0.hasPrefix("Invited by ") ? "Invited by you" : $0 }
        return parts.prefix(2).joined(separator: " · ")
    }

    private func pill(_ g: Guest) -> String {
        switch g.status { case "waiting": "Waiting for you"; case "approved": "Let in"; default: "Declined" }
    }

    // MARK: nobody expected

    @ViewBuilder private var emptyBody: some View {
        VStack(alignment: .leading, spacing: 17) {
            StackedDisplay(lines: ["No guests", "expected"], size: displaySize, lineHeight: displayLine, style: .largeTitle, color: c.displayInk)
            Text("When someone arrives at Gate 2, you'll see them here and on your lock screen.")
                .font(.subheadline).foregroundStyle(c.ink2.mix(with: c.ink, by: 0.3))
                .frame(maxWidth: 300, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.top, 24)

        VStack(alignment: .leading, spacing: 0) {
            TimelineStep(title: "Invite a guest", detail: "Send them a pass with their name and time", state: .current, isFirst: true)
            TimelineStep(title: "Pass ready at the gate", detail: "Security is told before they arrive", state: .upcoming, isLast: true)
        }
        .padding(.top, 40)
        .padding(.leading, -8)

        Button("Invite a guest") { showInvite = true }.buttonStyle(.primary)
            .padding(.top, 22)
            .padding(.trailing, 22 - Layout.side)
    }
}
