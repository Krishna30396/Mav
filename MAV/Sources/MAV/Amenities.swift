import SwiftUI

// MARK: - Catalogue (sample data from the brochure until the facility system is connected)

/// How a resident gets a space. This is what separates everyday use from private, concierge-arranged use.
enum Access: String {
    case open      // walk in: no booking
    case shared    // book a slot alongside other residents
    case privately // reserved for you and your guests; the concierge arranges it

    /// One name per access type, used everywhere.
    var label: String {
        switch self {
        case .open: "Open access"
        case .shared: "Shared · by booking"
        case .privately: "Arranged privately"
        }
    }
    var detail: String {
        switch self {
        case .open: "Walk in, no booking needed"
        case .shared: "Book a time alongside other residents"
        case .privately: "Yours alone; the concierge arranges catering, décor and staff"
        }
    }
    var icon: String {
        switch self { case .open: "door.left.hand.open"; case .shared: "person.2"; case .privately: "key" }
    }
    static let ordered: [Access] = [.privately, .shared, .open]
}

struct Amenity: Identifiable, Hashable {
    let id: String
    let name: String
    let image: String
    let line: String          // one line on the card
    let about: String         // a short paragraph on the detail screen
    let hours: String
    let capacity: Int
    let access: Access
    var slots: [String] = ["7:00 AM", "10:00 AM", "4:00 PM", "7:00 PM"]
    var isSky = false

    /// Free places for a day (sample data).
    func free(day: Int) -> Int { max(0, (capacity * 3 + id.count * 5 + day * 7) % (capacity + 1)) }

    /// How busy a shared space feels, in words rather than counts: "Quiet now · two residents booked".
    static func availability(booked: Int, capacity: Int) -> String {
        if booked >= capacity { return "Fully booked" }
        let mood = booked * 2 < capacity ? "Quiet now" : "Popular today"
        switch booked {
        case 0: return "\(mood) · no one booked yet"
        case 1: return "\(mood) · one resident booked"
        case 2...9:
            let words = ["two", "three", "four", "five", "six", "seven", "eight", "nine"][booked - 2]
            return "\(mood) · \(words) residents booked"
        default: return mood
        }
    }

    static func sky(_ c: Community) -> Amenity {
        .init(id: "sky", name: c.skyName, image: c.skyImage, line: c.skyLine,
              about: c.id == "wave" ? "The rooftop deck, pool and café, with the city around you." :
                "A landscaped level linking the towers: water garden, forest walk and social pods, beneath open sky.",
              hours: "6:00 AM – 11:00 PM", capacity: 60, access: .shared,
              slots: ["Sunrise · 6:00 AM", "Morning · 8:00 AM", "Sunset · 5:45 PM", "Evening · 7:30 PM"], isSky: true)
    }
}

/// A brochure pillar: how the amenities are grouped for the resident.
struct AmenityCollection: Identifiable, Hashable {
    let id: String
    let name: String
    let line: String
    let image: String
    let items: [Amenity]
    /// The photo behind the collection's screen: the Sky Island opens on the towers by the lake, as in the mockup.
    var hero: String { id == "sky" ? "brochure-towers-lake" : image }
}

/// A curated evening, class or gathering this week.
struct CommunityEvent: Identifiable, Hashable {
    let id: String
    let title: String
    let when: String
    let place: String
    let image: String
}

