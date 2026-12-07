import SwiftUI

extension Color {
    init(hex: String) {
        var v: UInt64 = 0
        Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

/// The DPR's "a world for each community": one codebase, one token set per community.
/// Layout, type scale and components are shared (Theme.swift, docs/04-ui-theme.md); this is the brand layer.
/// Both worlds are dark: IRIS is the mockup's deep olive night with warm ivory text, olive glass and champagne
/// for actions; Wave is teal-navy and gold.
struct Community: Identifiable, Equatable {
    let id: String
    let name: String               // "IRIS"
    let fullName: String           // "IRIS by Raghava"
    let place: String              // "Raidurgam, Gachibowli"
    let tier: String               // "Signature" / "Premium"
    let accentHex: String          // lock screen / Dynamic Island accent
    let bgHex: String              // lock screen background
    let onAccentHex: String
    let inkHex: String

    // colour tokens (docs/04-ui-theme.md §2), measured from the resident-app mockup (preview/app.html :root)
    let bg0: Color                 // darkest page tone; photo veils
    let bg1: Color                 // page; sheets; the foot of a photo
    let bg2: Color                 // lightest page tone
    let backdrop: [Color]          // the page runs left → right through these (0, 30%, 62%, 100%)
    let glowSide: Color            // hazy glow off the right edge (opacity included)
    let glowTop: Color             // faint glow under the status bar
    let glowFoot: Color            // haze along the bottom
    let haze: Color
    let hazeHi: Color
    let glass: Color               // glass fill, drawn at 40% (≈ #23291B on the page)
    let glassStrong: Color         // brighter glass, drawn at 50%
    let line: Color                // hairlines: drawn at 10% (line) or 24% (line-hi)
    let bubbleThemFrom: Color      // manager bubble: gradient from → mid → to
    let bubbleThem: Color
    let bubbleThemTo: Color
    let bubbleMine: Color          // resident bubble
    let composer: Color
    let field: Color               // the composer's text field
    let send: Color                // the composer's send button
    let ink: Color                 // primary text (warm, never pure white)
    let displayInk: Color          // the hero greeting
    let guestCard: Color           // the Guest Arrival card (translucent, over the photo)
    let bandTop: Color             // Home's "Your Residence" header band, top → bottom
    let bandBottom: Color
    let bandLabel: Color
    let mist: Color                // Home's warm mist behind the greeting
    let ink2: Color                // titles, labels
    let inkSoft: Color             // secondary text
    let inkFaint: Color            // timestamps, placeholders
    let mute: Color                // inactive tabs
    let iconInk: Color             // outline icons
    let overline: Color            // overlines
    let accent: Color              // champagne: primary buttons, selection
    let accentHi: Color
    let accentLo: Color
    let onAccent: Color            // text on the accent
    let gold: Color                // tan: the Pending pill, the current timeline step, status accents
    let onGold: Color

    let heroImage: String          // sign-in photo (fades into the background)
    let homeHero: String           // the photo at the top of Home (the shared amenity: Sky Island / Rooftop)
    let bedrooms: Int              // "Welcome home · 4 bedrooms" (the console's profile wins where it has one)
    let homeThumb: String          // this community's home in Profile → Your homes
    let eventsImage: String        // Events tab hero
    let residenceImage: String     // thumbnail on the My Residence status card
    let logoImage: String?
    let skyName: String            // "Sky Island" / "Rooftop"
    let skyImage: String
    let skyLine: String            // brochure line under the amenity hero
    let guestImage: String         // arrival photo on the Access screen
    let spaImage: String?
    let manager: Manager
    let home: String               // "Tower 1 · Flat D" (the flat the 3D model is built from); the console's profile wins
    let motionSpring: Animation
    let type: TypePairing          // the same for every community: only colours, photos and the logo differ

    struct Manager: Equatable {
        let name: String
        let short: String          // used in "Ask …" / "Sent to …"
        let role: String
        let initials: String
        let intro: String
        /// Where and when they're about (the intro sheet's subtitle, so the role isn't repeated).
        let presence: String
        /// How soon they usually answer, in minutes, and the hours they are on (nil: around the clock).
        var replyMinutes: Int = 5
        var openFrom: Int? = nil
        var openTo: Int? = nil
        /// `short` at the start of a sentence: "Meera", "The concierge" (mid-sentence, use `short` as it is).
        var shortAtStart: String { short.prefix(1).uppercased() + short.dropFirst() }
    }

    /// One name for the person/desk the resident talks to.
    var deskTitle: String { "Concierge" }
    var isSignature: Bool { tier == "Signature" }

    static func == (a: Community, b: Community) -> Bool { a.id == b.id }

    static let iris = Community(
        id: "iris",
        name: "IRIS",
        fullName: "IRIS by Raghava",
        place: "Raidurgam, Gachibowli",
        tier: "Signature",
        accentHex: "#CDB99D", bgHex: "#131910", onAccentHex: "#1F170B", inkHex: "#EFE9DA",
        bg0: Color(hex: "#0C120A"),
        bg1: Color(hex: "#131910"),
        bg2: Color(hex: "#1A2015"),
        backdrop: [Color(hex: "#0E140B"), Color(hex: "#171D12"), Color(hex: "#1C2217"), Color(hex: "#1E2418")],
        glowSide: Color(hex: "#605C34").opacity(0.18),     // base haze: radial(95% 55% at 112% 22%) rgba(96,92,52,.18) → 0 at 64%
        glowTop: Color(hex: "#28301F").opacity(0.22),
        glowFoot: Color(hex: "#242B1B").opacity(0.9),
        haze: Color(hex: "#2C3222"),
        hazeHi: Color(hex: "#393B29"),
        glass: Color(hex: "#3E422E"),
        glassStrong: Color(hex: "#4A4D38"),
        line: Color(hex: "#E8E1D1"),
        bubbleThemFrom: Color(hex: "#303324"),
        bubbleThem: Color(hex: "#373929"),
        bubbleThemTo: Color(hex: "#3E3F2E"),
        bubbleMine: Color(hex: "#3A3D2A"),
        composer: Color(hex: "#272D20"),
        field: Color(hex: "#1D2419"),
        send: Color(hex: "#C7B398"),
        ink: Color(hex: "#EFE9DA"),
        displayInk: Color(hex: "#EEE2D4"),
        guestCard: Color(hex: "#343A28").opacity(0.42),
        bandTop: Color(hex: "#464C38").opacity(0.34),
        bandBottom: Color(hex: "#3C4230").opacity(0.30),
        bandLabel: Color(hex: "#B3B1A2"),
        mist: Color(hex: "#545038"),
        ink2: Color(hex: "#D6D2C3"),
        inkSoft: Color(hex: "#A8A797"),
        inkFaint: Color(hex: "#787A6A"),
        mute: Color(hex: "#9A988A"),
        iconInk: Color(hex: "#CFC7B6"),
        overline: Color(hex: "#BDBBAC"),
        accent: Color(hex: "#CDB99D"),
        accentHi: Color(hex: "#D9C7AC"),
        accentLo: Color(hex: "#BEA98B"),
        onAccent: Color(hex: "#1F170B"),
        gold: Color(hex: "#C09F73"),
        onGold: Color(hex: "#2A1B08"),
        heroImage: "brochure-clubhouse-facade",
        homeHero: "brochure-sky-island-above",
        bedrooms: 4,
        homeThumb: "brochure-towers-dusk",
        eventsImage: "brochure-clubhouse-pool-night",
        residenceImage: "brochure-residence-bedroom",
        logoImage: "iris-logo-white",
        skyName: "Sky Island",
        skyImage: "iris-sky-island-water-garden",
        skyLine: "Say hello to elevated living.",
        guestImage: "iris-entrance-canopy",
        spaImage: "brochure-spa",
        manager: .init(name: "Meera Iyer", short: "Meera", role: "Your personal point of contact", initials: "MI",
                       intro: "Anything for your home, the Sky Island or your guests, ask me here.",
                       presence: "Tower 1 · on site 8 AM – 10 PM", replyMinutes: 5, openFrom: 8, openTo: 22),
        home: "Tower 1 · Flat D",
        motionSpring: .spring(response: 0.5, dampingFraction: 0.86),
        type: .standard
    )

    // From wavebyraghava.world (mav-ios/research/wave-brand.md): gold #C49846 on deep teal-navy, warm sand text.
    static let wave = Community(
        id: "wave",
        name: "Wave",
        fullName: "Wave by Raghava",
        place: "Kollur",
        tier: "Premium",
        accentHex: "#C49846", bgHex: "#0F242C", onAccentHex: "#0F242C", inkHex: "#F3EDE4",
        bg0: Color(hex: "#0A171C"),
        bg1: Color(hex: "#0F242C"),
        bg2: Color(hex: "#163039"),
        backdrop: [Color(hex: "#0B1A20"), Color(hex: "#10252D"), Color(hex: "#142C35"), Color(hex: "#163039")],
        glowSide: Color(hex: "#23505C").opacity(0.26),
        glowTop: Color(hex: "#1A3B45").opacity(0.22),
        glowFoot: Color(hex: "#123039").opacity(0.9),
        haze: Color(hex: "#1A3B45"),
        hazeHi: Color(hex: "#23505C"),
        glass: Color(hex: "#2E4E58"),
        glassStrong: Color(hex: "#3A5C66"),
        line: Color(hex: "#F3EDE4"),
        bubbleThemFrom: Color(hex: "#1C3943"),
        bubbleThem: Color(hex: "#21414B"),
        bubbleThemTo: Color(hex: "#284A55"),
        bubbleMine: Color(hex: "#2C4C57"),
        composer: Color(hex: "#152C35"),
        field: Color(hex: "#0E2129"),
        send: Color(hex: "#C49846"),
        ink: Color(hex: "#F3EDE4"),
        displayInk: Color(hex: "#F3EDE4"),
        guestCard: Color(hex: "#21414B").opacity(0.42),
        bandTop: Color(hex: "#2E4E58").opacity(0.34),
        bandBottom: Color(hex: "#244550").opacity(0.30),
        bandLabel: Color(hex: "#B9C5C8"),
        mist: Color(hex: "#2E5560"),
        ink2: Color(hex: "#DCD7CF"),
        inkSoft: Color(hex: "#A9B9BD"),
        inkFaint: Color(hex: "#7D9196"),
        mute: Color(hex: "#93A5AA"),
        iconInk: Color(hex: "#D2CCC2"),
        overline: Color(hex: "#B9C5C8"),
        accent: Color(hex: "#C49846"),
        accentHi: Color(hex: "#D9B572"),
        accentLo: Color(hex: "#A9802F"),
        onAccent: Color(hex: "#0F242C"),
        gold: Color(hex: "#C49846"),
        onGold: Color(hex: "#0F242C"),
        heroImage: "wave-towers-hero",
        homeHero: "wave-rooftop",
        bedrooms: 3,
        homeThumb: "wave-towers-hero",
        eventsImage: "wave-rooftop",
        residenceImage: "wave-towers-hero",
        logoImage: "wave-logo-gold",
        skyName: "Rooftop",
        skyImage: "wave-rooftop",
        skyLine: "Pool, deck and café above the city.",
        guestImage: "wave-towers-hero",
        spaImage: nil,
        manager: .init(name: "Wave Concierge", short: "the concierge", role: "Open 24×7", initials: "W",
                       intro: "Book, ask or report anything here.",
                       presence: "Open 24×7", replyMinutes: 2),
        home: "Tower 3 · Residence 1904",
        motionSpring: .snappy,
        type: .standard
    )

    static let all: [Community] = [.iris, .wave]
}

/// Each world's type pairing. IRIS: Cormorant Garamond Light display with EB Garamond headings (garamond on garamond,
/// light and literary). Wave: its brand's uppercase Didone display (research/wave-brand.md: Oranienbaum / Prata,
/// set here in the bundled Bodoni Moda), letter-spaced, with clean sans headings in place of Poppins.
struct TypePairing: Equatable {
    enum Display: Equatable { case cormorant, bodoni }
    enum Heading: Equatable { case garamond, sans }
    let display: Display
    let heading: Heading
    /// Bodoni sets much wider than Cormorant, and uppercase wider still: display sizes are scaled by this.
    let displayScale: CGFloat
    /// Letter-spacing of the display face, in em.
    let displayTracking: CGFloat
    var uppercaseDisplay: Bool { display == .bodoni }

    /// Every community (IRIS, Wave and any added later) uses this one pairing: the layout and type never change by
    /// community, only colours, photos and the logo do.
    static let standard = TypePairing(display: .cormorant, heading: .garamond, displayScale: 1, displayTracking: 0)
}

// MARK: - Core tokens (locked across communities)

enum Space { static let xs: CGFloat = 4, s: CGFloat = 8, m: CGFloat = 12, l: CGFloat = 16, xl: CGFloat = 20, xxl: CGFloat = 28 }
/// Radius tokens (preview --r-*): xl 28 (Guest cards), lg 26 (default glass), md 22 (banners), tile 20 (tiles, rows,
/// lists), thumb 12 (thumbnails). `s`/`m` remain for small fields and chips.
enum Radius {
    static let xl: CGFloat = 28, lg: CGFloat = 26, md: CGFloat = 22, tile: CGFloat = 20, thumb: CGFloat = 12
    static let s: CGFloat = 14, m: CGFloat = 18
    static let card: CGFloat = lg
}

/// Status colours: tuned for the emerald / navy backgrounds.
enum StatusTone {
    static let good = Color(hex: "#548F56")
    static let warn = Color(hex: "#E0B35A")
    static let bad  = Color(hex: "#C58A72")
    /// The "Approved" pill: a lighter green so its dark text reads.
    static let goodPill = Color(hex: "#8FB28B")
    static let onGoodPill = Color(hex: "#10200F")
}

/// Time-of-day greeting, so the hero never says "evening" at 9 am.
enum Greeting {
    static var now: String {
        switch Calendar.current.component(.hour, from: .now) {
        case 5..<12: "Good morning"
        case 12..<17: "Good afternoon"
        default: "Good evening"
        }
    }
}

extension String {
    /// "Ananya Rao" → "AR"
    var initials: String {
        split(separator: " ").prefix(2).compactMap(\.first).map { String($0) }.joined().uppercased()
    }
}

// MARK: - Bundled images (decoded once, then cached)

@MainActor
enum Assets {
    private static var cache: [String: UIImage] = [:]
    static func uiImage(_ name: String) -> UIImage? {
        if let hit = cache[name] { return hit }
        for ext in ["jpg", "png"] {
            if let url = Bundle.module.url(forResource: name, withExtension: ext, subdirectory: "Resources"),
               let ui = UIImage(contentsOfFile: url.path) {
                cache[name] = ui
                return ui
            }
        }
        return nil
    }
    static func image(_ name: String) -> Image {
        uiImage(name).map { Image(uiImage: $0) } ?? Image(systemName: "photo")
    }
}
