import SwiftUI

/// More (mockup: "Services"): a 2×2 grid of tall service tiles, a spa banner, and the resident's own places.
/// Sizes and spacing follow preview/app.html (#more).
struct ServicesView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var path = NavigationPath()
    @State private var showProfile = false
    @State private var housekeeping = false      // inline confirmation instead of a system alert

    var c: Community { store.community }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollViewReader { _ in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        TopBar(root: "Services") {
                            // "Search": ask the concierge for anything not on the grid
                            CircleIconButton(systemName: "magnifyingglass", label: "Search services, ask the concierge", size: 34, lit: true) {
                                store.tab = .concierge
                            }
                        }
                        .padding(.horizontal, -Layout.side)
                        StackedDisplay(lines: ["Curated services", "for your lifestyle."], size: TypeScale.title, style: .title, color: c.ink)
                            .padding(.leading, 9)
                            .padding(.top, 20)
                        if housekeeping {
                            GlassRow(leading: { LineIcon(systemName: "checkmark.seal", size: 26) }, title: "Housekeeping requested",
                                     subtitle: "\(c.manager.shortAtStart) will confirm a time in Concierge", chevron: false)
                                .padding(.top, 24)
                                .transition(.opacity.combined(with: .move(edge: .top)))
                        }
                        // four tiles, two equal columns (web .s-grid.two: 112 pt tiles)
                        grid(tiles: services, tall: true, columns: 2, tileHeight: 112)
                            .padding(.top, 34)
                        if let img = c.spaImage {
                            Button { path.append(EventsRoute.amenity("spa")) } label: { banner(img) }
                                .buttonStyle(PressStyle())
                                .padding(.top, 32)
                        }
                        VStack(alignment: .leading, spacing: 12) {
                            Overline("Your home").padding(.leading, 4)
                            grid(tiles: home, tall: false)
                        }
                        .padding(.top, 30)
                        .id("yourHome")
                    }
                    .padding(.horizontal, Layout.side)
                    .padding(.bottom, Space.xl)
                    .contentColumn()
                }
                .scrollIndicators(.hidden)
            }
            .tabBarClearance()
            .background { ScreenBackground() }
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: MoreRoute.self) { r in
                switch r {
                case .residence: MyResidenceView()
                case .ledger: PromiseLedgerView()
                }
            }
            .eventsDestinations(c)
        }
        .sheet(isPresented: $showProfile) { ProfileView().themedSheet(c) }
        .animation(c.motionSpring, value: housekeeping)
    }

    private typealias TileSpec = (title: String, icon: String, action: () -> Void)

    private var services: [TileSpec] {
        [
            ("Invite\nGuests", "person.2", { store.tab = .access }),
            ("Book\nAmenities", "calendar", { store.tab = .events }),
            ("Housekeeping", "sparkles", {
                guard !housekeeping else { return }
                housekeeping = true
                Task { await store.send("Please schedule housekeeping for my residence.") }
            }),
            ("Maintenance", "wrench.adjustable", { path.append(MoreRoute.residence) }),
        ]
    }

    private var home: [TileSpec] {
        [
            ("My Residence", "cube", { path.append(MoreRoute.residence) }),
            ("Promise Ledger", "checkmark.seal", { path.append(MoreRoute.ledger) }),
            ("Profile", "person", { showProfile = true }),
        ]
    }

    /// `columns` across normally (at most 2 at large text), 1 at accessibility sizes; every tile in a row shares its height.
    private func grid(tiles: [TileSpec], tall: Bool, columns: Int = 3, tileHeight: CGFloat? = nil) -> some View {
        let n = typeSize.isAccessibilitySize ? 1 : (typeSize >= .xLarge ? min(columns, 2) : columns)
        let rows = stride(from: 0, to: tiles.count, by: n).map { Array(tiles[$0..<min($0 + n, tiles.count)]) }
        return Grid(horizontalSpacing: 12, verticalSpacing: 15) {
            ForEach(rows.indices, id: \.self) { r in
                GridRow {
                    ForEach(rows[r].indices, id: \.self) { i in
                        let t = rows[r][i]
                        tile(t.title, t.icon, tall: tall, height: tileHeight, action: t.action)
                    }
                }
            }
        }
    }

    private func tile(_ title: String, _ icon: String, tall: Bool, height: CGFloat? = nil, action: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); action() } label: {
            VStack(alignment: .leading, spacing: tall ? 13 : 9) {
                LineIcon(systemName: icon, size: tall ? 36 : 25, thin: tall)
                    .frame(width: tall ? 40 : 28, height: tall ? 40 : 28, alignment: .leading)
                Text(title)
                    .font(.caption.weight(.medium)).tracking(0.12).lineSpacing(3)
                    .foregroundStyle(c.ink2)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.leading, 2)
                Spacer(minLength: 0)
            }
            .padding(.top, tall ? 15 : 13).padding(.leading, 14).padding(.trailing, 6).padding(.bottom, 10)
            .frame(maxWidth: .infinity, minHeight: height ?? (tall ? 125 : 84), maxHeight: .infinity, alignment: .topLeading)
            .glass(radius: Radius.tile)
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(title.replacingOccurrences(of: "\n", with: " "))
    }

    private func banner(_ img: String) -> some View {
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Spa & Wellness").font(.body).foregroundStyle(c.ink)
                Text("Book your session").font(.caption).foregroundStyle(c.mute.mix(with: c.inkSoft, by: 0.5))
            }
            .padding(.vertical, Space.m)
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            Chevron().padding(.trailing, 21)
        }
        .padding(.leading, 188)
        .frame(minHeight: 107)
        .background(alignment: .leading) {        // the photo takes the banner's full height, whatever the text size
            Photo(name: img, grade: .banner)
                .frame(width: 196)
                .mask(LinearGradient(stops: [.init(color: .black, location: 0.62), .init(color: .clear, location: 1)],
                                     startPoint: .leading, endPoint: .trailing))
        }
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .glass(radius: Radius.md)
    }
}

enum MoreRoute: Hashable { case residence, ledger }