enum Catalogue {
    static func collections(for c: Community) -> [AmenityCollection] {
        if c.id == "wave" {
            return [
                .init(id: "w-roof", name: "Rooftop", line: "Pool, deck and café.", image: "wave-rooftop", items: [Amenity.sky(c)]),
                .init(id: "w-club", name: "Clubhouse", line: "Play, meet and host.", image: "wave-clubhouse-lobby", items: [
                    .init(id: "w-golf", name: "Golf Simulator", image: "wave-golf-simulator", line: "Full-swing bays", about: "Two full-swing bays with course play and coaching modes.", hours: "7:00 AM – 10:00 PM", capacity: 4, access: .shared),
                    .init(id: "w-lounge", name: "Clubhouse Lounge", image: "wave-clubhouse-lobby", line: "Meet, work or host", about: "A lounge for meeting friends, working or hosting a small gathering.", hours: "8:00 AM – 11:00 PM", capacity: 20, access: .privately),
                ]),
                .init(id: "w-out", name: "Outdoors", line: "Gardens and the Sky Bridge.", image: "wave-podium-landscape", items: [
                    .init(id: "w-podium", name: "Podium Gardens", image: "wave-podium-landscape", line: "Lawns and walking loops", about: "Lawns and walking loops on the podium.", hours: "5:30 AM – 10:00 PM", capacity: 40, access: .open),
                    .init(id: "w-bridge", name: "Sky Bridge", image: "wave-towers-skybridge", line: "19th-floor link", about: "The glass bridge between the towers on the 19th floor.", hours: "6:00 AM – 10:00 PM", capacity: 30, access: .open),
                ]),
            ]
        }
        let sky = Amenity.sky(c)
        return [
            .init(id: "sky", name: "Sky Island", line: "A garden above the city.", image: "iris-sky-island-floating", items: [
                sky,
                .init(id: "forest", name: "Forest Meander", image: "iris-sky-island-forest-meander", line: "A shaded walk among trees", about: "A winding path through planted forest on the Sky Island.", hours: "5:30 AM – 11:00 PM", capacity: 40, access: .open),
                .init(id: "pods", name: "Social Pods", image: "iris-sky-island-social-pod", line: "Private pods for small gatherings", about: "Sheltered pods for a quiet dinner or drinks with guests, served by the concierge team.", hours: "5:00 PM – 11:00 PM", capacity: 8, access: .privately, slots: ["5:30 PM", "7:30 PM", "9:00 PM"]),
                .init(id: "lawn", name: "Party Lawn", image: "iris-sky-island-party-lawn", line: "Celebrations beneath the sky", about: "An open lawn for celebrations. The concierge arranges décor, catering and staff.", hours: "By arrangement", capacity: 80, access: .privately, slots: ["Evening · 6:00 PM", "Night · 8:00 PM"]),
            ]),
            .init(id: "wellness", name: "Wellness", line: "Spa, yoga and fitness.", image: "brochure-spa", items: [
                .init(id: "spa", name: "Spa & Salon", image: "brochure-spa", line: "Treatments and grooming", about: "Massage, facials and grooming by appointment, with a private room for each guest.", hours: "9:00 AM – 9:00 PM", capacity: 6, access: .privately, slots: ["10:00 AM", "1:00 PM", "4:00 PM", "7:00 PM"]),
                .init(id: "yoga", name: "Yoga Studio", image: "brochure-yoga", line: "Classes and open practice", about: "Daily classes, or the studio to yourself for a private session.", hours: "6:00 AM – 9:00 PM", capacity: 14, access: .shared),
                .init(id: "gym", name: "Gym", image: "brochure-gym", line: "Strength and cardio", about: "Strength and cardio floors with trainers on request.", hours: "5:00 AM – 11:00 PM", capacity: 20, access: .open),
            ]),
            .init(id: "leisure", name: "Leisure", line: "Pool, screenings and games.", image: "brochure-clubhouse-pool-night", items: [
                .init(id: "pool", name: "Infinity Pool", image: "brochure-clubhouse-pool-dusk", line: "Clubhouse rooftop", about: "The rooftop infinity pool with loungers and poolside service.", hours: "6:00 AM – 10:00 PM", capacity: 12, access: .shared,
                      slots: ["6:00 AM", "7:00 AM", "8:00 AM", "9:00 AM", "10:00 AM", "11:00 AM", "3:00 PM", "4:00 PM", "5:00 PM", "6:00 PM", "7:00 PM", "8:00 PM"]),
                .init(id: "theatre", name: "Mini Theatre", image: "brochure-theatre", line: "Private screenings", about: "A private screening room for your family and guests. Tell the concierge the film; they handle the rest.", hours: "11:00 AM – 11:00 PM", capacity: 18, access: .privately, slots: ["4:00 PM", "7:00 PM", "9:30 PM"]),
                .init(id: "snooker", name: "Snooker Room", image: "brochure-snooker", line: "Tables and a lounge", about: "Full-size tables in a quiet lounge.", hours: "10:00 AM – 11:00 PM", capacity: 4, access: .shared),
                .init(id: "tt", name: "Table Tennis", image: "iris-game-room-table-tennis", line: "Two tables", about: "Two competition tables.", hours: "7:00 AM – 10:00 PM", capacity: 4, access: .shared),
                .init(id: "reading", name: "Reading Lounge", image: "brochure-lounge", line: "A quiet room with a library", about: "A library and reading room. No booking needed.", hours: "7:00 AM – 11:00 PM", capacity: 10, access: .open),
            ]),
            .init(id: "work", name: "Work", line: "Desks and meeting rooms.", image: "iris-conference-room", items: [
                .init(id: "cowork", name: "Co-working", image: "brochure-cowork", line: "Desks by the day", about: "Bright desks with high-speed internet and coffee.", hours: "7:00 AM – 10:00 PM", capacity: 24, access: .shared, slots: ["Morning", "Afternoon", "Full day"]),
                .init(id: "conf", name: "Conference Room", image: "iris-conference-room", line: "Meetings for up to 12", about: "A private meeting room with a screen and video calling. Refreshments on request.", hours: "8:00 AM – 9:00 PM", capacity: 12, access: .privately),
            ]),
            .init(id: "host", name: "Celebrations", line: "Spaces to host.", image: "iris-amphitheatre-lawn", items: [
                .init(id: "banquet", name: "Banquet Hall", image: "brochure-banquet", line: "Dinners and receptions", about: "For dinners, receptions and family occasions. The concierge arranges catering, décor and staff.", hours: "By arrangement", capacity: 150, access: .privately, slots: ["Lunch", "Evening", "Full day"]),
                .init(id: "amphi", name: "Amphitheatre Lawn", image: "iris-amphitheatre-lawn", line: "Performances under the sky", about: "Tiered lawn seating for performances and gatherings.", hours: "By arrangement", capacity: 120, access: .privately, slots: ["Evening", "Night"]),
            ]),
            .init(id: "stilt", name: "Stilt Level", line: "Sport and water courts.", image: "iris-stilt-water-court", items: [
                .init(id: "tennis", name: "Tennis Court", image: "iris-tennis-court", line: "Floodlit hard court", about: "A floodlit hard court; coaching on request.", hours: "6:00 AM – 10:00 PM", capacity: 4, access: .shared),
                .init(id: "court", name: "Water Court", image: "iris-stilt-water-court", line: "A calm walk by water", about: "Water features and seating on the car-free stilt level.", hours: "Open all day", capacity: 60, access: .open),
            ]),
        ]
    }

