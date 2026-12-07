import SwiftUI

/// Wave's Home: a different composition from IRIS, not a recolour. A full-bleed blue-hour render of the towers and
/// their 19th-floor Sky Bridge, a centred uppercase Didone greeting under the gold wordmark (Wave's own type, see
/// TypePairing.wave), an at-a-glance row (Rooftop live, the 24×7 concierge desk, the residence), the Premium tier's
/// spaces as a carousel, and notices. Only Wave imagery (Resources/wave-*).
struct WaveHome: View {
    @Environment(AppStore.self) private var store
    var openProfile: () -> Void
    var openSky: () -> Void
    var openResidence: () -> Void
    var openRequests: () -> Void = {}

    var c: Community { store.community }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                header
                hero
                NowRow(openSky: openSky, openResidence: openResidence, topPadding: 30)
                    .padding(.horizontal, Layout.side)
                glance
                    .fixedSize(horizontal: false, vertical: true)      // the hairlines run the columns' height
                    .padding(.horizontal, -12)                         // the first column's words start at the margin
                    .padding(.top, 18)
                    .padding(.horizontal, Layout.side)
                // her residence as a card (as on IRIS Home), then her concierge desk as one line
                residenceCard
                    .padding(.top, 22)
                    .padding(.horizontal, Layout.side)
                ManagerLine()
                    .padding(.top, 12)
                    .padding(.horizontal, Layout.side)
                // the open request, live (no box), as on IRIS Home
                if store.liveTicket != nil {
                    LiveTicketCard(open: openRequests)
                        .padding(.top, 12)
                        .padding(.horizontal, Layout.side)
                }
                // no "Today's plans" / "Coming up" on Home any more (web twin); notices stay
                premium
                    .padding(.top, Layout.section + 4)
                NoticesSection()
                    .padding(.top, Layout.section + 4)
                    .padding(.horizontal, Layout.side)
            }
            .padding(.bottom, 11)
            .contentColumn()
            .coordinateSpace(.named("wavePage"))
            .animation(NowRow.arrival, value: NowRow.isShowing(store))     // the page closes up / extends with the row
        }
        .scrollIndicators(.hidden)
        .tabBarClearance()
        .background { WaveBackdrop() }
    }

    // MARK: header: gold wordmark, messages, profile

    private var header: some View {
        HStack(alignment: .top) {
            Group {
                if let logo = c.logoImage {
                    Assets.image(logo).resizable().scaledToFit().frame(height: 38)
                } else {
                    Text(c.name).display(TypeScale.title)
                }
            }
            .padding(.top, 6)
            .accessibilityLabel(c.fullName)
            Spacer()
            HStack(alignment: .top, spacing: 17) {
                Button { Haptics.tap(); store.tab = .concierge } label: {
                    Image(systemName: "bell")
                        .symbolVariant(Theme.iconVariant)
                        .font(.system(size: 23, weight: .ultraLight))
                        .foregroundStyle(c.ink)
                        .frame(minWidth: 44, minHeight: 44)
                        .overlay(alignment: .topTrailing) {
                            if store.managerTyping { Circle().fill(c.accent).frame(width: 5, height: 5).offset(x: -10, y: 10) }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel("Messages from \(c.manager.short)")
                Button { openProfile() } label: {
                    ResidentAvatar(size: 36)
                        .padding(.top, 4)
                        .frame(minWidth: 44, minHeight: 44, alignment: .top)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("Profile and homes")
            }
        }
        .padding(.horizontal, Layout.side + 2)
        .padding(.top, 3)
    }

    // MARK: hero: centred, over the foot of the render

    private var hero: some View {
        VStack(spacing: 14) {
            // ~28 pt uppercase Bodoni with ~1 pt tracking (TypePairing.wave), on a soft dark scrim so the hairlines
            // hold over the bright render
            StackedDisplay(lines: greetingLines, size: 44, color: c.displayInk, alignment: .center)
                // where the greeting sits, so the Events heading starts on the same line
                .onGeometryChange(for: CGFloat.self) { $0.frame(in: .named("wavePage")).minY } action: { y in
                    store.homeHeadTop[c.id] = y
                }
                .background {
                    Ellipse().fill(c.bg0.opacity(0.55))
                        .padding(.horizontal, -44).padding(.vertical, -26)
                        .blur(radius: 26)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            Text(HomeStatus.line(store)).overlineStyle(c, size: 10)
                .foregroundStyle(c.accentHi)
                .padding(.top, 2)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 190)
        .padding(.horizontal, Layout.side)
    }

    private var greetingLines: [String] {
        ["\(Greeting.now),", "\(store.firstName)."]
    }

    // MARK: at a glance

    private var glance: some View {
        let sky = store.sky
        let openRepairs = store.tickets.filter { $0.isRepair && $0.isOpen }.count
        // three columns on the background, split by 1 pt hairlines (no tiles, no icons)
        return HStack(spacing: 0) {
            Button { Haptics.tap(); openSky() } label: {
                tile(icon: sky.status == "open" ? "sun.horizon" : "wind", title: c.skyName,
                     value: "\(sky.tempC)° · \(sky.windKmh) km/h",
                     note: sky.status == "open" ? "Open until \(sky.openUntil ?? "10 PM")" : (sky.status == "caution" ? "Limited" : "Closed"))
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel("\(c.skyName), \(sky.liveLine)")
            hairline
            Button { Haptics.tap(); store.tab = .concierge } label: {
                tile(icon: "bell", title: "Concierge", value: c.manager.role, note: "Book, ask or report")
            }
            .buttonStyle(PressStyle())
            hairline
            Button { Haptics.tap(); openResidence() } label: {
                tile(icon: "square.split.2x2", title: "Residence",
                     value: openRepairs == 0 ? "All normal" : (openRepairs == 1 ? "1 request" : "\(openRepairs) requests"),
                     note: (store.profile?.home?.type ?? "Floor plan").replacingOccurrences(of: " sq ft", with: " ft²"))
            }
            .buttonStyle(PressStyle())
        }
    }

    private var hairline: some View { Rectangle().fill(c.line.opacity(0.09)).frame(width: 1).padding(.vertical, 4) }

    private func tile(icon: String, title: String, value: String, note: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.caption2.weight(.semibold)).tracking(1.1).textCase(.uppercase).foregroundStyle(c.overline)
                .lineLimit(1).minimumScaleFactor(0.8)
            VStack(alignment: .leading, spacing: 2) {
                Text(value).font(.footnote.weight(.medium)).foregroundStyle(c.ink).lineLimit(2).minimumScaleFactor(0.85)
                Text(note).font(.caption2).foregroundStyle(c.inkSoft).lineLimit(1).minimumScaleFactor(0.75)
            }
            Spacer(minLength: 0)
        }
        .multilineTextAlignment(.leading)
        .padding(.horizontal, 12).padding(.vertical, 6)
        .frame(maxWidth: .infinity, minHeight: 84, alignment: .topLeading)
        .contentShape(Rectangle())
    }

    // MARK: her residence

    /// Thumbnail, "Tower 3 · Residence 1904", "Your residence · All is well", and the gold arrow. Opens her residence page.
    private var residenceCard: some View {
        let open = store.tickets.filter(\.isOpen).count
        let status = open == 0 ? "All is well" : "\(open) in progress"
        return Button { Haptics.tap(); openResidence() } label: {
            HStack(spacing: 13) {
                Assets.image("wave-towers-hero").resizable().scaledToFill()
                    .frame(width: 58, height: 58)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 3) {
                    Text(store.homeLabel).heading(relativeTo: .headline).foregroundStyle(c.ink).lineLimit(1)
                    Text("Your residence · \(status)").font(.caption).foregroundStyle(c.inkSoft).lineLimit(1)
                }
                .layoutPriority(1)
                Spacer(minLength: 0)
                Image(systemName: "arrow.right")
                    .font(.system(size: 14, weight: .medium)).foregroundStyle(c.onAccent)
                    .frame(width: 40, height: 40).background(Circle().fill(c.accent))
            }
            .padding(.leading, 10).padding(.trailing, 12).padding(.vertical, 10)
            .glass(radius: Radius.md)
            .contentShape(RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel("Your residence, \(store.homeLabel). \(status)")
    }

    // MARK: the Premium tier's spaces

    private struct Feature: Identifiable { let id: String; let title: String; let line: String; let image: String }

    private var features: [Feature] {
        let cat = Catalogue.collections(for: c).flatMap(\.items)
        return ["sky", "w-bridge", "w-golf", "w-lounge", "w-podium"].compactMap { id in
            cat.first { $0.id == id }.map { Feature(id: $0.id, title: $0.id == "sky" ? "Rooftop pool & café" : $0.name, line: $0.line, image: $0.image) }
        }
    }

    private var premium: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Overline("At \(c.name)")          // the tier is not printed on Wave home
                .padding(.leading, Layout.side + 4).padding(.trailing, Layout.side)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Space.m) {
                    ForEach(features) { f in
                        NavigationLink(value: EventsRoute.amenity(f.id)) { featureCard(f) }
                            .buttonStyle(PressStyle())
                            .accessibilityLabel("\(f.title), \(f.line)")
                    }
                }
                .padding(.horizontal, Layout.side)
            }
            .scrollClipDisabled()
        }
    }

    private func featureCard(_ f: Feature) -> some View {
        Photo(name: f.image, grade: .wave)
            .frame(width: 200, height: 250)
            .overlay(LinearGradient(stops: [.init(color: c.bg0.opacity(0), location: 0.35), .init(color: c.bg0.opacity(0.85), location: 1)],
                                    startPoint: .top, endPoint: .bottom))
            .overlay(alignment: .bottomLeading) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(f.title).heading(19, relativeTo: .headline).foregroundStyle(c.ink).multilineTextAlignment(.leading)
                    Text(f.line).font(.caption).foregroundStyle(c.ink2).lineLimit(2).multilineTextAlignment(.leading)
                }
                .padding(16)
            }
            .clipShape(RoundedRectangle(cornerRadius: Radius.tile, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Radius.tile, style: .continuous).strokeBorder(c.ink.opacity(0.08), lineWidth: 1))
    }
}

/// Wave's page: the navy backdrop with the towers and Sky Bridge at blue hour across the top, faded into the page.
private struct WaveBackdrop: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        ZStack(alignment: .top) {
            BrandBackdrop(c: c)
            Photo(name: "wave-towers-skybridge", grade: .waveDusk)
                .frame(height: 520)
                .overlay(LinearGradient(stops: [.init(color: c.bg0.opacity(0.55), location: 0), .init(color: c.bg0.opacity(0.05), location: 0.28),
                                                .init(color: c.bg0.opacity(0.25), location: 0.55), .init(color: c.bg1.opacity(0.96), location: 1)],
                                        startPoint: .top, endPoint: .bottom))
                .mask(LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.7), .init(color: .clear, location: 1)],
                                     startPoint: .top, endPoint: .bottom))
            WarmLight()
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}
