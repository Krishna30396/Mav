import SwiftUI

/// Home (mockup 1): logo, serif greeting, the one thing that needs you, your manager, your residence and notices. Sizes and spacing follow preview/app.html (#home). Wave has its own composition
/// (WaveHome.swift).
struct HomeView: View {
    @Environment(AppStore.self) private var store
    @State private var showProfile = false
    @State private var showIntro = false
    @State private var showScan = false
    @State private var show3D = false
    /// Tapping "Your home" swaps the photo and the card: her residence fills the top, the Sky Island takes the card.
    @State private var residenceMode = false
    /// The greeting rises into place on arrival, then the live line fades in under it.
    @State private var greetIn = false
    @State private var liveIn = false
    /// The swap: the hero's photo, the photo of the card that is opening over it (nil when still), how far it has
    /// opened, how much of the card's glass is still on it, and whether the card is showing.
    @State private var heroImage = "brochure-sky-island-above"
    /// The hero's height before a swap began: the old photo holds exactly this size until the opening covers it.
    /// Where the card sits in each view (false = Sky Island, true = the tower): the photo is cut at the higher of the two.
    /// The shrinking container fades into the card once it lands (closing only).
    /// true while the card grows into the top, false while the top shrinks back into the card
    @State private var cardShown = true
    @State private var swapping = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var path = NavigationPath()
    /// Home's scroll position: both views of the page start at the top, so the photo is cut on the same line every time.
    @State private var scroll = ScrollPosition(edge: .top)
    // IRIS's mark is 219 × 204: 52 × 48 pt sits beside Wave's 38 pt wordmark without towering over the header (web .logo)
    @ScaledMetric(relativeTo: .largeTitle) private var logoScaled: CGFloat = 48
    private var logoHeight: CGFloat { min(logoScaled, 61) }

