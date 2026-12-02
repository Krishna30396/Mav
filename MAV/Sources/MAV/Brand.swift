import SwiftUI

extension Color {
    init(hex: String) {
        var v: UInt64 = 0
        Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
    /// Light / dark pair, resolved natively by the system.
    init(light: String, dark: String) {
        self.init(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(Color(hex: dark)) : UIColor(Color(hex: light)) })
    }
}

/// The DPR's "a world for each community": one codebase, one token set per community.
/// Core tokens (spacing, status colours, type scale) are shared; this is the brand layer.
struct Community: Identifiable, Equatable {
    let id: String
    let name: String               // "IRIS"
    let fullName: String           // "IRIS by Raghava"
    let place: String              // "Raidurgam, Gachibowli"
    let tier: String               // "Signature" / "Premium"
    let accentHex: String          // used on lock screen too
    let accent: Color              // AA-safe on surface
    let accentSoft: Color
    let background: Color
    let surface: Color
    let ink: Color
    let inkSoft: Color
    let displayDesign: Font.Design // display face: New York (serif) for IRIS, rounded/default for Wave
    let heroImage: String
    let logoImage: String?
    let skyName: String            // "Sky Island" / "Rooftop"
    let skyImage: String
    let manager: Manager
    let home: String               // "Tower 2 · Residence 3201"
    let motionSpring: Animation
    var forcedScheme: ColorScheme? = nil

    struct Manager: Equatable {
        let name: String
        let short: String          // used in "Ask …" / "Sent to …"
        let role: String
        let initials: String
        let intro: String
    }

    /// One name for the person/desk the resident talks to: tab label and home tile.
    var deskTitle: String { tier == "Signature" ? "Manager" : "Concierge" }

    static func == (a: Community, b: Community) -> Bool { a.id == b.id }

    static let iris = Community(
        id: "iris",
        name: "IRIS",
        fullName: "IRIS by Raghava",
        place: "Raidurgam, Gachibowli",
        tier: "Signature",
        accentHex: "#D79F47",
        accent: Color(light: "#8E5226", dark: "#D79F47"),
        accentSoft: Color(light: "#F4E6D3", dark: "#3A2A17"),
        background: Color(light: "#F7F4EF", dark: "#0E0D0B"),
        surface: Color(light: "#FFFFFF", dark: "#1A1815"),
        ink: Color(light: "#1C1A17", dark: "#F3EEE6"),
        inkSoft: Color(light: "#6B6258", dark: "#A39A8E"),
        displayDesign: .serif,
        heroImage: "iris-towers-lake-hero",
        logoImage: "iris-logo-white",
        skyName: "Sky Island",
        skyImage: "iris-sky-island-water-garden",
        manager: .init(name: "Meera Iyer", short: "Meera", role: "Residence Manager", initials: "MI",
                       intro: "Anything for your home, the Sky Island or your guests, ask me here."),
        home: "Tower 2 · Residence 3201",
        motionSpring: .spring(response: 0.5, dampingFraction: 0.86)
    )

    // From wavebyraghava.world (mav-ios/research/wave-brand.md): gold #C49846 / #AF8932 on
    // deep teal-navy #193540 with warm sand #EAE3DD. Wave's world is always dark: night towers, gold light.
    static let wave = Community(
        id: "wave",
        name: "Wave",
        fullName: "Wave by Raghava",
        place: "Kollur",
        tier: "Premium",
        accentHex: "#C49846",
        accent: Color(hex: "#C49846"),
        accentSoft: Color(hex: "#24485A"),
        background: Color(hex: "#0F242C"),
        surface: Color(hex: "#193540"),
        ink: Color(hex: "#F3EDE4"),
        inkSoft: Color(hex: "#A9B9BD"),
        displayDesign: .serif,
        heroImage: "wave-towers-hero",
        logoImage: "wave-logo-gold",
        skyName: "Rooftop",
        skyImage: "wave-rooftop",
        manager: .init(name: "Wave Concierge", short: "the concierge", role: "Open 24×7", initials: "W",
                       intro: "Book, ask or report anything here."),
        home: "Tower 3 · Residence 1904",
        motionSpring: .snappy,
        forcedScheme: .dark
    )

    static let all: [Community] = [.iris, .wave]
}

// MARK: - Core tokens (locked across communities)

enum Space { static let xs: CGFloat = 4, s: CGFloat = 8, m: CGFloat = 12, l: CGFloat = 16, xl: CGFloat = 24, xxl: CGFloat = 32 }
enum Radius { static let s: CGFloat = 10, m: CGFloat = 16, l: CGFloat = 24 }

enum StatusTone {
    static let good = Color(light: "#1F7A4D", dark: "#4CC38A")
    static let warn = Color(light: "#9A5B00", dark: "#F0B44C")
    static let bad  = Color(light: "#B42318", dark: "#F97066")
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

// MARK: - Bundled images

enum Assets {
    static func image(_ name: String) -> Image {
        for ext in ["jpg", "png"] {
            if let url = Bundle.module.url(forResource: name, withExtension: ext, subdirectory: "Resources"),
               let ui = UIImage(contentsOfFile: url.path) {
                return Image(uiImage: ui)
            }
        }
        return Image(systemName: "photo")
    }
}

extension View {
    func displayFont(_ size: CGFloat, _ c: Community, weight: Font.Weight = .regular) -> some View {
        font(.system(size: size, weight: weight, design: c.displayDesign))
    }
    func card(_ c: Community) -> some View {
        background(c.surface, in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Radius.m, style: .continuous).strokeBorder(c.ink.opacity(0.06)))
    }
}
