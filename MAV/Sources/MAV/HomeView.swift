import SwiftUI

struct HomeView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dynamicTypeSize) private var typeSize
    @Binding var tab: Tab
    @State private var showProfile = false
    @State private var showSky = false
    @ScaledMetric(relativeTo: .title) private var heroMinHeight: CGFloat = 300
    @ScaledMetric(relativeTo: .subheadline) private var planWidth: CGFloat = 190
    @ScaledMetric(relativeTo: .caption) private var skyMinHeight: CGFloat = 150
    @ScaledMetric(relativeTo: .footnote) private var controlSize: CGFloat = 44

    var c: Community { store.community }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    hero(topInset: geo.safeAreaInsets.top)
                    VStack(alignment: .leading, spacing: Space.l) {
                        NowCard(tab: $tab, showSky: $showSky)
                        todaysPlans
                        skyCard
                        boxes
                    }
                    .padding(.horizontal, Space.l)
                }
                .padding(.bottom, Space.xxl)
            }
            .background(c.background)
            .ignoresSafeArea(edges: .top)
        }
        .sheet(isPresented: $showProfile) { ProfileView() }
        .sheet(isPresented: $showSky) { SkyIslandView() }
    }

    /// The hero image runs under the status bar; its controls start below the real safe-area inset.
    private func hero(topInset: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            Text("\(Greeting.now), \(store.firstName)").displayFont(30, c)
            Text(c.home).font(.subheadline).opacity(0.8)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, Space.l)
        // room for the status bar and the control row, so large text never runs under them
        .padding(.top, topInset + Space.s + controlSize + Space.xl)
        .padding(.bottom, Space.l)
        .frame(maxWidth: .infinity, minHeight: heroMinHeight + topInset, alignment: .bottomLeading)
        .overlay(alignment: .top) {
            HStack(alignment: .center) {
                HStack(spacing: Space.xs) {
                    Circle().fill(store.connected ? StatusTone.good : StatusTone.bad).frame(width: 6, height: 6)
                    Text(store.connected ? "Live" : "Offline").font(.caption2.weight(.medium))
                }
                .padding(.horizontal, Space.s).padding(.vertical, Space.xs)
                .background(.ultraThinMaterial, in: Capsule())
                Spacer()
                Button { showProfile = true } label: {
                    Text(store.residentName.initials).font(.footnote.weight(.semibold))
                        .frame(width: controlSize, height: controlSize).background(.ultraThinMaterial, in: Circle())
                }
                .accessibilityLabel("Profile")
            }
            .foregroundStyle(.white)
            .padding(.horizontal, Space.l)
            .padding(.top, topInset + Space.s)
        }
        .background {
            Assets.image(c.heroImage).resizable().scaledToFill()
                .overlay(LinearGradient(colors: [.black.opacity(0.35), .clear, .black.opacity(0.65)], startPoint: .top, endPoint: .bottom))
        }
        .clipped()
    }

    private var todaysPlans: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            SectionTitle("Today's plans", c)
            if store.bookings.isEmpty {
                Text("Nothing planned")
                    .font(.subheadline).foregroundStyle(c.inkSoft).padding(Space.l).frame(maxWidth: .infinity, alignment: .leading).card(c)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: Space.m) {
                        ForEach(store.bookings) { b in
                            VStack(alignment: .leading, spacing: Space.xs) {
                                Image(systemName: b.icon).foregroundStyle(c.accent)
                                Text(b.title).font(.subheadline.weight(.semibold)).foregroundStyle(c.ink).lineLimit(2)
                                Text("\(b.when) · \(b.place)").font(.caption).foregroundStyle(c.inkSoft).lineLimit(2)
                            }
                            .padding(Space.m).frame(width: planWidth, alignment: .leading).card(c)
                            .transition(.scale(scale: 0.9).combined(with: .opacity))
                        }
                    }
                }
                .scrollClipDisabled()
            }
        }
    }

    private var skyCard: some View {
        Button { showSky = true } label: {
            let name = VStack(alignment: .leading, spacing: Space.xs) {
                SkyPill(sky: store.sky)
                Text(c.skyName).displayFont(22, c, weight: .medium)
                Text(store.sky.note).font(.caption).opacity(0.85)
            }
            let stats = Group {
                Label("\(store.sky.windKmh) km/h", systemImage: "wind")
                Label("\(store.sky.tempC)°", systemImage: "thermometer.medium")
                Label("\(store.sky.capacityNow)/\(store.sky.capacityMax)", systemImage: "person.2")
            }
            .font(.caption.monospacedDigit())
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .bottom) {
                    name
                    Spacer(minLength: Space.m)
                    VStack(alignment: .trailing, spacing: 2) { stats }
                }
                VStack(alignment: .leading, spacing: Space.s) {
                    name
                    VStack(alignment: .leading, spacing: 2) { stats }
                }
            }
            .multilineTextAlignment(.leading)
            .foregroundStyle(.white).padding(Space.l)
            .frame(maxWidth: .infinity, minHeight: skyMinHeight, alignment: .bottomLeading)
            .background {
                Assets.image(c.skyImage).resizable().scaledToFill()
                    .overlay(LinearGradient(colors: [.clear, .black.opacity(0.75)], startPoint: .top, endPoint: .bottom))
            }
            .clipShape(RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(c.skyName), \(store.sky.status), wind \(store.sky.windKmh) kilometres an hour")
    }

    private var boxes: some View {
        let columns = typeSize.isAccessibilitySize
            ? [GridItem(.flexible())]
            : [GridItem(.flexible(), spacing: Space.m), GridItem(.flexible(), spacing: Space.m)]
        return LazyVGrid(columns: columns, spacing: Space.m) {
            HomeBox(title: "Ask \(c.manager.short)", icon: "bubble.left.and.text.bubble.right", c: c) { tab = .manager }
            HomeBox(title: "Book \(c.skyName)", icon: "sun.horizon", c: c) { showSky = true }
            HomeBox(title: "Fix something", icon: "cube.transparent", c: c) { tab = .myHome }
            HomeBox(title: "Promises", icon: "checkmark.seal", c: c) { tab = .promises }
        }
    }
}