    var c: Community { store.community }

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if c.isSignature { irisHome } else {
                    WaveHome(openProfile: { showProfile = true },
                             openSky: { path.append(EventsRoute.collection("w-roof")) },
                             openResidence: { path.append(HomeRoute.her) },
                             openRequests: { path.append(HomeRoute.residence) })
                }
            }
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: HomeRoute.self) { route in
                switch route {
                case .residence: MyResidenceView()
                case .ledger: PromiseLedgerView()
                case .her: HerResidenceView(openLedger: { path.append(HomeRoute.ledger) },
                                            openRequests: { path.append(HomeRoute.residence) },
                                            openProfile: { showProfile = true })
                }
            }
            .eventsDestinations(c)
        }
        .sheet(isPresented: $showProfile) { ProfileView().themedSheet(c) }
        // the Residence Manager introduces themselves once, on the first open after sign-in
        .sheet(isPresented: $showIntro, onDismiss: { store.markIntroSeen(c) }) {
            ManagerIntroSheet().themedSheet(c).presentationDetents([.large])
        }
        .task {
            guard !store.introSeen(c) else { return }
            try? await Task.sleep(for: .seconds(0.9))
            if !store.introSeen(c) { showIntro = true }
        }
    }

    private var irisHome: some View {
        GeometryReader { outer in
            ScrollView {
                // The client's layout: greeting over the Sky Island, her residence as a card, four actions. Tapping the card
                // opens it into the top of the screen (her residence); the Sky Island returns as the card, and the actions
                // become her home's details in sections. Spacing follows the screen's height.
                VStack(alignment: .leading, spacing: 0) {
                    topRow
                    Spacer(minLength: 22).frame(maxHeight: 120)
                    head
                        .onGeometryChange(for: CGFloat.self) { $0.frame(in: .named(Self.page)).minY } action: { y in
                            store.homeHeadTop[c.id] = y
                        }
                    if !residenceMode {
                        VStack(alignment: .leading, spacing: 12) {
                            swapCard
                            ManagerLine()
                            LiveTicketCard(open: { path.append(HomeRoute.residence) })
                        }
                        .padding(.top, 22)
                        .transition(.opacity)
                    } else {
                        // her residence: the photo is cut exactly where it is on Home, and "Residence" starts
                        // where the card's top was
                        Color.clear.frame(height: 0)
                            .anchorPreference(key: SwapCardKey.self, value: .bounds) { $0 }
                            .padding(.top, 22)
                    }
                    homeBody
                        .padding(.top, residenceMode ? 0 : 20)
                        .frame(maxHeight: .infinity, alignment: .top)
                }
                .padding(.horizontal, Layout.side)
                .padding(.bottom, 11)
                .frame(minHeight: max(0, outer.size.height - (store.tabBarHidden ? 0 : store.tabBarSpace)), alignment: .top)
                .contentColumn()
                // The photo lives in the page itself (as on the web twin), measured in the page's own coordinates: it
                // no longer depends on the scroll offset, the keyboard leaving Concierge, or a late safe-area change, so
                // it sits exactly as on first load whenever Home comes back.
                .backgroundPreferenceValue(SwapCardKey.self) { anchor in
                    GeometryReader { g in
                        if let anchor {
                            photoLayer(height: g[anchor].minY + 6 + outer.safeAreaInsets.top, width: g.size.width)
                                .offset(y: -outer.safeAreaInsets.top)
                        }
                    }
                }
                .coordinateSpace(.named(Self.page))
            }
            .scrollPosition($scroll)
            .scrollClipDisabled()
            .scrollIndicators(.hidden)
            .tabBarClearance()
        }
        .ignoresSafeArea(.keyboard)
        .background { HomeBackdrop() }
        .onAppear {
            store.scheduleAutoGuest()                  // a guest arrives a few seconds in (once per launch, IRIS only)
            guard !greetIn else { return }
            withAnimation(.timingCurve(0.16, 1, 0.3, 1, duration: 0.9).delay(0.15)) { greetIn = true }
            withAnimation(.easeOut(duration: 0.6).delay(0.85)) { liveIn = true }
        }
        .sheet(isPresented: $showScan) { ScanSheet().themedSheet(c) }
        // after a request is sent from the 3D, it closes and Requests opens
        .fullScreenCover(isPresented: $show3D) {
            Flat3DScreen(onSent: {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { path.append(HomeRoute.residence) }
            })
            .environment(store)
        }
    }

    private var topRow: some View {
        HStack(spacing: 6) {
            if residenceMode {
                // her residence is its own page: back to the Sky Island
                Button { swap() } label: {
                    Image(systemName: "chevron.left").font(.system(size: 19, weight: .light)).foregroundStyle(c.ink)
                        .frame(width: 44, height: 44, alignment: .leading).contentShape(Rectangle())
                }
                .accessibilityLabel("Back")
                .padding(.vertical, -4)
                .transition(.opacity)
            } else {
                Text(c.name).font(.caption2.weight(.semibold)).tracking(1.8).textCase(.uppercase)
                    .foregroundStyle(c.ink2).accessibilityLabel(c.fullName)
                    .padding(.leading, 2)
                    .transition(.opacity)
            }
            Spacer()
            // the bell sits just left of the profile
            Button { Haptics.tap(); store.tab = .concierge } label: {
                Image(systemName: "bell").font(.system(size: 15, weight: .light)).foregroundStyle(c.ink)
                    .frame(width: 36, height: 36)
                    .overlay(Circle().strokeBorder(c.line.opacity(0.24), lineWidth: 1))
                    .overlay(alignment: .topTrailing) {
                        if store.managerTyping { Circle().fill(c.gold).frame(width: 6, height: 6).offset(x: -3, y: 3) }
                    }
                    .frame(minWidth: 44, minHeight: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel("Messages from \(c.manager.short)")
            Button { showProfile = true } label: {
                ResidentAvatar(size: 36)
                    .frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
            }
            .accessibilityLabel("Profile and homes")
        }
        .padding(.top, 6)
    }

    // MARK: the photo at the top, and the swap

    /// The page's own coordinate space (the photo's cut and the greeting's line are measured in it).
    private static let page = "homePage"
    private static let skyHero = "brochure-sky-island-above"
    private static let homeHero = "brochure-residence-bedroom"
    /// The container's move: eases out of the card's place and settles into the hero's, no bounce (0.56 s).
    private static let openCurve = Animation.timingCurve(0.45, 0, 0.2, 1, duration: 0.56)
    /// Then the photo fills the container that has arrived (from 0.38 s).
    /// Text that leaves goes quickly; text that arrives waits for the container to be nearly open.
    private var textSwap: AnyTransition {
        .asymmetric(insertion: .opacity.animation(.timingCurve(0.16, 1, 0.3, 1, duration: 0.44).delay(0.56)),
                    removal: .opacity.animation(.easeIn(duration: 0.15)))
    }

    /// The hero photo, ending just under the card's top edge (on her residence page, under the first section).
    /// Opening her residence cross-fades the photo; nothing moves.
    private func photoLayer(height: CGFloat, width: CGFloat) -> some View {
        ZStack(alignment: .topLeading) {
            HeroPhoto(name: heroImage, size: CGSize(width: width, height: max(0, height)), fade: residenceMode)
                .id(heroImage)
                .transition(.opacity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .accessibilityHidden(true)
    }

    /// Sky Island ↔ her residence: the residence opens as its own page with a soft fade (its sections rise in);
    /// the back arrow returns to the Sky Island.
    private func swap() {
        guard !swapping else { return }
        swapping = true
        Haptics.tap()
        let next = !residenceMode
        scroll.scrollTo(edge: .top)                    // each view opens at its top (web: home.scrollTop = 0)
        withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .easeInOut(duration: 0.42)) {
            residenceMode = next
            heroImage = next ? Self.homeHero : Self.skyHero
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { swapping = false }
    }

    // MARK: the words over the hero

    @ViewBuilder private var head: some View {
        ZStack(alignment: .topLeading) {
            if residenceMode {
                VStack(alignment: .leading, spacing: 0) {
                    StackedDisplay(lines: towerLines, size: 46, lineHeight: 46, color: c.displayInk)
                    // the live line's colour, 8 pt higher than Home's line; the 8 pt below keeps the head (and the cut) the same
                    Text(towerLine).font(.footnote).foregroundStyle(c.ink).lineLimit(1).minimumScaleFactor(0.8)
                        .padding(.bottom, 8)
                }
                .transition(textSwap)
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    // the text slides up from below its own baseline (clipped), not the whole block
                    StackedDisplay(lines: ["\(Greeting.now),", "\(store.firstName)."], size: 46, lineHeight: 46, color: c.displayInk)
                        .offset(y: greetIn ? 0 : 56)
                        .opacity(greetIn ? 1 : 0)
                        .mask(Rectangle().padding(.bottom, -12))
                    // where the Sky Island stands on the left; the weather on the right of the same line
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        Text(skyLine).lineLimit(1).minimumScaleFactor(0.8).layoutPriority(1)
                        Spacer(minLength: 0)
                        Text(weatherLine).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .font(.footnote).foregroundStyle(c.ink)
                    .opacity(liveIn ? 1 : 0).offset(y: liveIn ? 0 : 6)
                }
                .transition(textSwap)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 2)
        .accessibilityElement(children: .combine)
    }

    /// "Tower 1," / "Flat D." from "Tower 1 · Flat D".
    private var towerLines: [String] {
        let parts = homeName.components(separatedBy: " · ")
        guard parts.count == 2 else { return [homeName] }
        return ["\(parts[0]),", "\(parts[1])."]
    }

    /// "Welcome home · 4 bedrooms · All is well" (nothing open), else "Welcome home · 4 bedrooms"
    private var towerLine: String { "Welcome home · 4 bedrooms" + (openRequests == 0 ? " · All is well" : "") }
    /// The Home card: "All is well", or gently "1 in progress" / "3 in progress".
    private var statusWord: String { openRequests == 0 ? "All is well" : "\(openRequests) in progress" }

    private var airWord: String { store.sky.aqi <= 50 ? "Air is good" : store.sky.aqi <= 100 ? "Air is fair" : "Air is poor" }

    /// "Sky Island open until 11 pm" (left) and "22° · Air is good" (right) (copywriter: plain words, not "AQI").
    private var skyLine: String {
        let s = store.sky
        return s.status == "closed" ? "\(c.skyName) closed for now" : "\(c.skyName) open\(s.openUntil.map { " until \($0.lowercased())" } ?? "")"
    }
    private var weatherLine: String { "\(store.sky.tempC)° · \(airWord)" }

    // MARK: the card

    /// The other place, as a card: its photo, its name and one live line. Tapping it opens it into the top.
    private var swapCard: some View {
        let photo = residenceMode ? Self.skyHero : Self.homeHero
        return Button { swap() } label: {
            HStack(spacing: 13) {
                Assets.image(photo).resizable().scaledToFill()
                    .frame(width: 58, height: 58)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 3) {
                    Text(residenceMode ? c.skyName : homeName).heading(relativeTo: .headline).foregroundStyle(c.ink).lineLimit(1)
                    Text(residenceMode ? skyCardLine : "Your residence · \(statusWord)").font(.caption).foregroundStyle(c.inkSoft).lineLimit(1)
                }
                Spacer(minLength: 0)
                Image(systemName: "arrow.left.arrow.right")
                    .font(.system(size: 14, weight: .medium)).foregroundStyle(c.onAccent)
                    .frame(width: 40, height: 40).background(Circle().fill(c.accent))
            }
            .padding(.leading, 10).padding(.trailing, 12).padding(.vertical, 10)
            .glass(radius: Radius.md)
            .opacity(cardShown ? 1 : 0)
            .scaleEffect(cardShown ? 1 : 0.97)
            .contentShape(RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .anchorPreference(key: SwapCardKey.self, value: .bounds) { $0 }
        .accessibilityLabel(residenceMode ? "Show \(c.skyName)" : "Show your residence, \(homeName)")
    }

    private var skyCardLine: String {
        let open = store.sky.status == "closed" ? "Closed for now" : "Open\(store.sky.openUntil.map { " until \($0)" } ?? " now")"
        return "\(open) · \(airWord)"
    }

    // MARK: below the card

    @ViewBuilder private var homeBody: some View {
        let leave = AnyTransition.asymmetric(insertion: .identity, removal: .opacity.animation(.easeIn(duration: 0.15)))
        ZStack(alignment: .top) {
            if residenceMode { residenceSections.transition(leave) } else { actionTiles.transition(leave) }
        }
    }

    /// Her home, in two sections (shared with Wave's residence page).
    private var residenceSections: some View {
        ResidenceSections(openLedger: { path.append(HomeRoute.ledger) }, openRequests: { path.append(HomeRoute.residence) },
                          openProfile: { showProfile = true }, open3D: { show3D = true })
    }

    /// Scan (champagne), Invite a guest, Get help, Book. The rows grow with the screen.
    private var actionTiles: some View {
        VStack(spacing: 12) {
            HStack(spacing: 12) {
                HomeTile(icon: "qrcode.viewfinder", title: "Scan", detail: "Gates, lifts, amenities", lit: true) { showScan = true }
                HomeTile(icon: "person.badge.plus", title: "Invite a guest", detail: "Send a gate pass") { store.tab = .access }
            }
            .modifier(Rise(delay: 0.42))
            HStack(spacing: 12) {
                HomeTile(icon: "wrench.adjustable", title: "Get help", detail: "Repairs and cleaning") { store.tab = .concierge }
                HomeTile(icon: "calendar", title: "Book", detail: "Spa, courts, spaces") { store.tab = .events }
            }
            .modifier(Rise(delay: 0.5))
        }
        .frame(maxHeight: .infinity)
    }

    private var statusLine: String { HomeStatus.line(store) }

    private var homeName: String { store.homeLabel }
    private var openRequests: Int { store.tickets.filter(\.isOpen).count }

}

/// Where the swap card sits, so the photo layer behind the page can open from its frame.
private struct SwapCardKey: PreferenceKey {
    static var defaultValue: Anchor<CGRect>? = nil
    static func reduce(value: inout Anchor<CGRect>?, nextValue: () -> Anchor<CGRect>?) { value = value ?? nextValue() }
}

/// The hero: a photo at a fixed size, shaded so the words over it read, fading into the page at the foot.
private struct HeroPhoto: View {
    @Environment(AppStore.self) private var store
    let name: String
    let size: CGSize
    /// On her residence page nothing covers the photo's foot, so it fades out into the page instead of ending on an edge.
    var fade = false
    var body: some View {
        let veil = Color(red: 8 / 255, green: 12 / 255, blue: 6 / 255)
        ZStack {
            Assets.image(name).resizable().scaledToFill().frame(width: size.width, height: size.height).clipped()
            LinearGradient(stops: [.init(color: veil.opacity(0.74), location: 0), .init(color: veil.opacity(0.5), location: 0.34),
                                   .init(color: veil.opacity(0.56), location: 0.7), .init(color: store.community.bg1, location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .frame(width: size.width, height: size.height)
        .mask(LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: fade ? 0.62 : 1),
                                     .init(color: .black.opacity(fade ? 0 : 1), location: 1)], startPoint: .top, endPoint: .bottom))
    }
}

/// A titled group of rows sitting on the page, no panel: the overline, then rows split by hairlines.
private struct HomeSection<Rows: View>: View {
    let title: String
    @ViewBuilder var rows: Rows
    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            Overline(title).padding(.leading, 4)
            VStack(spacing: 0) { rows }
        }
    }
}

/// Her home in two sections, IRIS and Wave alike (the SOW: requests 3.4, Promise Ledger 3.5, family and vehicles 3.1).
struct ResidenceSections: View {
    @Environment(AppStore.self) private var store
    var openLedger: () -> Void
    var openRequests: () -> Void
    var openProfile: () -> Void
    /// IRIS only (Wave has no model): the walls-only 3D home, full screen.
    var open3D: (() -> Void)? = nil

    var body: some View {
        let open = store.tickets.filter(\.isOpen)
        let total = store.ledger.count
        let kept = store.ledger.filter(\.isDelivered).count
        let fallbackFamily = store.community.isSignature ? ["Rohan", "Ira", "Kamala"] : ["Rohan", "Ira"]
        let family = (store.profile?.family?.map { $0.name.components(separatedBy: " ").first ?? $0.name }) ?? fallbackFamily
        let cars = store.profile?.vehicles
        let carCount = cars?.count ?? (store.community.isSignature ? 2 : 1)
        let bays = (cars?.compactMap { car -> String? in
            guard let p = car.parking, let r = p.range(of: #"Bay \d+"#, options: .regularExpression) else { return nil }
            return String(p[r].dropFirst(4))
        }) ?? (store.community.isSignature ? ["14", "15"] : ["212"])
        VStack(alignment: .leading, spacing: 18) {
            HomeSection(title: "Residence") {
                // a quiet row, no box: her flat's walls in 3D
                if let open3D, store.community.isSignature, !Flat3D.paused {
                    ResidenceRow(icon: "cube", title: "Your home in 3D", detail: "Walls and rooms") { open3D() }
                }
                ResidenceRow(icon: "checkmark.seal", title: "Promise Ledger",
                             detail: kept == total ? "All \(total) promises kept" : "\(kept) of \(total) promises kept") { openLedger() }
                ResidenceRow(icon: "wrench.adjustable", title: "Requests",
                             detail: open.isEmpty ? "All taken care of" : "\(open.count) open") { openRequests() }
            }
            .modifier(Rise(delay: 0.42))
            HomeSection(title: "Household") {
                ResidenceRow(icon: "person.2", title: "Family", detail: Self.listed(family)) { openProfile() }
                ResidenceRow(icon: "car", title: "Vehicles",
                             detail: "\(carCount) \(carCount == 1 ? "car" : "cars")" + (bays.isEmpty ? "" : " · \(bays.count == 1 ? "Bay" : "Bays") \(Self.listed(bays))")) { openProfile() }
            }
            .modifier(Rise(delay: 0.5))
        }
    }

    /// "Rohan, Ira and Kamala"
    static func listed(_ items: [String]) -> String {
        guard items.count > 1 else { return items.first ?? "" }
        return items.dropLast().joined(separator: ", ") + " and " + items.last!
    }
}

/// Wave's "her residence" page, laid out as IRIS's: the photo cut at Home's line, "Tower 3, / Residence 1904." at the
/// greeting's height, one line under it, then the same sections. Back returns to Wave Home.
struct HerResidenceView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    var openLedger: () -> Void
    var openRequests: () -> Void
    var openProfile: () -> Void

    var body: some View {
        let c = store.community
        let open = store.tickets.filter(\.isOpen).count
        let parts = store.homeLabel.components(separatedBy: " · ")
        let lines = parts.count == 2 ? ["\(parts[0]),", "\(parts[1])."] : [store.homeLabel]
        let bedrooms = c.isSignature ? 4 : 3
        GeometryReader { outer in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Button { Haptics.tap(); dismiss() } label: {
                        Image(systemName: "chevron.left").font(.system(size: 19, weight: .light)).foregroundStyle(c.ink)
                            .frame(width: 44, height: 44, alignment: .leading).contentShape(Rectangle())
                    }
                    .accessibilityLabel("Back")
                    .padding(.top, 6)
                    // the title sits where Home's greeting sits (IRIS's measured line; 170 before it has been measured)
                    Color.clear.frame(height: max(22, (store.homeHeadTop["iris"] ?? 170) - 50))
                    VStack(alignment: .leading, spacing: 0) {
                        StackedDisplay(lines: lines, size: c.isSignature ? 46 : 44, lineHeight: c.isSignature ? 46 : nil, color: c.displayInk)
                        Text("Welcome home · \(bedrooms) bedrooms" + (open == 0 ? " · All is well" : "")).font(.footnote).foregroundStyle(c.ink)
                            .lineLimit(1).minimumScaleFactor(0.8)
                            .padding(.bottom, 8)
                    }
                    .padding(.leading, 2)
                    .accessibilityElement(children: .combine)
                    // the photo is cut here, as on Home; "Residence" starts on the same line
                    Color.clear.frame(height: 0)
                        .anchorPreference(key: SwapCardKey.self, value: .bounds) { $0 }
                        .padding(.top, 22)
                    ResidenceSections(openLedger: openLedger, openRequests: openRequests, openProfile: openProfile)
                }
                .padding(.horizontal, Layout.side)
                .padding(.bottom, 11)
                .contentColumn()
                .backgroundPreferenceValue(SwapCardKey.self) { anchor in
                    GeometryReader { g in
                        if let anchor {
                            HeroPhoto(name: c.isSignature ? "brochure-residence-bedroom" : "wave-towers-hero",
                                      size: CGSize(width: g.size.width, height: max(0, g[anchor].minY + 6 + outer.safeAreaInsets.top)), fade: true)
                                .offset(y: -outer.safeAreaInsets.top)
                                .accessibilityHidden(true)
                        }
                    }
                }
            }
            .scrollClipDisabled()
            .scrollIndicators(.hidden)
            .tabBarClearance()
        }
        .ignoresSafeArea(.keyboard)
        .background { BrandBackdrop(c: c).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
    }
}

/// Fades and lifts a block in after a delay when it appears (sections arriving after the container opens).
private struct Rise: ViewModifier {
    let delay: Double
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func body(content: Content) -> some View {
        content
            .opacity(on ? 1 : 0)
            .onAppear {
                withAnimation(.timingCurve(0.16, 1, 0.3, 1, duration: 0.46).delay(reduceMotion ? 0 : delay)) { on = true }
            }
    }
}

/// A row of a residence section: icon, title, one line, chevron.
private struct ResidenceRow: View {
    @Environment(AppStore.self) private var store
    let icon: String
    let title: String
    let detail: String
    let action: () -> Void

    var body: some View {
        let c = store.community
        Button { Haptics.tap(); action() } label: {
            HStack(spacing: 14) {
                LineIcon(systemName: icon, size: 21).frame(width: 24)
                // the name on the left, its detail right-aligned beside the arrow, on one centred line
                Text(title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink).lineLimit(1)
                    .fixedSize().layoutPriority(2)                 // the label never shrinks
                Text(detail).font(.caption).foregroundStyle(c.inkSoft).lineLimit(1).truncationMode(.tail)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.leading, 8)
                Chevron(size: 13)
            }
            .padding(.leading, 4).padding(.trailing, 2)
            .frame(maxWidth: .infinity, minHeight: 58)
            // a hairline under every row, the last one included
            .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel("\(title). \(detail)")
    }
}

/// Her residence manager as one slim line under the residence card, no container: the mark, "Meera Iyer · Residence
/// Manager" (Wave: its concierge desk), and a call button. Calling works as in the Concierge header: it asks for a
/// call in the chat and says she'll call shortly.
struct ManagerLine: View {
    @Environment(AppStore.self) private var store
    @State private var callRequested = false
    @State private var showManager = false

    var body: some View {
        let c = store.community
        let m = store.manager
        let role = c.isSignature ? "Residence Manager" : c.manager.role
        HStack(spacing: 12) {
            // the name opens her details, as in the Concierge header
            Button { Haptics.tap(); showManager = true } label: {
                HStack(spacing: 12) {
                    BrandAvatar(size: 32)
                    Group {
                        if callRequested {
                            Text("\(c.manager.shortAtStart) will call you shortly").foregroundStyle(c.ink)
                        } else {
                            Text(m.name).fontWeight(.medium).foregroundStyle(c.ink) + Text(" · \(role)").foregroundStyle(c.inkSoft)
                        }
                    }
                    .font(.subheadline)
                    .lineLimit(1).truncationMode(.tail)
                    .contentTransition(.opacity)
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel("\(m.name), \(role). Details")
            Button { requestCall() } label: {
                Image(systemName: "phone").font(.system(size: 15, weight: .light)).foregroundStyle(c.ink)
                    .frame(width: 36, height: 36)
                    .overlay(Circle().strokeBorder(c.line.opacity(0.24), lineWidth: 1))
                    .opacity(callRequested ? 0.45 : 1)
                    .frame(minWidth: 44, minHeight: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .disabled(callRequested)
            .accessibilityLabel(callRequested ? "Call requested" : "Call \(c.manager.short)")
        }
        .padding(.leading, 4).padding(.trailing, -2)     // the call circle's 44 pt target overhangs by 4 pt, as on the web
        .sheet(isPresented: $showManager) {
            ManagerSheet(callRequested: callRequested, onCall: requestCall).themedSheet(c)
        }
    }

    private func requestCall() {
        Haptics.tap()
        guard !callRequested else { return }
        withAnimation(.easeOut(duration: 0.25)) { callRequested = true }
        Task { await store.send("Could you give me a call when you're free?") }
    }
}

/// The tracked status line under the greeting.
enum HomeStatus {
    @MainActor static func line(_ store: AppStore) -> String {
        let open = store.tickets.filter(\.isOpen).count
        if let g = store.guest, g.status == "waiting" { return "A guest is at the gate." }
        if open > 0 { return open == 1 ? "One request in progress." : "\(open) requests in progress." }
        return "Your residence is in good order."
    }
}


/// Home's page: the olive backdrop, a hazy mist behind the greeting, and the clubhouse's right-hand wing graded to
/// dusk, faded in from the left (preview .mist and .home-bg).
private struct HomeBackdrop: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        ZStack(alignment: .topLeading) {
            BrandBackdrop(c: c)
            GeometryReader { geo in
                let w = geo.size.width
                ZStack(alignment: .topLeading) {
                    GlowEllipse(color: c.mist.opacity(LightTuning.mist), rx: w * 0.52, ry: 144,
                                center: CGPoint(x: w * 0.78, y: 162), stop: 0.72)
                    GlowEllipse(color: LightTuning.mistTopColor.opacity(LightTuning.mistTop), rx: w * 0.60, ry: 108, center: CGPoint(x: w * 0.55, y: 24), stop: 0.75)
                    FramedPhoto(name: c.heroImage, width: 518, offset: CGSize(width: -285, height: -62), grade: .home)
                        .frame(width: 197, height: 370)
                        .overlay(LinearGradient(stops: [.init(color: c.bg1.opacity(0.45), location: 0), .init(color: c.haze.opacity(0.22), location: 0.7)],
                                                startPoint: .leading, endPoint: .trailing))
                        .overlay(LinearGradient(stops: [.init(color: c.hazeHi.opacity(0.55), location: 0), .init(color: c.hazeHi.opacity(0.12), location: 0.4),
                                                        .init(color: c.hazeHi.opacity(0), location: 0.55)], startPoint: .top, endPoint: .bottom))
                        // radial-gradient(100% 50% at 100% 52%, #000 0–30%, .55 at 62%, transparent)
                        .mask {
                            GlowEllipse(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.3),
                                                .init(color: .black.opacity(0.55), location: 0.62), .init(color: .clear, location: 1)],
                                        rx: 197, ry: 185, center: CGPoint(x: 197, y: 370 * 0.52))
                                .frame(width: 197, height: 370)
                        }
                        .offset(x: w - 197, y: 100)
                }
            }
            WarmLight()
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

/// residence: the requests screen (MyResidenceView); her: Wave's "her residence" page, as IRIS's swap shows it.
enum HomeRoute: Hashable { case residence, ledger, her }

/// The single most important thing right now (mockup: the "Guest Arrival" card). Absent when nothing is happening;
/// when something comes up it slides in and glows once, like a notification arriving (web .h-guest / .pop).
struct NowRow: View {
    @Environment(AppStore.self) private var store
    var openSky: () -> Void
    var openResidence: () -> Void
    var topPadding: CGFloat = 0
    @State private var glow = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var c: Community { store.community }
    /// A guest is waiting at the gate: the row's edge radiates until they are let in or declined.
    private var waiting: Bool { store.guest?.status == "waiting" }

    /// Where the row leads; resolved to the callers' closures in body.
    enum Target { case access, residence, concierge, sky }
    struct Item { let icon, title, detail: String; let target: Target }

    /// web: height/opacity/transform over .55 s cubic-bezier(.2,.8,.2,1). Parents animate on `isShowing` so the page
    /// below closes up or extends along with the row.
    static let arrival: Animation = .spring(duration: 0.55, bounce: 0.12)
    @MainActor static func isShowing(_ store: AppStore) -> Bool { item(store) != nil }

    @MainActor static func item(_ store: AppStore) -> Item? {
        let c = store.community
        let repairs = store.tickets.filter(\.isRepair)
        // open requests are on the live card under the manager line (LiveTicketCard), not here
        if let g = store.guest, g.status == "waiting" {
            return Item(icon: "person.2", title: "Guest Arrival", detail: "\(g.name)  •  At the gate now", target: .access)
        } else if store.liveTicket == nil, let t = repairs.first(where: { $0.status == "done" }) {
            return Item(icon: "checkmark.seal", title: "Fixed", detail: "\(t.title)  •  \(t.confirmation == nil ? "Is it working now?" : "Tap to rate")", target: .residence)
        } else if store.sky.status != "open" {
            return Item(icon: "wind", title: c.skyName, detail: store.sky.note, target: .sky)
        } else if let g = store.guest {
            return Item(icon: "person.2", title: "Guest Arrival", detail: "\(g.name)  •  \(g.status == "approved" ? "Let in" : "Declined")", target: .access)
        }
        return nil          // nothing happening: no idle "No guests expected" row, the page simply closes up
    }

    var body: some View {
        let item = Self.item(store)
        VStack(spacing: 0) {
            if let item {
                row(item)
                    .padding(.top, topPadding)
                    .transition(.opacity.combined(with: .move(edge: .top)).combined(with: .scale(scale: 0.97, anchor: .top)))
            }
        }
        .animation(Self.arrival, value: item != nil)
        // only a row that arrives while Home is open glows; one already there at first draw doesn't
        .onChange(of: item != nil) { _, present in if present { flash() } }
    }

    private func flash() {
        Task {
            try? await Task.sleep(for: .seconds(0.48))                       // web keyframes: quiet to 30%, peak at 45%, out by 100% of 1.6 s
            withAnimation(.easeOut(duration: 0.24)) { glow = true }
            try? await Task.sleep(for: .seconds(0.24))
            withAnimation(.easeOut(duration: 0.88)) { glow = false }
        }
    }

    private func go(_ target: Target) {
        switch target {
        case .access: store.tab = .access
        case .residence: openResidence()
        case .concierge: store.tab = .concierge
        case .sky: openSky()
        }
    }

    private func row(_ item: Item) -> some View {
        Button { Haptics.tap(); go(item.target) } label: {
            HStack(spacing: 0) {
                LineIcon(systemName: item.icon, size: 28)
                Rectangle()
                    .fill(LinearGradient(colors: [c.line.opacity(0), c.line.opacity(0.13), c.line.opacity(0)], startPoint: .top, endPoint: .bottom))
                    .frame(width: 1, height: 46)
                    .padding(.leading, 15).padding(.trailing, 19)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(item.title).font(.subheadline.weight(.medium)).tracking(0.3).foregroundStyle(c.ink)
                    Text(item.detail).font(.caption).foregroundStyle(c.inkSoft).lineLimit(3)
                }
                .multilineTextAlignment(.leading)
                .layoutPriority(1)
                Spacer(minLength: Space.s)
                Chevron()
            }
            .padding(.leading, 20).padding(.trailing, 22).padding(.vertical, 12)
            .frame(minHeight: 74)
            .glass(radius: Radius.xl)
            .overlay { if waiting { GateRadiance(radius: Radius.xl, still: reduceMotion) } }
            // the one-off champagne edge glow (web: 1 px ring at .55 plus a 28 px halo at .22)
            .overlay {
                RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
                    .strokeBorder(c.accent.opacity(glow ? 0.55 : 0), lineWidth: 1)
                    .shadow(color: c.accent.opacity(glow ? 0.22 : 0), radius: 14)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
            }
        }
        .buttonStyle(PressStyle())
    }
}

/// The waiting guest's radiating edge (web .waiting / @keyframes radiate, 2.4 s ease-out, infinite): a champagne ring
/// that spreads 12 pt outward fading .42 → 0, over a 1 pt inner edge breathing .45 → .18 → .45. With Reduce Motion
/// it is only the still champagne edge.
struct GateRadiance: View {
    let radius: CGFloat
    var still = false
    static let champagne = Color(red: 205 / 255, green: 185 / 255, blue: 157 / 255)
    private static let period = 2.4

    var body: some View {
        if still {
            edge(0.45)
        } else {
            TimelineView(.animation) { t in
                let f = (t.date.timeIntervalSinceReferenceDate / Self.period).truncatingRemainder(dividingBy: 1)
                let (spread, ring, inner) = Self.frame(at: f)
                ZStack {
                    // box-shadow 0 0 0 <spread>: a solid band outside the row whose corners grow with it
                    RoundedRectangle(cornerRadius: radius + spread, style: .continuous)
                        .strokeBorder(Self.champagne.opacity(ring), lineWidth: max(spread, 0.01))
                        .padding(-spread)
                    edge(inner)
                }
            }
        }
    }

    private func edge(_ opacity: Double) -> some View {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
            .strokeBorder(Self.champagne.opacity(opacity), lineWidth: 1)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    /// The keyframes 0% / 70% / 100%, eased out within each stretch as CSS does.
    private static func frame(at f: Double) -> (spread: CGFloat, ring: Double, inner: Double) {
        func easeOut(_ x: Double) -> Double { 1 - pow(1 - x, 2.2) }       // close to CSS ease-out (0, 0, .58, 1)
        if f < 0.7 {
            let p = easeOut(f / 0.7)
            return (12 * p, 0.42 * (1 - p), 0.45 - 0.27 * p)
        }
        let q = easeOut((f - 0.7) / 0.3)
        return (12 * (1 - q), 0, 0.18 + 0.27 * q)
    }
}

struct SkyPill: View {
    @Environment(AppStore.self) private var store
    let sky: SkyStatus
    var color: Color { sky.status == "open" ? store.community.accent : sky.status == "caution" ? StatusTone.warn : StatusTone.bad }   // champagne, no green
    var label: String { sky.status == "open" ? "Open now" : sky.status == "caution" ? "Limited" : "Closed" }
    var body: some View {
        StatusDot(text: label, color: color)
    }
}

/// In-app version of the gate Live Activity, shown on top of every tab except Access.
struct GuestBanner: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        if let g = store.guest, g.status == "waiting" {
            let c = store.community
            VStack(alignment: .leading, spacing: Space.l) {
                HStack(spacing: Space.m) {
                    Monogram(initials: g.name.initials, size: 44)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(g.name) is at the gate").heading(relativeTo: .headline).foregroundStyle(c.ink)
                        Text(g.shortDetail).font(.caption).foregroundStyle(c.inkSoft)
                    }
                    .layoutPriority(1)
                    Spacer(minLength: 0)
                }
                // as on Guest Arrival: Let in is the champagne button (right), Decline the quiet outline one (left)
                HStack(spacing: Space.m) {
                    Button("Decline") { Haptics.tap(); Task { await store.decideGuest(false) } }.buttonStyle(.secondary)
                    Button("Let in") { Task { await store.decideGuest(true) } }.buttonStyle(.primary)
                }
                .disabled(store.decidingGuest)
                if let err = store.guestDecisionError { NotSentLine(text: err) }
            }
            .padding(Space.l)
            .background(RoundedRectangle(cornerRadius: Radius.card, style: .continuous).fill(c.bg1.opacity(0.94)))
            .glass(strong: true)
            .shadow(color: .black.opacity(0.4), radius: 24, y: 10)
            .padding(.horizontal, Space.m)
            .contentColumn()
            .transition(.move(edge: .top).combined(with: .opacity))
        }
    }
}