    static func events(for c: Community) -> [CommunityEvent] {
        if c.id == "wave" {
            return [.init(id: "we1", title: "Rooftop sundowner", when: "Fri · 6:30 PM", place: "Rooftop", image: "wave-rooftop")]
        }
        return [
            .init(id: "e1", title: "Sunset sound bath", when: "Fri · 6:30 PM", place: "Sky Island", image: "iris-sky-island-social-pod"),
            .init(id: "e2", title: "Screening night", when: "Sat · 8:00 PM", place: "Mini theatre", image: "brochure-theatre"),
            .init(id: "e3", title: "Morning tennis clinic", when: "Sun · 7:00 AM", place: "Stilt level", image: "iris-tennis-court"),
            .init(id: "e4", title: "Evening on the lawn", when: "Sun · 7:30 PM", place: "Amphitheatre lawn", image: "iris-amphitheatre-lawn"),
        ]
    }

    static func amenity(_ id: String, _ c: Community) -> Amenity? {
        collections(for: c).flatMap(\.items).first { $0.id == id }
    }
}

enum EventsRoute: Hashable { case collection(String), amenity(String), access(String) }

extension View {
    /// Collections and spaces can be opened from any tab's stack (Home's Sky Island card, Services' spa banner).
    func eventsDestinations(_ c: Community) -> some View {
        navigationDestination(for: EventsRoute.self) { r in
            switch r {
            case .collection(let id):
                if let col = Catalogue.collections(for: c).first(where: { $0.id == id }) { CollectionView(collection: col) }
            case .amenity(let id):
                if let a = Catalogue.amenity(id, c) { AmenityDetailView(amenity: a) }
            case .access(let raw):
                if let kind = Access(rawValue: raw) { AccessListView(kind: kind) }
            }
        }
    }
}

// MARK: - Events tab