struct SectionTitle: View {
    let text: String; let c: Community
    init(_ text: String, _ c: Community) { self.text = text; self.c = c }
    var body: some View {
        Text(text).font(.footnote.weight(.semibold)).textCase(.uppercase).tracking(1).foregroundStyle(c.inkSoft)
    }
}

struct HomeBox: View {
    let title: String, icon: String, c: Community
    let action: () -> Void
    @ScaledMetric(relativeTo: .title3) private var iconSize: CGFloat = 40
    @ScaledMetric(relativeTo: .headline) private var minHeight: CGFloat = 120

    var body: some View {
        Button { Haptics.tap(); action() } label: {
            VStack(alignment: .leading, spacing: Space.m) {
                Image(systemName: icon).font(.title3).foregroundStyle(c.accent)
                    .frame(width: iconSize, height: iconSize).background(c.accentSoft, in: RoundedRectangle(cornerRadius: Radius.s, style: .continuous))
                Spacer(minLength: 0)
                Text(title).font(.headline).foregroundStyle(c.ink).multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(Space.l).frame(maxWidth: .infinity, minHeight: minHeight, alignment: .leading).card(c)
        }
        .buttonStyle(PressStyle())
    }
}

struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.scaleEffect(configuration.isPressed ? 0.97 : 1).animation(.snappy(duration: 0.2), value: configuration.isPressed)
    }
}

struct SkyPill: View {
    let sky: SkyStatus
    var color: Color { sky.status == "open" ? StatusTone.good : sky.status == "caution" ? StatusTone.warn : StatusTone.bad }
    var label: String { sky.status == "open" ? "Open" : sky.status == "caution" ? "Limited" : "Closed" }
    var body: some View {
        HStack(spacing: Space.xs) {
            Circle().fill(color).frame(width: 7, height: 7)
            Text(label).font(.caption2.weight(.semibold))
        }
        .padding(.horizontal, Space.s).padding(.vertical, Space.xs).background(.black.opacity(0.45), in: Capsule())
    }
}

/// The single most important thing right now, above the boxes.
/// A guest at the gate is handled by `GuestBanner`, so it is not repeated here.
struct NowCard: View {
    @Environment(AppStore.self) private var store
    @Binding var tab: Tab
    @Binding var showSky: Bool
    var c: Community { store.community }

    var body: some View {
        if let t = store.tickets.first(where: { ["assigned", "on_way", "arrived"].contains($0.status) }) {
            row(icon: "wrench.and.screwdriver", tone: c.accent, title: t.statusHeadline, sub: t.title, cta: "Track") { tab = .myHome }
        } else if let t = store.tickets.first(where: { $0.status == "done" }) {
            row(icon: "checkmark.circle", tone: StatusTone.good, title: "Fixed: \(t.title)", sub: nil, cta: "Rate") { tab = .myHome }
        } else if store.sky.status != "open" {
            row(icon: "wind", tone: store.sky.status == "closed" ? StatusTone.bad : StatusTone.warn,
                title: "\(c.skyName): \(store.sky.note)", sub: nil, cta: "View") { showSky = true }
        } else {
            EmptyView()
        }
    }

    private func row(icon: String, tone: Color, title: String, sub: String?, cta: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: Space.m) {
                Image(systemName: icon).font(.title3).foregroundStyle(tone).frame(minWidth: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(c.ink).lineLimit(3)
                    if let sub { Text(sub).font(.caption).foregroundStyle(c.inkSoft).lineLimit(2) }
                }
                .multilineTextAlignment(.leading)
                .layoutPriority(1)
                Spacer(minLength: Space.s)
                Text(cta).font(.caption.weight(.semibold)).foregroundStyle(c.accent).fixedSize()
            }
            .padding(Space.m).frame(minHeight: 44).card(c)
            .overlay(alignment: .leading) { Capsule().fill(tone).frame(width: 3).padding(.vertical, Space.s) }
        }
        .buttonStyle(PressStyle())
        .transition(.move(edge: .top).combined(with: .opacity))
    }
}

/// In-app version of the gate Live Activity, for when the app is open.
struct GuestBanner: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        if let g = store.guest, g.status == "waiting" {
            let c = store.community
            VStack(alignment: .leading, spacing: Space.m) {
                HStack(spacing: Space.m) {
                    Image(systemName: "person.fill").foregroundStyle(c.accent)
                        .frame(width: 44, height: 44).background(c.accentSoft, in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(g.name) is at the gate").font(.headline).foregroundStyle(c.ink)
                        Text(g.detail).font(.caption).foregroundStyle(c.inkSoft)
                    }
                }
                HStack(spacing: Space.s) {
                    Button { Task { await store.decideGuest(false) } } label: {
                        Text("Decline").frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.bordered)
                    Button { Haptics.success(); Task { await store.decideGuest(true) } } label: {
                        Text("Let in").bold().frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
            .padding(Space.l)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: Radius.l, style: .continuous))
            .shadow(color: .black.opacity(0.18), radius: 20, y: 8)
            .padding(.horizontal, Space.m)
            .transition(.move(edge: .top).combined(with: .opacity))
        }
    }
}
