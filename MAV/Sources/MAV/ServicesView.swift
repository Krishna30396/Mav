import SwiftUI

/// More ("Services"): rows on the background with hairlines, as on Home. "Services" (Invite a guest, Book a space,
/// Housekeeping, Repairs), the spa as one image-led full-bleed row, then "Your home" (Residence, Promise Ledger, Profile).
struct ServicesView: View {
    @Environment(AppStore.self) private var store
    @State private var path = NavigationPath()
    @State private var showProfile = false
    @State private var housekeeping = false      // asked for: the row says so instead of a system alert

    var c: Community { store.community }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    TopBar(root: "Services") {
                        // "Search": ask the concierge for anything not listed (a bare icon, no filled circle)
                        Button { Haptics.tap(); store.tab = .concierge } label: { NavIcon(systemName: "magnifyingglass", size: 20) }
                            .accessibilityLabel("Search services, ask the concierge")
                    }
                    .padding(.horizontal, -22)
                    // Home's display size, left edge at 22
                    StackedDisplay(lines: ["What can we", "take care of?"], size: c.isSignature ? 46 : 44,
                                   lineHeight: c.isSignature ? 46 : nil, color: c.displayInk)
                        .padding(.top, 20)
                    section("Services", services)
                        .padding(.top, 34)
                    if let img = c.spaImage {
                        Button { Haptics.tap(); path.append(EventsRoute.amenity("spa")) } label: { spaRow(img) }
                            .buttonStyle(PressStyle())
                            .accessibilityLabel("Spa and wellness. Book a session")
                            .padding(.top, 30)
                    }
                    section("Your home", home)
                        .padding(.top, 30)
                }
                .padding(.horizontal, 22)
                .padding(.bottom, Space.xl)
                .contentColumn()
            }
            .scrollIndicators(.hidden)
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

    private struct Item { let title: String; let icon: String; var detail: String? = nil; let action: () -> Void }

    private var services: [Item] {
        [
            Item(title: "Invite a guest", icon: "person.badge.plus") { store.tab = .access },
            Item(title: "Book a space", icon: "calendar") { store.tab = .events },
            Item(title: "Housekeeping", icon: "sparkles",
                 detail: housekeeping ? "Requested · \(c.manager.shortAtStart) will confirm" : nil) {
                guard !housekeeping else { return }
                housekeeping = true
                Task { await store.send("Please schedule housekeeping for my residence.") }
            },
            Item(title: "Repairs", icon: "wrench.adjustable") { path.append(MoreRoute.residence) },
        ]
    }

    private var home: [Item] {
        [
            Item(title: "Residence", icon: "square.split.2x2") { path.append(MoreRoute.residence) },
            Item(title: "Promise Ledger", icon: "checkmark.seal") { path.append(MoreRoute.ledger) },
            Item(title: "Profile", icon: "person") { showProfile = true },
        ]
    }

    private func section(_ title: String, _ items: [Item]) -> some View {
        VStack(alignment: .leading, spacing: 9) {
            Overline(title)
            VStack(spacing: 0) {
                ForEach(items.indices, id: \.self) { i in row(items[i]) }
            }
        }
    }

    /// icon · name (one line, sentence case) · detail when there is one · chevron, a hairline under each row.
    private func row(_ item: Item) -> some View {
        Button { Haptics.tap(); item.action() } label: {
            HStack(spacing: 14) {
                LineIcon(systemName: item.icon, size: 21).frame(width: 24)
                Text(item.title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink).lineLimit(1).layoutPriority(1)
                Spacer(minLength: 8)
                if let d = item.detail { Text(d).font(.caption).foregroundStyle(c.inkSoft).lineLimit(1) }
                Chevron(size: 13)
            }
            .frame(maxWidth: .infinity, minHeight: 58)
            .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(item.detail.map { "\(item.title). \($0)" } ?? item.title)
    }

    /// The spa as one image-led row, edge to edge, no box: the photo fades into the page behind the words.
    private func spaRow(_ img: String) -> some View {
        HStack(spacing: 0) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Spa & wellness").heading(relativeTo: .headline).foregroundStyle(c.ink)
                Text("Book a session").font(.caption).foregroundStyle(c.ink2)
            }
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            Chevron()
        }
        .padding(.horizontal, 22)
        .frame(maxWidth: .infinity, minHeight: 120)
        .background {
            Photo(name: img, grade: .banner)
                .overlay(LinearGradient(stops: [.init(color: c.bg1.opacity(0.85), location: 0), .init(color: c.bg1.opacity(0.25), location: 0.7),
                                                .init(color: c.bg1.opacity(0.1), location: 1)], startPoint: .leading, endPoint: .trailing))
                .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.18),
                                             .init(color: .black, location: 0.82), .init(color: .clear, location: 1)],
                                     startPoint: .top, endPoint: .bottom))
        }
        .padding(.horizontal, -22)                    // full bleed
    }
}

enum MoreRoute: Hashable { case residence, ledger }