/// Events: what's booked, what's on this week, and every space grouped into the brochure's collections.
struct AmenitiesView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var path: [EventsRoute] = []
    @State private var showBookings = false

    var c: Community { store.community }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: Layout.section) {
                    TopBar(root: "Events") {
                        Button { showBookings = true } label: { NavIcon(systemName: "calendar", size: 23) }
                            .accessibilityLabel("Your bookings")
                    }
                    .padding(.horizontal, -Layout.side)
                    hero
                    plans
                    howYoudLikeIt
                    thisWeek
                    collections
                }
                .padding(.horizontal, Layout.side)
                .padding(.bottom, Space.xl)
                .contentColumn()
            }
            .scrollIndicators(.hidden)
            .tabBarClearance()
            .background { ScreenBackground(image: c.eventsImage, imageHeight: 470) }
            .toolbar(.hidden, for: .navigationBar)
            .eventsDestinations(c)
        }
        .sheet(isPresented: $showBookings) { BookingsSheet().themedSheet(c).presentationDetents([.medium, .large]) }
    }

    private var hero: some View {
        VStack(alignment: .leading, spacing: 12) {
            StackedDisplay(lines: ["Evenings", "& spaces"], size: TypeScale.title, color: c.ink)
            HStack(spacing: 10) {
                SkyPill(sky: store.sky)
                Text("\(c.skyName) · \(store.sky.windKmh) km/h · \(store.sky.tempC)°").font(.caption).foregroundStyle(c.inkSoft)
            }
            NavigationLink(value: EventsRoute.collection(Catalogue.collections(for: c).first?.id ?? "sky")) {
                HStack(spacing: 9) { Text("Explore \(c.skyName)"); Chevron(size: 11) }
            }
            .buttonStyle(ChipButtonStyle())
            .padding(.top, 4)
        }
        .padding(.top, 60 - Layout.section)
        .padding(.leading, 11)
    }

    @ViewBuilder private var plans: some View {
        let items = store.requested.map { ($0, false) } + store.bookings.filter { !$0.isCancelled }.map { ($0, $0.isConfirmed) }
        VStack(alignment: .leading, spacing: Space.m) {
            Overline("Your plans") { if !items.isEmpty { LinkAction(title: "All") { showBookings = true } } }
            if items.isEmpty {
                GlassRow(leading: { LineIcon(systemName: "calendar", size: 26) }, title: "Nothing booked yet",
                         subtitle: "Reserve a space or join an evening below", chevron: false)
            } else {
                ForEach(items.prefix(3), id: \.0.id) { b, confirmed in PlanRow(booking: b, confirmed: confirmed) }
            }
        }
    }

    /// The three ways to get a space, up front: what's arranged for you, what you book, what's simply open.
    private var howYoudLikeIt: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Overline("How you'd like it")
            VStack(spacing: 0) {
                ForEach(Access.ordered, id: \.self) { kind in
                    NavigationLink(value: EventsRoute.access(kind.rawValue)) {
                        HStack(spacing: 15) {
                            LineIcon(systemName: kind.icon, size: 24)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(kind.label).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                                Text(kind.detail).font(.caption).foregroundStyle(c.inkSoft).multilineTextAlignment(.leading)
                            }
                            .layoutPriority(1)
                            Spacer(minLength: Space.s)
                            Chevron()
                        }
                        .padding(.leading, 16).padding(.trailing, 18).padding(.vertical, 12)
                        .frame(minHeight: 62)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    if kind != Access.ordered.last { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1) }
                }
            }
            .glass(radius: Radius.tile)
        }
    }

    private var thisWeek: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Overline("This week at \(c.name)")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Space.m) {
                    ForEach(Catalogue.events(for: c)) { e in eventCard(e) }
                }
            }
            .scrollClipDisabled()
        }
    }

    private func eventCard(_ e: CommunityEvent) -> some View {
        let on = store.requested.contains { $0.title == e.title && $0.when == e.when }
        return VStack(alignment: .leading, spacing: 9) {
            Photo(name: e.image)
                .frame(height: 120)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(alignment: .topLeading) {
                    Text(e.when).font(.caption).foregroundStyle(c.ink)
                        .padding(.horizontal, 10).padding(.vertical, 4)
                        .background { GlassBadgeFill() }
                        .padding(Space.s)
                }
            VStack(alignment: .leading, spacing: 2) {
                Text(e.title).heading(relativeTo: .headline).foregroundStyle(c.ink).lineLimit(2)
                Text(e.place).font(.caption).foregroundStyle(c.inkSoft)
            }
            .padding(.horizontal, Space.s)
            Button(on ? "Requested" : "Join") {
                Haptics.tap()
                Task {
                    if on { await store.withdraw(e.title, when: e.when, message: "Please remove me from \(e.title), \(e.when).") }
                    else { await store.request(e.title, when: e.when, place: e.place, icon: "sparkles", message: "Please add me to \(e.title), \(e.when).") }
                }
            }
            .buttonStyle(ChipButtonStyle(selected: on))
            .padding(.horizontal, Space.xs).padding(.bottom, 5)
        }
        .padding(6)
        .frame(width: 220, alignment: .leading)
        .glass(radius: Radius.tile)
    }

    private var collections: some View {
        let cols = typeSize.isAccessibilitySize ? [GridItem(.flexible())] : [GridItem(.flexible(), spacing: Space.m), GridItem(.flexible(), spacing: Space.m)]
        return VStack(alignment: .leading, spacing: Space.m) {
            Overline("Collections")
            LazyVGrid(columns: cols, spacing: Space.m) {
                ForEach(Catalogue.collections(for: c)) { col in
                    NavigationLink(value: EventsRoute.collection(col.id)) {
                        VStack(alignment: .leading, spacing: Space.s) {
                            Photo(name: col.image).aspectRatio(4 / 3, contentMode: .fit)
                                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(col.name).heading(relativeTo: .headline).foregroundStyle(c.ink)
                                Text(mix(col)).font(.caption).foregroundStyle(c.inkSoft).lineLimit(1).multilineTextAlignment(.leading)
                            }
                            .padding(.horizontal, Space.s).padding(.bottom, Space.s)
                        }
                        .padding(6)
                        .frame(maxHeight: .infinity, alignment: .top)
                        .glass(radius: Radius.tile)
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
    }

    /// "4 spaces · 3 bookable"
    private func mix(_ col: AmenityCollection) -> String {
        let n = col.items.count, k = col.items.filter { $0.access != .open }.count
        return "\(n) \(n == 1 ? "space" : "spaces") · \(k) bookable"
    }
}

/// A confirmed booking or a request that is still with the concierge.
struct PlanRow: View {
    @Environment(AppStore.self) private var store
    let booking: Booking
    let confirmed: Bool
    var body: some View {
        let c = store.community
        HStack(spacing: Space.l) {
            VStack(alignment: .leading, spacing: 2) {
                Text(booking.title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                Text("\(booking.when) · \(booking.place)").font(.caption).foregroundStyle(c.inkSoft)
            }
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            StatusPill(text: confirmed ? "Confirmed" : "Requested", tone: confirmed ? StatusTone.good : nil)
        }
        .padding(.horizontal, Space.l).padding(.vertical, Space.m)
        .glass(radius: Radius.tile)
    }
}

/// The calendar in a space's top bar: what's booked.
private struct BookingsButton: View {
    @Environment(AppStore.self) private var store
    @State private var show = false
    var body: some View {
        Button { show = true } label: { NavIcon(systemName: "calendar", size: 23) }
            .accessibilityLabel("Your bookings")
            .sheet(isPresented: $show) { BookingsSheet().themedSheet(store.community).presentationDetents([.medium, .large]) }
    }
}

/// Every space of one access type, across all collections.
struct AccessListView: View {
    @Environment(AppStore.self) private var store
    let kind: Access
    var body: some View {
        let c = store.community
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Amenities") { BookingsButton() }.padding(.horizontal, -Layout.side)
                VStack(alignment: .leading, spacing: 12) {
                    Text(kind.label).display(TypeScale.title).foregroundStyle(c.ink).accessibilityAddTraits(.isHeader)
                    Text("\(kind.detail).").font(.subheadline).foregroundStyle(c.inkSoft)
                }
                .padding(.top, 20).padding(.leading, 11)
                VStack(alignment: .leading, spacing: 18) {
                    ForEach(Catalogue.collections(for: c)) { col in
                        let items = col.items.filter { $0.access == kind }
                        if !items.isEmpty {
                            Overline(col.name).padding(.top, 8)
                            ForEach(items) { a in NavigationLink(value: EventsRoute.amenity(a.id)) { AmenityRow(amenity: a) }.buttonStyle(PressStyle()) }
                        }
                    }
                }
                .padding(.top, 30).padding(.leading, 10).padding(.trailing, 4)
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
        .tabBarClearance()
        .background { ScreenBackground() }
        .toolbar(.hidden, for: .navigationBar)
    }
}

// MARK: - A collection (the mockup's Amenities / Sky Island screen)

struct CollectionView: View {
    @Environment(AppStore.self) private var store
    let collection: AmenityCollection
    @State private var day = 0
    var c: Community { store.community }
    private let days = [(0, "Today"), (1, "Tomorrow"), (2, "This Week")]

    var body: some View {
        let lake = collection.hero != collection.image
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                TopBar("Amenities") { BookingsButton() }.padding(.horizontal, -Layout.side)
                VStack(alignment: .leading, spacing: 7) {
                    Text(collection.name).display(TypeScale.title, relativeTo: .largeTitle).foregroundStyle(c.ink).accessibilityAddTraits(.isHeader)
                    Text(collection.line).font(.subheadline).foregroundStyle(c.ink.mix(with: c.ink2, by: 0.5))
                }
                .padding(.top, 22).padding(.leading, 11)
                DayBar(options: days, selection: $day)
                    .padding(.top, 100).padding(.leading, 8).padding(.trailing, 3)
                VStack(alignment: .leading, spacing: 18) {
                    ForEach(collection.items) { a in
                        NavigationLink(value: EventsRoute.amenity(a.id)) { AmenityRow(amenity: a) }.buttonStyle(PressStyle())
                    }
                }
                .padding(.top, 24).padding(.leading, 10).padding(.trailing, 4)
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
        .tabBarClearance()
        .background {
            ScreenBackground(image: collection.hero, imageHeight: 360, grade: .collection, veil: lake ? .lake : .collection,
                             frameWidth: lake ? 680 : nil, frameOffset: CGSize(width: -6, height: -95))
        }
        .toolbar(.hidden, for: .navigationBar)
    }
}

/// A space in a list: thumbnail, name, availability in a word, and the one action that fits how it is used.
struct AmenityRow: View {
    @Environment(AppStore.self) private var store
    let amenity: Amenity
    var body: some View {
        let c = store.community
        let closed = amenity.isSky && store.sky.status == "closed"
        let state: (String, Color, String) = closed ? ("Closed today", StatusTone.bad, "View") : {
            switch amenity.access {
            case .privately: return ("By arrangement", c.gold, "Arrange")
            case .shared: return ("Available  •  \(amenity.slots.count) slots", StatusTone.good, "Book")
            case .open: return ("Open access", StatusTone.good, "View")
            }
        }()
        HStack(spacing: 14) {
            Photo(name: amenity.image)
                .frame(width: 98, height: 68)
                .clipShape(RoundedRectangle(cornerRadius: Radius.thumb, style: .continuous))
            VStack(alignment: .leading, spacing: 7) {
                Text(amenity.name).font(.body.weight(.medium)).foregroundStyle(c.ink).lineLimit(1)
                StatusDot(text: state.0, color: state.1)
            }
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            BookTag(text: state.2)
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint(state.2)
    }
}

// MARK: - One space

/// Photo, what it is, hours and access, then the way to get it: walk in, book a slot, or reserve privately.
struct AmenityDetailView: View {
    @Environment(AppStore.self) private var store
    let amenity: Amenity
    @State private var day = 0
    @State private var slot: String?
    @State private var guests = 2
    @State private var sent = false

    var c: Community { store.community }
    private let days = [(0, "Today"), (1, "Tomorrow"), (2, "This Week")]
    private var closed: Bool { amenity.isSky && store.sky.status == "closed" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                TopBar("Amenities") { BookingsButton() }.padding(.horizontal, -Layout.side)
                Photo(name: amenity.image)
                    .aspectRatio(16 / 10, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(alignment: .topLeading) {
                        if amenity.isSky {
                            SkyPill(sky: store.sky)
                                .padding(.horizontal, 10).padding(.vertical, 5)
                                .background { GlassBadgeFill() }
                                .padding(Space.m)
                        }
                    }
                    .padding(.top, -10)
                VStack(alignment: .leading, spacing: 10) {
                    Text(amenity.name).display(TypeScale.title).foregroundStyle(c.ink).accessibilityAddTraits(.isHeader)
                    Text(amenity.isSky ? store.sky.note : amenity.about).font(.subheadline).foregroundStyle(c.inkSoft)
                        .lineSpacing(3)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 4)
                facts
                if amenity.access == .open {
                    GlassRow(leading: { LineIcon(systemName: "door.left.hand.open", size: 26) }, title: "Open access · no booking needed",
                             subtitle: "Open to residents and their guests, \(amenity.hours)", chevron: false)
                } else {
                    booking
                }
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
        .tabBarClearance()
        .background { ScreenBackground() }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var facts: some View {
        HStack(spacing: 0) {
            fact("Hours", amenity.hours)
            Rectangle().fill(c.line.opacity(0.10)).frame(width: 1)
            fact("Up to", "\(amenity.capacity) people")
            Rectangle().fill(c.line.opacity(0.10)).frame(width: 1)
            fact("Access", amenity.access.label)
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(.vertical, 13)
        .glass(radius: Radius.tile)
    }

    private func fact(_ k: String, _ v: String) -> some View {
        VStack(spacing: 5) {
            Text(k).overlineStyle(c, size: 10)
            Text(v).font(.caption).foregroundStyle(c.ink).multilineTextAlignment(.center).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, Space.xs)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var booking: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Overline("When")
            DayBar(options: days, selection: $day)
            if amenity.access == .shared {
                // a feeling, not a count (luxury-UX research): "Quiet now · two residents booked"
                let capacity = amenity.isSky ? store.sky.capacityMax : amenity.capacity
                let booked = amenity.isSky ? store.sky.capacityNow : min(capacity - amenity.free(day: day), 2 + day)
                StatusDot(text: closed ? "Closed today" : Amenity.availability(booked: booked, capacity: capacity),
                          color: closed || booked >= capacity ? StatusTone.bad : StatusTone.good)
            }
        }
        VStack(spacing: 0) {
            ForEach(amenity.slots, id: \.self) { s in
                Button { slot = s; Haptics.tap() } label: {
                    HStack {
                        Text(s).font(.body).foregroundStyle(c.ink)
                        Spacer(minLength: Space.s)
                        RadioMark(on: slot == s)
                    }
                    .padding(.horizontal, Space.l).frame(minHeight: 52).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(slot == s ? .isSelected : [])
                if s != amenity.slots.last { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1) }
            }
        }
        .glass(radius: Radius.tile)
        HStack {
            Text("Guests").font(.body).foregroundStyle(c.ink)
            Spacer()
            HStack(spacing: 14) {
                CircleIconButton(systemName: "minus", label: "Fewer guests", size: 38) { guests = max(1, guests - 1) }
                Text("\(guests)").font(.title3.weight(.medium).monospacedDigit()).foregroundStyle(c.ink).frame(minWidth: 14).contentTransition(.numericText())
                CircleIconButton(systemName: "plus", label: "More guests", size: 38) { guests = min(amenity.capacity, guests + 1) }
            }
        }
        .padding(.leading, Space.l).padding(.trailing, 10).padding(.vertical, 2)
        .glass(radius: Radius.tile)
        if amenity.access == .privately {
            Text("Reserved for you and your guests. \(c.manager.shortAtStart) arranges catering, décor and staff, and confirms in Concierge.")
                .font(.caption).foregroundStyle(c.inkSoft).fixedSize(horizontal: false, vertical: true)
        }
        VStack(spacing: Space.m) {
            if slot == nil && !sent { Text("Choose a time").font(.caption).foregroundStyle(c.inkSoft).frame(maxWidth: .infinity) }
            Button(sent ? "Requested · \(c.manager.short) will confirm" : (amenity.access == .privately ? "Arrange privately" : "Request booking")) {
                sent = true; Haptics.success()
                let when = "\(days[day].1) · \(slot ?? amenity.slots[0])"
                Task { await store.request(amenity.name, when: when, place: "\(guests) \(guests == 1 ? "guest" : "guests")", icon: amenity.access.icon,
                                           message: "Please \(amenity.access == .privately ? "arrange" : "book") the \(amenity.name), \(when.lowercased()), for \(guests).") }
            }
            .buttonStyle(.primary)
            .disabled(sent || slot == nil || closed)
            Button("Ask the concierge") { store.tab = .concierge }.buttonStyle(.secondary)
        }
    }
}

/// The calendar button on Events: what's booked.
struct BookingsSheet: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                SheetHeader(title: "Your bookings").padding(.horizontal, -Layout.side)
                if store.bookings.isEmpty && store.requested.isEmpty {
                    Text("Nothing booked yet").heading().foregroundStyle(c.ink)
                    Text("Book a space or join an evening and it will appear here once the concierge confirms it.")
                        .font(.subheadline).foregroundStyle(c.inkSoft)
                } else {
                    ForEach(store.requested) { b in PlanRow(booking: b, confirmed: false) }
                    ForEach(store.bookings.filter { !$0.isCancelled }) { b in PlanRow(booking: b, confirmed: b.isConfirmed) }
                }
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
    }
}
