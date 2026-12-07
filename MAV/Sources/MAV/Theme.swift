import SwiftUI

// The IRIS component kit, measured from the resident-app mockup (web replica: preview/app.html): a very deep olive
// page with hazy glows, glass a shade above the page, warm ivory text, champagne for actions, brochure photos graded
// to dusk. Every screen is built only from these (docs/04-ui-theme.md §5).

// MARK: - Switches

enum Theme {
    /// THE icon switch. false = thin outline icons in warm ivory (the mockup); true = filled champagne icons.
    /// Every icon in the app (LineIcon, IconCircle, NavIcon, tiles, rows) reads this. The selected tab is always filled.
    static let iconsFilled = false

    static var iconVariant: SymbolVariants { iconsFilled ? .fill : .none }
    static var iconWeight: Font.Weight { iconsFilled ? .regular : .light }
    static func iconColor(_ c: Community) -> Color { iconsFilled ? c.accent : c.iconInk }
}

// MARK: - Type

/// The type system has exactly three tiers (docs/04-ui-theme.md §3). Nothing else is used.
/// 1. Display: Cormorant Garamond Light for the one big statement on a screen (hero greeting 47 on 43, titles 41.5 on 43).
/// 2. Heading: EB Garamond for names and card titles (20): "Meera Iyer", "Sky Island".
/// 3. Text: system sans for everything functional: titles 15 medium, body 15, meta 12, overlines 11.5 caps.
enum TypeScale {
    static let hero: CGFloat = 47
    static let title: CGFloat = 30
    static let heading: CGFloat = 20
    static let overline: CGFloat = 11.5
    /// Line heights for stacked display lines (preview: .t-hero 47/43, .t-title 41.5/43); other sizes ~1.05.
    static func lineHeight(_ size: CGFloat) -> CGFloat { size >= 40 ? 43 : size >= title ? size * 1.1 : size * 1.05 }
}

/// Bundled faces (SIL Open Font License, Resources/Fonts/OFL*.txt), registered at launch:
/// Cormorant Garamond Light for display (light and airy, as the mockup), EB Garamond (variable wght) for headings
/// and monograms. Bodoni Moda (variable wght/opsz) is used only by the Raghava loader. The system serif is the last resort.
enum Typeface {
    static let displayName = "CormorantGaramond-Light"
    static let headingName = "EBGaramond-Regular"
    static let bodoniName = "BodoniModa-Regular"
    nonisolated(unsafe) private(set) static var displayAvailable = false
    nonisolated(unsafe) private(set) static var headingAvailable = false
    nonisolated(unsafe) private(set) static var bodoniAvailable = false
    nonisolated(unsafe) private static var cache: [String: Font] = [:]

    private static let wghtAxis = 0x7767_6874     // 'wght'
    private static let opszAxis = 0x6F70_737A     // 'opsz'

    static func register() {
        func load(_ file: String, _ postScript: String) -> Bool {
            if UIFont(name: postScript, size: 12) != nil { return true }
            guard let url = Bundle.module.url(forResource: file, withExtension: "ttf", subdirectory: "Resources/Fonts") else { return false }
            var error: Unmanaged<CFError>?
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, &error)
            return UIFont(name: postScript, size: 12) != nil
        }
        displayAvailable = load(displayName, displayName)
        headingAvailable = load("EBGaramond", headingName)
        bodoniAvailable = load("BodoniModa", bodoniName)
    }

    /// A variable-font instance at an exact size (Dynamic Type scaling is done by the caller's @ScaledMetric).
    private static func variable(_ name: String, size: CGFloat, weight: CGFloat, opticalSize: CGFloat? = nil) -> Font {
        let key = "\(name)|\(size)|\(weight)|\(opticalSize ?? 0)"
        if let hit = cache[key] { return hit }
        var axes: [Int: CGFloat] = [wghtAxis: weight]
        if let opticalSize { axes[opszAxis] = opticalSize }
        let descriptor = UIFontDescriptor(name: name, size: size)
            .addingAttributes([UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): axes])
        let font = Font(UIFont(descriptor: descriptor, size: size) as CTFont)
        cache[key] = font
        return font
    }

    private static func fallback(_ size: CGFloat) -> Font { .system(size: size, weight: .light, design: .serif) }

    /// Cormorant Garamond Light at the preview's sizes (no optical scaling).
    static func display(_ size: CGFloat) -> Font {
        displayAvailable ? .custom(displayName, fixedSize: size) : fallback(size)
    }

    /// Bodoni Moda Regular at its display optical size: the Raghava loader's lettering only.
    static func bodoni(_ size: CGFloat) -> Font {
        bodoniAvailable ? variable(bodoniName, size: size, weight: 400, opticalSize: 96) : fallback(size)
    }

    /// Bodoni Moda for Wave's display tier: the optical size follows the point size, so hairlines hold up.
    static func bodoniDisplay(_ size: CGFloat) -> Font {
        bodoniAvailable ? variable(bodoniName, size: size, weight: 400, opticalSize: min(96, max(11, size * 1.6))) : fallback(size)
    }

    /// Natural line height of a display face, in em (Cormorant 1.211; Bodoni measured from the font).
    static func lineRatio(_ d: TypePairing.Display) -> CGFloat {
        switch d {
        case .cormorant: return displayAvailable ? 1.211 : 1.2
        case .bodoni:
            guard bodoniAvailable, let f = UIFont(name: bodoniName, size: 100) else { return 1.2 }
            return f.lineHeight / 100
        }
    }

    /// The heading face of a world: EB Garamond (IRIS) or the system sans (Wave).
    static func heading(_ size: CGFloat, _ type: TypePairing) -> Font {
        type.heading == .sans ? .system(size: size * 0.86, weight: .regular) : garamond(size)
    }

    /// EB Garamond at a weight (400 regular).
    static func garamond(_ size: CGFloat, weight: CGFloat = 400) -> Font {
        guard headingAvailable else { return fallback(size) }
        return weight == 400 ? .custom(headingName, fixedSize: size) : variable(headingName, size: size, weight: weight)
    }

    /// Stack spacing that sets display lines on `lineHeight` (Cormorant's natural line is 1.211 em).
    static func stackSpacing(_ size: CGFloat, lineHeight: CGFloat) -> CGFloat {
        lineHeight - size * (displayAvailable ? 1.211 : 1.2)
    }
}

enum DisplayFace { case display, heading, overline }

/// Brochure type that scales with Dynamic Type, in the current world's pairing (TypePairing).
private struct DisplayFont: ViewModifier {
    @Environment(AppStore.self) private var store: AppStore?
    @ScaledMetric private var size: CGFloat
    private let face: DisplayFace
    init(_ size: CGFloat, relativeTo style: Font.TextStyle, face: DisplayFace) {
        _size = ScaledMetric(wrappedValue: size, relativeTo: style); self.face = face
    }
    func body(content: Content) -> some View {
        let type = store?.community.type ?? .standard
        switch face {
        case .display:
            if type.display == .bodoni {
                let s = size * type.displayScale
                content.font(Typeface.bodoniDisplay(s)).tracking(s * type.displayTracking).textCase(.uppercase)
            } else {
                content.font(Typeface.display(size)).tracking(0)
            }
        case .heading:
            content.font(Typeface.heading(size, type)).tracking(type.heading == .sans ? 0.2 : 0)
        case .overline: content.font(.system(size: size, weight: .medium)).tracking(0.15 * size)
        }
    }
}

extension View {
    /// Display tier (Cormorant Garamond Light): TypeScale.hero (47) or TypeScale.title (41.5).
    func display(_ size: CGFloat, relativeTo style: Font.TextStyle = .title) -> some View {
        modifier(DisplayFont(size, relativeTo: style, face: .display))
    }
    /// Heading tier (EB Garamond 20): names and card titles.
    func heading(_ size: CGFloat = TypeScale.heading, relativeTo style: Font.TextStyle = .headline) -> some View {
        modifier(DisplayFont(size, relativeTo: style, face: .heading))
    }
}

/// Multi-line display headline set tight, like the mockup ("Good / evening, / Ananya."). SwiftUI ignores negative
/// line spacing, so each line is its own Text with a negative stack spacing.
struct StackedDisplay: View {
    @Environment(AppStore.self) private var store: AppStore?
    let lines: [String]
    var size: CGFloat
    var lineHeight: CGFloat
    var style: Font.TextStyle
    var color: Color
    var alignment: HorizontalAlignment = .leading
    @ScaledMetric private var scale: CGFloat

    init(lines: [String], size: CGFloat = TypeScale.hero, lineHeight: CGFloat? = nil, style: Font.TextStyle = .largeTitle, color: Color,
         alignment: HorizontalAlignment = .leading) {
        self.lines = lines; self.size = size; self.lineHeight = lineHeight ?? TypeScale.lineHeight(size)
        self.style = style; self.color = color; self.alignment = alignment
        _scale = ScaledMetric(wrappedValue: 100, relativeTo: style)
    }

    var body: some View {
        let k = scale / 100
        let type = store?.community.type ?? .standard
        // Wave's uppercase Bodoni sets smaller, on a proportionally tighter line
        let spacing = type.display == .bodoni
            ? (lineHeight * type.displayScale * 1.04 - size * type.displayScale * Typeface.lineRatio(.bodoni)) * k
            : Typeface.stackSpacing(size * k, lineHeight: lineHeight * k)
        VStack(alignment: alignment, spacing: spacing) {
            ForEach(Array(lines.enumerated()), id: \.offset) { _, l in
                Text(l).display(size, relativeTo: style).foregroundStyle(color).fixedSize(horizontal: false, vertical: true)
                    .multilineTextAlignment(alignment == .center ? .center : .leading)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lines.joined(separator: " "))
        .accessibilityAddTraits(.isHeader)
    }
}

extension View {
    /// UPPERCASE tracked label (overlines and the Home status line): sans 11.5 medium, letter-spaced .15 em.
    func overlineStyle(_ c: Community, size: CGFloat = TypeScale.overline) -> some View {
        modifier(DisplayFont(size, relativeTo: .caption2, face: .overline))
            .textCase(.uppercase).foregroundStyle(c.overline).lineLimit(1)
    }
}

/// The short rule beside an overline.
struct OverlineRule: View {
    @Environment(AppStore.self) private var store
    var width: CGFloat = 16
    var opacity: Double = 0.55
    var body: some View {
        Rectangle().fill(store.community.overline.opacity(opacity)).frame(width: width, height: 1).accessibilityHidden(true)
    }
}

// MARK: - Layout helpers

enum Layout {
    static let side: CGFloat = 21             // screen side padding (preview .content)
    static let section: CGFloat = 26          // between sections
    static let maxContent: CGFloat = 560      // content column on wide screens
    static let tabBarFallback: CGFloat = 70   // room under scrolling content until the tab bar has been measured
}

/// Keeps the last row of every scrolling screen clear of the floating tab bar, using its measured height.
private struct TabBarClearance: ViewModifier {
    @Environment(AppStore.self) private var store
    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) { Color.clear.frame(height: store.tabBarHidden ? 0 : store.tabBarSpace) }
    }
}

extension View {
    /// Caps content at 560 pt and centres it (large phones in landscape, iPad).
    func contentColumn() -> some View { frame(maxWidth: Layout.maxContent).frame(maxWidth: .infinity) }

    /// Space at the bottom of a scrolling screen so the floating tab bar never covers the last item.
    func tabBarClearance() -> some View { modifier(TabBarClearance()) }

    /// Olive glass (preview .glass): a frosted olive a shade above the page (≈ #23291B), a faint sheen from the
    /// top-left, a fine 1 pt light edge that is brightest along the top, a seat line and a soft drop beneath.
    /// `strong` is brighter; `tint` is champagne-tinted; `fill` / `gradient` replace the glass colour.
    func glass(radius: CGFloat = Radius.card, strong: Bool = false, tint: Bool = false, fill: Color? = nil,
               gradient: [Color]? = nil, blur: Double = 0.2, edgeTop: Double = 0.19) -> some View {
        modifier(GlassModifier(radius: radius, style: tint ? .tint : (strong ? .strong : .regular), fill: fill, gradient: gradient,
                               frost: blur, edgeTop: edgeTop))
    }
}

// MARK: - Glass

private struct GlassModifier: ViewModifier {
    enum Style { case regular, strong, tint }
    @Environment(AppStore.self) private var store
    let radius: CGFloat
    let style: Style
    var fill: Color?
    var gradient: [Color]?
    var frost: Double = 0.2
    var edgeTop: Double = 0.19

    func body(content: Content) -> some View {
        let c = store.community
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        content
            .background {
                ZStack {
                    GlassShadow(shape: shape, opacity: 0.62, radius: 17, y: 18, spread: -22)   // 0 18px 34px -22px
                    GlassShadow(shape: shape, opacity: 0.20, radius: 0, y: 1)                  // the seat line
                    shape.fill(.ultraThinMaterial).opacity(frost)          // frost over photos
                    if let gradient {
                        shape.fill(LinearGradient(colors: gradient, startPoint: .top, endPoint: .bottom))
                    } else {
                        shape.fill(fillColor(c))
                    }
                    shape.fill(Glass.sheen(c))
                }
            }
            .overlay { GlassEdge(shape: shape, gradient: edgeTop == 0.19 ? nil : Glass.edge(c, top: edgeTop)) }
            .environment(\.colorScheme, .dark)
    }

    private func fillColor(_ c: Community) -> Color {
        if let fill { return fill }
        switch style {
        case .regular: return c.glass.opacity(0.40)
        case .strong: return c.glassStrong.opacity(0.5)
        case .tint: return c.accent.opacity(0.14)
        }
    }
}

enum Glass {
    /// The faint sheen from the top-left (CSS 140°: ivory .035 → 0 at 40%).
    static func sheen(_ c: Community) -> LinearGradient {
        LinearGradient(stops: [.init(color: c.ink.opacity(0.035), location: 0), .init(color: c.ink.opacity(0), location: 0.4)],
                       startPoint: UnitPoint(x: 0.18, y: 0), endPoint: UnitPoint(x: 0.82, y: 1))
    }
    /// The glass edge (preview --edge): brightest along the top, quiet down the sides, a touch brighter at the foot.
    static func edge(_ c: Community, top: Double = 0.19) -> LinearGradient {
        LinearGradient(stops: [.init(color: c.ink.opacity(top), location: 0), .init(color: c.ink.opacity(0.075), location: 0.2),
                               .init(color: c.ink.opacity(0.04), location: 0.7), .init(color: c.ink.opacity(0.09), location: 1)],
                       startPoint: .top, endPoint: .bottom)
    }
}

/// The 1 pt gradient ring drawn inside every glass surface.
struct GlassEdge<S: InsettableShape>: View {
    @Environment(AppStore.self) private var store
    let shape: S
    var width: CGFloat = 1
    var gradient: LinearGradient? = nil
    var body: some View {
        shape.strokeBorder(gradient ?? Glass.edge(store.community), lineWidth: width)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

/// 1 pt inner highlight along the top edge (and an optional shade along the bottom), following the corners.
struct InnerEdge<S: InsettableShape>: View {
    let shape: S
    var top: Double
    var color: Color = .white
    var bottom: Double = 0
    var bottomColor: Color = .black
    var body: some View {
        ZStack {
            shape.strokeBorder(color.opacity(top), lineWidth: 1)
                .mask { edgeFade.frame(height: 12).frame(maxHeight: .infinity, alignment: .top) }
            if bottom > 0 {
                shape.strokeBorder(bottomColor.opacity(bottom), lineWidth: 1)
                    .mask { edgeFade.rotationEffect(.degrees(180)).frame(height: 12).frame(maxHeight: .infinity, alignment: .bottom) }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
    private var edgeFade: LinearGradient { LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom) }
}

/// A drop shadow drawn only outside the shape, so it never darkens the translucent glass itself (like CSS box-shadow).
/// `spread` grows (or, negative, shrinks) the shadow's shape, as in CSS.
struct GlassShadow<S: InsettableShape>: View {
    let shape: S
    var opacity: Double = 0.45
    var radius: CGFloat = 18
    var y: CGFloat = 10
    var spread: CGFloat = 0
    var body: some View {
        shape.inset(by: -spread).fill(Color.black)
            .shadow(color: .black.opacity(opacity), radius: radius, y: y)
            .mask {
                Rectangle().padding(-(radius * 2 + abs(y)))
                    .overlay { shape.fill(Color.black).blendMode(.destinationOut) }
                    .compositingGroup()
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

// MARK: - Photos

/// The mockup's photo grade (CSS filter: saturate → sepia → brightness → contrast). Each screen picks one.
struct PhotoGrade: Equatable {
    var saturation: Double
    var sepia: Double
    var brightness: Double
    var contrast: Double

    static let none = PhotoGrade(saturation: 1, sepia: 0, brightness: 1, contrast: 1)
    /// The standard dusk grade (preview --grade, taste-reviewed): desaturated, a touch of warmth, darker.
    /// Guest Arrival, collection heroes, the Spa hero and banner, screen backgrounds and every thumbnail.
    static let standard = PhotoGrade(saturation: 0.78, sepia: 0.30, brightness: 0.68, contrast: 1.10)
    /// --grade-cool: blue-heavy renders (night pool, dusk towers, daylight sky) are desaturated first, so they read as
    /// a neutral dusk rather than blue.
    static let coolDusk = PhotoGrade(saturation: 0.35, sepia: 0.45, brightness: 0.68, contrast: 1.10)
    /// The renders that stay blue under the standard grade (preview COOL set). They take coolDusk wherever a standard
    /// grade is asked for.
    static let coolImages: Set<String> = ["brochure-clubhouse-facade", "brochure-clubhouse-pool-dusk", "brochure-clubhouse-pool-night",
                                          "brochure-theatre", "brochure-towers-dusk", "brochure-towers-twin", "iris-sky-island-floating",
                                          "iris-sky-island-forest-meander", "iris-sky-island-water-garden", "iris-stilt-water-court",
                                          "wave-towers-hero",
                                          // not in the preview, but measured blue under the standard grade (b − r ≈ +6 and +14)
                                          "wave-towers-skybridge", "wave-rooftop"]
    /// --grade: screen backgrounds (Events).
    static let page = standard
    /// .photo.g: thumbnails and cards.
    static let thumb = standard
    /// .home-bg: grayscale(.2) sepia(.5) saturate(.95) brightness(.6) contrast(1.15).
    static let home = PhotoGrade(saturation: 0.76, sepia: 0.5, brightness: 0.60, contrast: 1.15)
    /// .h-res-img: the Sky Island card on Home: sepia(.45) saturate(.6) brightness(.58) contrast(1.15).
    static let homeCard = PhotoGrade(saturation: 0.6, sepia: 0.45, brightness: 0.58, contrast: 1.15)
    /// .g-bg: Guest Arrival.
    static let arrival = standard
    /// .s-banner: the Spa & Wellness banner.
    static let banner = standard
    /// .c-bg: a collection (Amenities / Sky Island).
    static let collection = standard
    /// Wave's blue-hour renders: the cool dusk grade, so no blue comes through.
    static let wave = coolDusk
    /// Wave Home's tower render behind the greeting: the cool dusk grade taken down to the Sky card's dusk
    /// brightness and contrast, so the light lettering holds.
    static let waveDusk = PhotoGrade(saturation: 0.35, sepia: 0.45, brightness: 0.58, contrast: 1.15)

    /// The grade to draw `image` with: a standard grade becomes coolDusk for the blue-heavy renders.
    func resolved(for image: String) -> PhotoGrade {
        self == .standard && Self.coolImages.contains(image) ? .coolDusk : self
    }
}

extension View {
    /// Applies a PhotoGrade: saturation, a sepia tone (colour blend, so luminance is kept), multiplicative
    /// brightness and contrast.
    func photoGrade(_ g: PhotoGrade) -> some View {
        saturation(g.saturation)
            .overlay { if g.sepia > 0 { Color(red: 0.675, green: 0.6, blue: 0.47).opacity(g.sepia).blendMode(.color) } }
            .compositingGroup()
            .colorMultiply(Color(white: g.brightness))
            .contrast(g.contrast)
    }
}

/// A brochure photo that fills its frame without ever widening the layout, graded like the mockup.
struct Photo: View {
    let name: String
    var grade: PhotoGrade = .thumb
    var body: some View {
        Color.clear
            .overlay { Assets.image(name).resizable().scaledToFill().photoGrade(grade.resolved(for: name)) }
            .clipped()
            .accessibilityHidden(true)
    }
}

/// A photo placed like CSS background-size / background-position: drawn `width` (or `height`) points, its top-left
/// corner at `offset`, clipped to the frame.
struct FramedPhoto: View {
    let name: String
    var width: CGFloat? = nil
    var height: CGFloat? = nil
    var offset: CGSize = .zero
    var grade: PhotoGrade = .page
    var body: some View {
        let ui = Assets.uiImage(name)
        let aspect = ui.map { $0.size.width / max($0.size.height, 1) } ?? 1.5
        let w = width ?? (height ?? 400) * aspect
        let h = height ?? w / aspect
        Color.clear
            .overlay(alignment: .topLeading) {
                Assets.image(name).resizable().frame(width: w, height: h).photoGrade(grade.resolved(for: name)).offset(offset)
            }
            .clipped()
            .accessibilityHidden(true)
    }
}

// MARK: - Backgrounds

/// An elliptical glow, like CSS radial-gradient(rx ry at cx cy, color, transparent stop).
struct GlowEllipse: View {
    let stops: [Gradient.Stop]
    let rx: CGFloat
    let ry: CGFloat
    let center: CGPoint
    init(color: Color, rx: CGFloat, ry: CGFloat, center: CGPoint, stop: CGFloat = 0.7) {
        self.stops = [.init(color: color, location: 0), .init(color: color.opacity(0), location: stop)]
        self.rx = rx; self.ry = ry; self.center = center
    }
    init(stops: [Gradient.Stop], rx: CGFloat, ry: CGFloat, center: CGPoint) {
        self.stops = stops; self.rx = rx; self.ry = ry; self.center = center
    }
    var body: some View {
        RadialGradient(stops: stops, center: .center, startRadius: 0, endRadius: rx)
            .frame(width: rx * 2, height: rx * 2)
            .scaleEffect(x: 1, y: ry / max(rx, 1))
            .position(center)
            .allowsHitTesting(false)
    }
}

/// The page itself (preview .phone): a deep olive running left to right, a hazy glow off the right edge, a faint one
/// under the status bar and haze along the bottom. Used behind screens and sheets.
struct BrandBackdrop: View {
    let c: Community
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            ZStack {
                LinearGradient(stops: [.init(color: c.backdrop[0], location: 0), .init(color: c.backdrop[1], location: 0.30),
                                       .init(color: c.backdrop[2], location: 0.62), .init(color: c.backdrop[3], location: 1)],
                               startPoint: .leading, endPoint: .trailing)
                GlowEllipse(color: c.glowSide, rx: w * 0.95, ry: h * 0.55, center: CGPoint(x: w * 1.12, y: h * 0.22), stop: 0.64)
                GlowEllipse(color: c.glowTop, rx: w * 0.75, ry: h * 0.14, center: CGPoint(x: w * 0.52, y: 0), stop: 0.78)
                GlowEllipse(color: c.glowFoot, rx: w * 1.1, ry: h * 0.30, center: CGPoint(x: w * 0.55, y: h * 1.04), stop: 0.74)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .accessibilityHidden(true)
    }
}

/// How a screen's photo is veiled and faded into the page.
enum PhotoVeil {
    case page          // .bgphoto: olive veil on the text (left) side, fading from 62%
    case arrival       // .g-bg: a heavier veil, fading from 70%, with an olive wash and a warm glow at the canopy lights
    case collection    // .c-bg: lighter veil with a warm lamp glow
    case lake          // .c-bg.lake: the towers by the lake, the glow on the water
}

/// The warm glow at a photo's light source (rgba(214,150,84,a)).
let warmGlowColor = Color(red: 214 / 255, green: 150 / 255, blue: 84 / 255)

/// The page, optionally with a graded brochure photo at the top, veiled on the text side and fading into the page.
struct ScreenBackground: View {
    @Environment(AppStore.self) private var store
    var image: String? = nil
    var imageHeight: CGFloat = 470
    var grade: PhotoGrade = .page
    var veil: PhotoVeil = .page
    /// CSS-style framing (background-size width or height, and position); nil = cover.
    var frameWidth: CGFloat? = nil
    var frameHeight: CGFloat? = nil
    var frameOffset: CGSize = .zero

    var body: some View {
        let c = store.community
        ZStack(alignment: .top) {
            BrandBackdrop(c: c)
            if let image {
                Group {
                    if frameWidth != nil || frameHeight != nil {
                        FramedPhoto(name: image, width: frameWidth, height: frameHeight, offset: frameOffset, grade: grade)
                    } else {
                        Photo(name: image, grade: grade)
                    }
                }
                .frame(height: imageHeight)
                .overlay { veilLayers(c) }
                .mask(LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: fadeFrom),
                                             .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom))
            }
            WarmLight()
        }
        .ignoresSafeArea()
    }

    private var fadeFrom: CGFloat { veil == .arrival ? 0.70 : 0.62 }

    @ViewBuilder private func veilLayers(_ c: Community) -> some View {
        let d = c.bg0, p = c.bg1
        switch veil {
        case .page:
            LinearGradient(stops: [.init(color: d.opacity(0.90), location: 0), .init(color: d.opacity(0.62), location: 0.45),
                                   .init(color: d.opacity(0.22), location: 1)], startPoint: .leading, endPoint: .trailing)
            LinearGradient(stops: [.init(color: d.opacity(0.62), location: 0), .init(color: d.opacity(0.12), location: 0.30),
                                   .init(color: d.opacity(0.10), location: 0.60), .init(color: p.opacity(0.92), location: 1)],
                           startPoint: .top, endPoint: .bottom)
        case .arrival:
            // .g-bg::after, bottom to top: an olive wash, the vertical and horizontal veils, the warm glow at the canopy
            // (IRIS's veils are the preview's deep greens; Wave keeps its own page tones and no olive wash)
            let iris = c.isSignature
            let v0 = iris ? Color(red: 8 / 255, green: 24 / 255, blue: 5 / 255) : d
            let v1 = iris ? Color(red: 11 / 255, green: 28 / 255, blue: 7 / 255) : p
            if iris { Color(red: 112 / 255, green: 150 / 255, blue: 60 / 255).opacity(0.28) }
            LinearGradient(stops: [.init(color: v0.opacity(0.80), location: 0), .init(color: v0.opacity(0.30), location: 0.24),
                                   .init(color: v0.opacity(0.05), location: 0.50), .init(color: v1.opacity(0.55), location: 1)],
                           startPoint: .top, endPoint: .bottom)
            LinearGradient(stops: [.init(color: v0.opacity(0.93), location: 0), .init(color: v0.opacity(0.74), location: 0.34),
                                   .init(color: v1.opacity(0.30), location: 0.72), .init(color: v1.opacity(0.14), location: 1)],
                           startPoint: .leading, endPoint: .trailing)
            warmGlow(rx: 0.52, ry: 0.26, x: 0.86, y: 0.44, stop: 0.78)
        case .collection, .lake:
            // bottom to top as in CSS (the first background is drawn on top): vertical, horizontal, then the warm glow
            let lake = veil == .lake
            LinearGradient(stops: [.init(color: d.opacity(lake ? 0.58 : 0.60), location: 0), .init(color: d.opacity(lake ? 0.18 : 0.22), location: 0.34),
                                   .init(color: d.opacity(lake ? 0.08 : 0.10), location: 0.62), .init(color: p.opacity(0.80), location: 1)],
                           startPoint: .top, endPoint: .bottom)
            LinearGradient(stops: [.init(color: d.opacity(lake ? 0.58 : 0.60), location: 0), .init(color: d.opacity(lake ? 0.24 : 0.28), location: 0.55),
                                   .init(color: d.opacity(lake ? 0.08 : 0.10), location: 1)], startPoint: .leading, endPoint: .trailing)
            if lake { warmGlow(rx: 0.60, ry: 0.16, x: 0.64, y: 0.62, stop: 0.78) }
            else { warmGlow(rx: 0.46, ry: 0.20, x: 0.74, y: 0.60, stop: 0.75) }
        }
    }

    /// radial(rx% ry% at x% y%, rgba(214,150,84,.15), transparent stop) over the photo.
    private func warmGlow(rx: CGFloat, ry: CGFloat, x: CGFloat, y: CGFloat, stop: CGFloat) -> some View {
        GeometryReader { geo in
            GlowEllipse(color: warmGlowColor.opacity(0.15), rx: geo.size.width * rx, ry: geo.size.height * ry,
                        center: CGPoint(x: geo.size.width * x, y: geo.size.height * y), stop: stop)
        }
    }
}

// MARK: - Top bar

/// Back chevron (or a leading view), centred sans title, one optional trailing control.
struct TopBar<Leading: View, Trailing: View>: View {
    @Environment(AppStore.self) private var store
    let title: String
    var titleSize: CGFloat = 17
    @ViewBuilder var leading: Leading
    @ViewBuilder var trailing: Trailing

    var body: some View {
        let c = store.community
        ZStack {
            Text(title)
                .font(.system(size: titleSize, weight: .medium))
                .tracking(0.17)
                .foregroundStyle(c.ink2)
                .lineLimit(1)
                .padding(.horizontal, 56)
                .accessibilityAddTraits(.isHeader)
            HStack {
                leading
                Spacer(minLength: 0)
                trailing.frame(minWidth: 44, minHeight: 44)
            }
        }
        .frame(minHeight: 44)
        .padding(.leading, Layout.side - 13)
        .padding(.trailing, Layout.side - 6)
    }
}

extension TopBar where Leading == BackButton {
    init(_ title: String, @ViewBuilder trailing: () -> Trailing) {
        self.title = title; self.leading = BackButton(); self.trailing = trailing()
    }
}
extension TopBar where Leading == BackButton, Trailing == EmptyView {
    init(_ title: String) { self.title = title; self.leading = BackButton(); self.trailing = EmptyView() }
}
extension TopBar where Leading == HomeBackButton, Trailing == EmptyView {
    /// Tab roots: the back chevron returns to Home, as in the mockup.
    init(root title: String, titleSize: CGFloat = 17) {
        self.title = title; self.titleSize = titleSize; self.leading = HomeBackButton(); self.trailing = EmptyView()
    }
}
extension TopBar where Leading == HomeBackButton {
    init(root title: String, titleSize: CGFloat = 17, @ViewBuilder trailing: () -> Trailing) {
        self.title = title; self.titleSize = titleSize; self.leading = HomeBackButton(); self.trailing = trailing()
    }
}

/// Keeps the title centred where there is no back button.
struct NoLeading: View { var body: some View { Color.clear.frame(width: 44, height: 44).accessibilityHidden(true) } }

private struct BackChevron: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        Image(systemName: "chevron.left").font(.system(size: 19, weight: .light))
            .foregroundStyle(store.community.ink)
            .frame(width: 44, height: 44, alignment: .leading)
            .padding(.leading, 12)
            .contentShape(Rectangle())
    }
}

struct BackButton: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        Button { dismiss() } label: { BackChevron() }
            .accessibilityLabel("Back")
    }
}

/// On a tab root, back goes to Home.
struct HomeBackButton: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        Button { Haptics.tap(); store.tab = .home } label: { BackChevron() }
            .accessibilityLabel("Back to Home")
    }
}

/// A plain glyph in the top bar (the mockup's "…" and calendar).
struct NavIcon: View {
    @Environment(AppStore.self) private var store
    let systemName: String
    var size: CGFloat = 22
    var body: some View {
        Image(systemName: systemName)
            .symbolVariant(Theme.iconVariant)
            .font(.system(size: size, weight: Theme.iconWeight))
            .foregroundStyle(Theme.iconsFilled ? store.community.accent : store.community.ink2)
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
            .accessibilityHidden(true)
    }
}

// MARK: - Text

/// UPPERCASE section label, optionally with a trailing action ("Explore ↗").
struct Overline<Trailing: View>: View {
    @Environment(AppStore.self) private var store
    let text: String
    @ViewBuilder var trailing: Trailing
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(text)
                .overlineStyle(store.community)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: Space.s)
            trailing
        }
    }
}
extension Overline where Trailing == EmptyView {
    init(_ text: String) { self.text = text; self.trailing = EmptyView() }
}
extension Overline {
    init(_ text: String, @ViewBuilder trailing: () -> Trailing) { self.text = text; self.trailing = trailing() }
}

/// "Explore ↗" style text action.
struct LinkAction: View {
    @Environment(AppStore.self) private var store
    let title: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 7) {
                Text(title)
                Image(systemName: "arrow.up.right").font(.system(size: 10, weight: .medium))
            }
            .font(.subheadline.weight(.medium))
            .foregroundStyle(store.community.ink2)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
    }
}

// MARK: - Buttons

/// The champagne fill (preview .btn.primary): a soft vertical gradient, a lit top and foot, a dark 1 pt seat ring
/// outside, and a faint champagne glow.
struct ChampagneFill<S: InsettableShape>: View {
    @Environment(AppStore.self) private var store
    let shape: S
    var glow = true
    var body: some View {
        let c = store.community
        let light = Color(red: 1, green: 250 / 255, blue: 236 / 255)
        shape.fill(LinearGradient(stops: [.init(color: c.accent.mix(with: c.accentHi, by: 0.42), location: 0),
                                          .init(color: c.accent, location: 0.55),
                                          .init(color: c.accent.mix(with: c.accentHi, by: 0.12), location: 1)],
                                  startPoint: .top, endPoint: .bottom))
            .overlay(InnerEdge(shape: shape, top: 0.30, color: light, bottom: 0.14, bottomColor: light))
            .background(shape.inset(by: -1).fill(c.bg0.opacity(0.35)))
            .shadow(color: glow ? c.accent.opacity(0.25) : .clear, radius: 12, y: 12)
            .accessibilityHidden(true)
    }
}

/// The outline glass of secondary buttons (preview .btn.secondary): an almost-clear frosted fill and a 1.5 pt light
/// ring that is brightest along the top.
struct ClearGlassFill<S: InsettableShape>: View {
    @Environment(AppStore.self) private var store
    let shape: S
    var body: some View {
        let c = store.community
        ZStack {
            GlassShadow(shape: shape, opacity: 0.7, radius: 13, y: 14, spread: -18)
            shape.fill(.ultraThinMaterial).opacity(0.25)
            shape.fill(LinearGradient(colors: [c.ink.opacity(0.05), c.ink.opacity(0.012)], startPoint: .top, endPoint: .bottom))
            GlassEdge(shape: shape, width: 1.5, gradient: LinearGradient(
                stops: [.init(color: c.ink.opacity(0.50), location: 0), .init(color: c.ink.opacity(0.36), location: 0.4),
                        .init(color: c.ink.opacity(0.33), location: 0.72), .init(color: c.ink.opacity(0.40), location: 1)],
                startPoint: .top, endPoint: .bottom))
        }
        .environment(\.colorScheme, .dark)
        .accessibilityHidden(true)
    }
}

/// Dark translucent fill with a warm hairline (preview .btn.secondary, .chip, .circle).
struct OutlineGlassFill<S: InsettableShape>: View {
    @Environment(AppStore.self) private var store
    let shape: S
    var fill: Double = 0.35
    var stroke: Double = 0.27
    var lineWidth: CGFloat = 1.5
    var body: some View {
        let c = store.community
        ZStack {
            shape.fill(c.bg0.opacity(fill))
            shape.strokeBorder(c.line.opacity(stroke), lineWidth: lineWidth)
        }
        .accessibilityHidden(true)
    }
}

/// Champagne capsule (primary) or outlined dark capsule (secondary). 54 pt high.
struct CapsuleButtonStyle: ButtonStyle {
    @Environment(AppStore.self) private var store
    @Environment(\.isEnabled) private var enabled
    var filled = true
    func makeBody(configuration: Configuration) -> some View {
        let c = store.community
        configuration.label
            .font(.body.weight(filled ? .semibold : .medium))
            .tracking(0.16)
            .lineLimit(2)
            .multilineTextAlignment(.center)
            .foregroundStyle(filled ? c.onAccent : c.ink)
            .padding(.horizontal, Space.l)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background {
                if filled {
                    // disabled: the champagne itself at ~38%, never a grey or taupe slab
                    if enabled { ChampagneFill(shape: Capsule()) } else { Capsule().fill(c.accent.opacity(0.38)) }
                } else {
                    ClearGlassFill(shape: Capsule())
                }
            }
            .opacity(enabled ? (configuration.isPressed ? 0.85 : 1) : (filled ? 1 : 0.4))
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.snappy(duration: 0.18), value: configuration.isPressed)
    }
}
extension ButtonStyle where Self == CapsuleButtonStyle {
    static var primary: CapsuleButtonStyle { CapsuleButtonStyle(filled: true) }
    static var secondary: CapsuleButtonStyle { CapsuleButtonStyle(filled: false) }
}

/// Small capsule ("Join", suggestion chips): solid champagne when selected, outlined dark otherwise.
struct ChipButtonStyle: ButtonStyle {
    @Environment(AppStore.self) private var store
    var selected = false
    func makeBody(configuration: Configuration) -> some View {
        let c = store.community
        configuration.label
            .font(.footnote.weight(selected ? .semibold : .medium))
            .foregroundStyle(selected ? c.onAccent : c.ink)
            .padding(.horizontal, Space.l)
            .frame(minHeight: 34)
            .background {
                if selected { Capsule().fill(c.accent) }
                else { OutlineGlassFill(shape: Capsule(), stroke: 0.24, lineWidth: 1) }
            }
            .opacity(configuration.isPressed ? 0.85 : 1)
            .frame(minHeight: 44)
            .contentShape(Capsule())
    }
}

/// The square "Book" / "Arrange" tag at the end of a space's row.
struct BookTag: View {
    @Environment(AppStore.self) private var store
    let text: String
    var body: some View {
        let c = store.community
        Text(text)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(c.ink2)
            .padding(.horizontal, 14)
            .frame(minWidth: 70, minHeight: 35)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(c.hazeHi))
    }
}

/// Scale-on-press for cards and rows.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .opacity(configuration.isPressed ? 0.9 : 1)
            .animation(.snappy(duration: 0.18), value: configuration.isPressed)
    }
}

/// A round button face (preview .circle): dark translucent disc, warm hairline, an outline glyph in ivory.
/// `lit` is the smaller glass disc used in top bars.
struct IconCircle: View {
    @Environment(AppStore.self) private var store
    let systemName: String
    var size: CGFloat = 43
    var lit = false
    var body: some View {
        let c = store.community
        Image(systemName: systemName)
            .symbolVariant(Theme.iconVariant)
            .font(.system(size: lit ? size * 0.56 : size * 0.44, weight: Theme.iconWeight))
            .foregroundStyle(Theme.iconsFilled ? c.accent : c.ink)
            .frame(width: size, height: size)
            .background {
                if lit {
                    Circle().fill(c.glass.opacity(0.62)).overlay(Circle().strokeBorder(c.line.opacity(0.06), lineWidth: 1))
                } else {
                    OutlineGlassFill(shape: Circle(), fill: 0.28, stroke: 0.17, lineWidth: 1)
                }
            }
            .accessibilityHidden(true)
    }
}

/// 44 pt round button with an SF Symbol (call, message, close).
struct CircleIconButton: View {
    let systemName: String
    let label: String
    var size: CGFloat = 43
    var lit = false
    let action: () -> Void
    var body: some View {
        Button { Haptics.tap(); action() } label: {
            IconCircle(systemName: systemName, size: size, lit: lit)
                .frame(minWidth: 44, minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(label)
    }
}

// MARK: - People and status

/// A person: a softly lit olive disc, a fine champagne ring, champagne Garamond initials (no stock portraits).
/// `halo` adds the Guest Arrival card's wide dark ring.
/// The resident's own photo in a thin champagne ring (her profile picture; the image the client supplied, cropped to the face).
struct ResidentAvatar: View {
    @Environment(AppStore.self) private var store
    var size: CGFloat = 36
    var body: some View {
        Assets.image("resident-portrait").resizable().scaledToFill()
            .frame(width: size, height: size).clipShape(Circle())
            .overlay(Circle().strokeBorder(store.community.accent.opacity(0.45), lineWidth: 1))
            .shadow(color: .black.opacity(0.4), radius: 6, y: 6)
            .accessibilityHidden(true)
    }
}

struct Monogram: View {
    @Environment(AppStore.self) private var store
    let initials: String
    var size: CGFloat = 44
    var halo = false
    var textSize: CGFloat? = nil          // overrides the proportional initials (Home's 43 pt manager disc sets them at 15)
    var body: some View {
        let c = store.community
        Text(initials)
            .font(c.type.display == .bodoni ? Typeface.bodoniDisplay(textSize ?? size * 0.36) : Typeface.garamond(textSize ?? size * 0.4))
            .tracking(size * 0.008)
            .foregroundStyle(c.accentHi)
            .minimumScaleFactor(0.5)
            .frame(width: size, height: size)
            .background(Circle().fill(RadialGradient(colors: [c.glass.mix(with: .white, by: 0.06), c.bg1.mix(with: c.glass, by: 0.4)],
                                                     center: UnitPoint(x: 0.34, y: 0.28), startRadius: 0, endRadius: size * 0.72)))
            .overlay(Circle().strokeBorder(c.accent.opacity(0.38), lineWidth: 1))
            .background {
                if halo {
                    // 0 0 0 12px rgba(42,49,33,.88), 0 0 0 13px ivory .06, 0 14px 26px -6px black .45
                    Circle().fill(c.bg2.mix(with: c.glass, by: 0.45).opacity(0.88)).padding(-12)
                        .overlay(Circle().strokeBorder(c.ink.opacity(0.06), lineWidth: 1).padding(-13))
                        .shadow(color: .black.opacity(0.45), radius: 13, y: 14)
                }
            }
            // flat: the 1 pt ring only, no drop shadow
            .accessibilityHidden(true)
    }
}

/// Tan pill with dark text: "Pending". Champagne for "Approved", terracotta for "Declined".
struct StatusPill: View {
    @Environment(AppStore.self) private var store
    let text: String
    var tone: Color? = nil
    var body: some View {
        let c = store.community
        let isGood = tone == StatusTone.good        // "Approved", "Confirmed": champagne, never mint
        let fill = isGood ? c.accent : (tone ?? c.gold)
        Text(text)
            .font(.caption.weight(.semibold))
            .foregroundStyle(isGood ? c.onAccent : c.onGold)
            .padding(.horizontal, 12)
            .frame(minHeight: 24)
            .background(Capsule().fill(fill))
    }
}

/// Dot + text: "Available", "All systems normal".
struct StatusDot: View {
    @Environment(AppStore.self) private var store
    let text: String
    var color: Color? = nil
    var body: some View {
        let c = store.community
        HStack(spacing: 7) {
            // no green anywhere: "good" is the world's accent (champagne in IRIS, gold in Wave)
            Circle().fill(color == nil || color == StatusTone.good ? c.accent : color!).frame(width: 8, height: 8)
            Text(text).font(.footnote).foregroundStyle(c.ink2)
        }
        .accessibilityElement(children: .combine)
    }
}

/// A person: their photograph when the console has one (`photoUrl`), otherwise the monogram underneath shows.
/// Never a stock or generated face.
struct PersonPhoto: View {
    @Environment(AppStore.self) private var store
    let initials: String
    var photoUrl: String?
    var size: CGFloat = 44
    var halo = false
    var textSize: CGFloat? = nil
    var body: some View {
        let c = store.community
        Monogram(initials: initials, size: size, halo: halo, textSize: textSize)
            .overlay {
                if let url = store.mediaURL(photoUrl) {
                    AsyncImage(url: url, transaction: Transaction(animation: .easeOut(duration: 0.3))) { phase in
                        if let image = phase.image { image.resizable().scaledToFill().transition(.opacity) } else { Color.clear }
                    }
                    .frame(width: size, height: size)
                    .clipShape(Circle())
                    .overlay(Circle().strokeBorder(c.accent.opacity(0.38), lineWidth: 1))
                    .allowsHitTesting(false)
                }
            }
            .accessibilityHidden(true)
    }
}
extension PersonPhoto {
    init(_ p: Person, size: CGFloat = 44, halo: Bool = false, textSize: CGFloat? = nil) {
        self.init(initials: p.monogram, photoUrl: p.photoUrl, size: size, halo: halo, textSize: textSize)
    }
}

/// A photo from the console (completion, the resident's photo, evidence), or the bundled copy when there is one.
struct RemotePhoto: View {
    @Environment(AppStore.self) private var store
    let path: String?
    var asset: String? = nil
    var grade: PhotoGrade = .none
    var fit = false
    var body: some View {
        let c = store.community
        if let asset, Assets.uiImage(asset) != nil {
            if fit { Assets.image(asset).resizable().scaledToFit().photoGrade(grade).accessibilityHidden(true) }
            else { Photo(name: asset, grade: grade) }
        } else {
            Color.clear
                .overlay {
                    AsyncImage(url: store.mediaURL(path), transaction: Transaction(animation: .easeOut(duration: 0.25))) { phase in
                        switch phase {
                        case .success(let image):
                            if fit { image.resizable().scaledToFit().photoGrade(grade) }
                            else { image.resizable().scaledToFill().photoGrade(grade) }
                        case .failure:
                            Image(systemName: "photo").font(.system(size: 22, weight: .ultraLight)).foregroundStyle(c.inkFaint)
                        default:
                            ProgressView().tint(c.inkSoft)
                        }
                    }
                }
                .clipped()
                .accessibilityHidden(true)
        }
    }
}

// MARK: - Selection

/// Separate pills, the selected one champagne (preview .seg). Scrolls sideways if the options don't fit.
struct PillSegment<T: Hashable>: View {
    @Environment(AppStore.self) private var store
    let options: [(T, String)]
    @Binding var selection: T
    var body: some View {
        let c = store.community
        ViewThatFits(in: .horizontal) {
            row(c).fixedSize()
            ScrollView(.horizontal, showsIndicators: false) { row(c) }
        }
    }
    private func row(_ c: Community) -> some View {
        HStack(spacing: 8) {
            ForEach(options, id: \.0) { value, label in
                let on = selection == value
                Button {
                    Haptics.tap()
                    withAnimation(.snappy(duration: 0.25)) { selection = value }
                } label: {
                    Text(label)
                        .font(.caption.weight(on ? .semibold : .medium))
                        .foregroundStyle(on ? c.onAccent : c.mute.mix(with: .black, by: 0.06))
                        .padding(.horizontal, Space.l)
                        .frame(minWidth: 66, minHeight: 28)
                        .background {
                            if on { Capsule().fill(c.accentLo) }
                            else { Capsule().fill(c.bg1.opacity(0.55)).overlay(Capsule().strokeBorder(c.line.opacity(0.16), lineWidth: 1)) }
                        }
                        .frame(minHeight: 44)
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }
}

/// One long glass pill of days, as on the mockup's Sky Island screen; the chevron steps to the next option.
struct DayBar<T: Hashable>: View {
    @Environment(AppStore.self) private var store
    let options: [(T, String)]
    @Binding var selection: T
    var body: some View {
        let c = store.community
        HStack(spacing: 0) {
            ForEach(options, id: \.0) { value, label in
                let on = selection == value
                Button {
                    Haptics.tap()
                    withAnimation(.snappy(duration: 0.25)) { selection = value }
                } label: {
                    Text(label)
                        .font(.footnote.weight(on ? .semibold : .medium))
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .foregroundStyle(on ? c.onAccent : c.mute)
                        .frame(minHeight: 28)
                        .frame(width: on ? 89 : nil)
                        .frame(maxWidth: on ? nil : .infinity)
                        .background { if on { Capsule().fill(c.accentLo) } }
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
            Button {
                guard let i = options.firstIndex(where: { $0.0 == selection }) else { return }
                Haptics.tap()
                withAnimation(.snappy(duration: 0.25)) { selection = options[(i + 1) % options.count].0 }
            } label: { Chevron().padding(.leading, 6).padding(.trailing, 9).frame(minHeight: 44).contentShape(Rectangle()) }
            .buttonStyle(.plain)
            .accessibilityLabel("Next")
        }
        .padding(.horizontal, 4)
        .frame(minHeight: 36)
        .background {
            ZStack {
                GlassShadow(shape: Capsule(), opacity: 0.6, radius: 12, y: 12, spread: -18)
                Capsule().fill(.ultraThinMaterial).opacity(0.3)
                Capsule().fill(c.hazeHi.opacity(0.62))
                GlassEdge(shape: Capsule())
            }
            .environment(\.colorScheme, .dark)
        }
    }
}

/// A slot's radio mark: an outlined ring, champagne with a dot when chosen.
struct RadioMark: View {
    @Environment(AppStore.self) private var store
    let on: Bool
    var body: some View {
        let c = store.community
        ZStack {
            Circle().strokeBorder(on ? c.accent : c.overline.opacity(0.6), lineWidth: 1.5)
            if on { Circle().fill(c.accent).frame(width: 8, height: 8) }
        }
        .frame(width: 20, height: 20)
        .accessibilityHidden(true)
    }
}

// MARK: - Timeline

/// A step on the guest timeline: tan dot for now, an outlined ring for next, joined by a soft line.
struct TimelineStep: View {
    enum State { case done, current, upcoming }
    @Environment(AppStore.self) private var store
    let title: String
    let detail: String?
    let state: State
    var isFirst = false
    var isLast = false
    var body: some View {
        let c = store.community
        let line = c.overline.opacity(0.55)
        HStack(alignment: .top, spacing: 0) {
            VStack(spacing: 4) {
                if isFirst { Capsule().fill(line).frame(width: 2, height: 21) }
                Group {
                    switch state {
                    case .current: Circle().fill(c.gold)
                    case .done: Circle().fill(c.inkSoft)
                    case .upcoming: Circle().strokeBorder(c.overline.opacity(0.75), lineWidth: 1.5)
                    }
                }
                .frame(width: 15, height: 15)
                Capsule().fill(line).frame(width: 2).frame(minHeight: isLast ? 38 : 50, maxHeight: .infinity)
            }
            .frame(width: 50)
            .padding(.top, isFirst ? 0 : 4)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.body.weight(.medium)).foregroundStyle(c.ink)
                if let detail { Text(detail).font(.subheadline).foregroundStyle(c.inkSoft) }
            }
            .padding(.top, (isFirst ? 25 : 4) - 2.5)
            .padding(.leading, 10)
            Spacer(minLength: 0)
        }
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Cards

/// Disclosure chevron, thin, in ivory.
struct Chevron: View {
    @Environment(AppStore.self) private var store
    var size: CGFloat = 14
    var body: some View {
        Image(systemName: "chevron.right").font(.system(size: size, weight: .light))
            .foregroundStyle(Theme.iconsFilled ? store.community.accent : store.community.ink)
            .accessibilityHidden(true)
    }
}

/// Brochure photo with a dark foot, Garamond title, caption and chevron.
struct PhotoCard<Badge: View>: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dynamicTypeSize) private var typeSize
    let image: String
    let title: String
    var subtitle: String? = nil
    var aspect: CGFloat = 16 / 9
    var grade: PhotoGrade = .thumb
    @ViewBuilder var badge: Badge

    var body: some View {
        let c = store.community
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: Space.m) {
                Photo(name: image, grade: grade).aspectRatio(aspect, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.card - 2, style: .continuous))
                caption(c).padding(.horizontal, Space.s).padding(.bottom, Space.s)
            }
            .padding(1)
            .glass()
        } else {
            Photo(name: image, grade: grade)
                .aspectRatio(aspect, contentMode: .fit)
                .overlay(LinearGradient(stops: [.init(color: c.bg0.opacity(0.62), location: 0), .init(color: c.bg0.opacity(0.08), location: 0.62)],
                                        startPoint: .leading, endPoint: .trailing))
                .overlay(LinearGradient(stops: [.init(color: c.bg0.opacity(0.05), location: 0.3), .init(color: c.bg0.opacity(0.72), location: 1)],
                                        startPoint: .top, endPoint: .bottom))
                .overlay(alignment: .bottomLeading) { caption(c).padding(.horizontal, 18).padding(.bottom, 12) }
                .clipShape(RoundedRectangle(cornerRadius: Radius.card - 2, style: .continuous))
        }
    }

    private func caption(_ c: Community) -> some View {
        HStack(alignment: .bottom, spacing: Space.m) {
            VStack(alignment: .leading, spacing: 4) {
                badge
                Text(title).heading(relativeTo: .title2).foregroundStyle(c.ink)
                if let subtitle { Text(subtitle).font(.caption).foregroundStyle(c.ink) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: Space.s)
            Chevron().padding(.bottom, 8).padding(.trailing, 5)
        }
    }
}
extension PhotoCard where Badge == EmptyView {
    init(image: String, title: String, subtitle: String? = nil, aspect: CGFloat = 16 / 9, grade: PhotoGrade = .thumb) {
        self.image = image; self.title = title; self.subtitle = subtitle; self.aspect = aspect; self.grade = grade; self.badge = EmptyView()
    }
}

/// Glass row with a chevron; the building block of lists (preview .lrow).
struct GlassRow<Leading: View>: View {
    @Environment(AppStore.self) private var store
    @ViewBuilder var leading: Leading
    let title: String
    var subtitle: String? = nil
    var chevron = true
    var body: some View {
        let c = store.community
        HStack(spacing: 15) {
            leading
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                if let subtitle { Text(subtitle).font(.caption).foregroundStyle(c.inkSoft) }
            }
            .multilineTextAlignment(.leading)
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            if chevron { Chevron() }
        }
        .padding(.leading, 16).padding(.trailing, 18).padding(.vertical, 12)
        .frame(minHeight: 62)
        .glass(radius: Radius.tile)
    }
}

/// The app's icon: an SF Symbol drawn per Theme.iconsFilled (thin ivory outline, or filled champagne).
/// (The name is historical.)
struct LineIcon: View {
    @Environment(AppStore.self) private var store
    let systemName: String
    var size: CGFloat = 22
    var color: Color? = nil
    /// Hairline outline for large tile icons (only when icons are outlines).
    var thin = false
    var body: some View {
        Image(systemName: systemName)
            .symbolVariant(Theme.iconVariant)
            .font(.system(size: size, weight: Theme.iconsFilled ? .regular : (thin ? .thin : Theme.iconWeight)))
            .foregroundStyle(color ?? Theme.iconColor(store.community))
            .frame(minWidth: size + 6)
            .accessibilityHidden(true)
    }
}

// MARK: - Tab bar

/// The tab bar: flat and docked to the bottom edge (no floating, no glass). Home, Family, then Scan raised half out
/// of the bar in the middle, then Book and Concierge. The same bar for every community, in its colours.
struct DockTabBar: View {
    @Environment(AppStore.self) private var store
    @ScaledMetric(relativeTo: .caption2) private var iconSize: CGFloat = 21
    var onScan: () -> Void

    static let barHeight: CGFloat = 62
    static let scanSize: CGFloat = 60
    static let left: [(Tab, String, String)] = [(.home, "Home", "house"), (.access, "Invite", "person.badge.plus")]
    static let right: [(Tab, String, String)] = [(.events, "Book", "calendar"), (.concierge, "Concierge", "bubble.left")]

    var body: some View {
        let c = store.community
        HStack(spacing: 0) {
            ForEach(Self.left, id: \.0) { item($0) }
            scan
            ForEach(Self.right, id: \.0) { item($0) }
        }
        .padding(.horizontal, 6)
        .frame(height: Self.barHeight)
        .animation(.snappy(duration: 0.2), value: store.tab)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .background(alignment: .top) {
            // a solid bar in the page's own deepest tone, a hairline on top, running under the home indicator
            c.bg0.mix(with: c.bg1, by: 0.5)
                .overlay(alignment: .top) { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1) }
                .ignoresSafeArea(edges: .bottom)
        }
        .environment(\.colorScheme, .dark)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { store.tabBarSpace = $0 + 8 }
    }

    private func item(_ t: (Tab, String, String)) -> some View {
        let (tab, label, icon) = t
        let c = store.community
        let on = store.tab == tab
        return Button {
            if store.tab != tab { Haptics.tap() }
            store.tab = tab
        } label: {
            VStack(spacing: 4) {
                Image(systemName: icon)
                    .symbolVariant(on ? .fill : Theme.iconVariant)
                    .font(.system(size: iconSize, weight: on ? .regular : Theme.iconWeight))
                    .frame(height: iconSize + 2)
                Text(label).font(.caption2.weight(on ? .semibold : .regular)).lineLimit(1).minimumScaleFactor(0.7)
            }
            .foregroundStyle(on ? c.accentHi : c.mute)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(TabPressStyle(glow: c.accent))
        .accessibilityLabel(label)
        .accessibilityAddTraits(on ? .isSelected : [])
        .accessibilityShowsLargeContentViewer { Label(label, systemImage: icon) }
    }

    /// Scan: a champagne disc standing half out of the bar, ringed in the bar's colour so it reads as cut into it.
    private var scan: some View {
        let c = store.community
        let ring = c.bg0.mix(with: c.bg1, by: 0.5)
        return Button { Haptics.tap(); onScan() } label: {
            VStack(spacing: 4) {
                ZStack {
                    Circle().fill(LinearGradient(colors: [c.accentHi, c.accent, c.accentLo], startPoint: .top, endPoint: .bottom))
                    Image(systemName: "qrcode.viewfinder").font(.system(size: 25, weight: .regular)).foregroundStyle(c.onAccent)
                }
                .frame(width: Self.scanSize, height: Self.scanSize)
                .padding(5)
                .background(Circle().fill(ring))
                .overlay(Circle().trim(from: 0.5, to: 1).stroke(c.line.opacity(0.10), lineWidth: 1).padding(0.5))
                .shadow(color: c.accent.opacity(0.28), radius: 14, y: 6)
                .offset(y: -Self.scanSize * 0.42)
                .padding(.bottom, -Self.scanSize * 0.42 - 10)
                Text("Scan").font(.caption2.weight(.semibold)).foregroundStyle(c.accentHi).lineLimit(1)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
            .padding(.bottom, 9)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel("Scan")
        .accessibilityHint("Gates, lifts and amenities")
    }
}

/// Tab press: the icon dips and a soft champagne glow blooms behind it, then springs back.
struct TabPressStyle: ButtonStyle {
    var glow: Color
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.9 : 1, anchor: .top)
            .background(alignment: .top) {
                Ellipse()
                    .fill(RadialGradient(colors: [glow.opacity(0.24), glow.opacity(0)], center: .center, startRadius: 0, endRadius: 24))
                    .frame(width: 48, height: 38).padding(.top, 6)
                    .opacity(configuration.isPressed ? 1 : 0)
                    .scaleEffect(configuration.isPressed ? 1 : 0.6)
            }
            .animation(configuration.isPressed ? .easeOut(duration: 0.08) : .spring(response: 0.35, dampingFraction: 0.6), value: configuration.isPressed)
    }
}

// MARK: - Sheet chrome

/// Sheets share the screen background and a simple header with a close button.
struct SheetHeader: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let title: String
    var closeLabel = "Close"
    var body: some View {
        let c = store.community
        ZStack {
            Text(title).font(.system(size: 17, weight: .medium)).foregroundStyle(c.ink2).lineLimit(1).padding(.horizontal, 60)
            HStack {
                Spacer()
                Button(closeLabel) { dismiss() }
                    .font(.subheadline.weight(.medium)).foregroundStyle(c.accent).frame(minHeight: 44)
            }
        }
        .padding(.horizontal, Layout.side)
        .padding(.top, Space.s)
    }
}

extension View {
    /// Sheets share the page backdrop.
    func themedSheet(_ c: Community) -> some View {
        presentationBackground { ZStack { BrandBackdrop(c: c); WarmLight() } }
            .presentationCornerRadius(28)
            .environment(\.colorScheme, .dark)
    }
}

// MARK: - Swipe back

/// Every pushed screen draws its own back button (the system bar is hidden for the custom TopBar), which also
/// switches off iOS's edge-swipe-back. This restores the swipe on any stack deeper than its root.
extension UINavigationController: @retroactive UIGestureRecognizerDelegate {
    override open func viewDidLoad() {
        super.viewDidLoad()
        interactivePopGestureRecognizer?.delegate = self
    }
    public func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool { viewControllers.count > 1 }
}

/// Small badge over a photo ("Open now", "Fri · 6:30 PM"): dark blurred capsule with a warm hairline.
struct GlassBadgeFill: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        ZStack {
            Capsule().fill(.ultraThinMaterial).opacity(0.5)
            Capsule().fill(c.bg1.opacity(0.66))
            Capsule().strokeBorder(c.line.opacity(0.24), lineWidth: 1)
        }
        .environment(\.colorScheme, .dark)
        .accessibilityHidden(true)
    }
}

// MARK: - Warm light

/// Every alpha of the warm light layer, in one place for tuning (preview .light and #home .mist; taste-reviewed values).
enum LightTuning {
    /// Colour of the corner and side glows (rgb 226, 210, 140).
    static let straw = Color(red: 226 / 255, green: 210 / 255, blue: 140 / 255)
    /// Colour of the foot glow (rgb 200, 180, 120).
    static let footColor = Color(red: 200 / 255, green: 180 / 255, blue: 120 / 255)
    /// Colour of the rays (rgb 236, 214, 150).
    static let rayColor = Color(red: 236 / 255, green: 214 / 255, blue: 150 / 255)
    /// Glow 1: radial(78% 36% at 94% 3%), centre → 48% → edge.
    static let glowCorner: Double = 0.07
    static let glowCornerMid: Double = 0.03
    /// Glow 2: radial(48% 26% at 106% 41%).
    static let glowSide: Double = 0.06
    /// Glow 3: radial(62% 20% at 26% 98%).
    static let glowFoot: Double = 0.03
    /// Rays: alpha at each angle of the fan (degrees clockwise from straight down).
    static let rays: [(angle: Double, alpha: Double)] = [(0, 0), (7, 0), (15, 0.08), (20, 0.022), (25.5, 0.10), (31, 0.025),
                                                         (36, 0.08), (42, 0.02), (47, 0.055), (59, 0), (360, 0)]
    static let rayBlur: CGFloat = 9
    /// Fine warm grain over everything (the tile carries alpha .042·noise − .015); 1 = as rendered.
    static let grain: Double = 1
    /// Home's mist behind the greeting: radial(52% 24% at 78% 27%) rgba(84, 80, 56, .50).
    static let mist: Double = 0.5
    /// …and under the status bar: radial(60% 18% at 55% 4%) rgba(44, 52, 34, .40).
    static let mistTopColor = Color(red: 44 / 255, green: 52 / 255, blue: 34 / 255)
    static let mistTop: Double = 0.40
}

/// The warm light layer (preview .light): late sun through haze from the top right, so the page never reads as a
/// flat green. Three soft straw glows, a blurred fan of rays from just off the top-right corner, and a fine warm grain
/// that also dithers the gradients against banding. Drawn over the page and its photo, under the content.
/// Coordinates are the preview's 393×852 frame, scaled to the screen. Alphas live in LightTuning.
struct WarmLight: View {
    private static let rayStops: [Gradient.Stop] = LightTuning.rays
        .map { .init(color: LightTuning.rayColor.opacity($0.alpha), location: $0.angle / 360) }

    @MainActor private static let grain: UIImage? = {
        guard let ui = Assets.uiImage("warm-grain"), let cg = ui.cgImage else { return nil }
        return UIImage(cgImage: cg, scale: 3, orientation: .up)      // a 540 px tile drawn at 180 pt, as the preview's 180 px tile
    }()

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let sx = w / 393, sy = h / 852
            let straw = LightTuning.straw
            ZStack {
                // (1) glows
                GlowEllipse(stops: [.init(color: straw.opacity(LightTuning.glowCorner), location: 0),
                                    .init(color: straw.opacity(LightTuning.glowCornerMid), location: 0.48),
                                    .init(color: straw.opacity(0), location: 1)],
                            rx: w * 0.78, ry: h * 0.36, center: CGPoint(x: w * 0.94, y: h * 0.03))
                GlowEllipse(stops: [.init(color: straw.opacity(LightTuning.glowSide), location: 0), .init(color: straw.opacity(0), location: 1)],
                            rx: w * 0.48, ry: h * 0.26, center: CGPoint(x: w * 1.06, y: h * 0.41))
                GlowEllipse(stops: [.init(color: LightTuning.footColor.opacity(LightTuning.glowFoot), location: 0),
                                    .init(color: LightTuning.footColor.opacity(0), location: 1)],
                            rx: w * 0.62, ry: h * 0.20, center: CGPoint(x: w * 0.26, y: h * 0.98))
                // (2) rays: a conic fan from (385, −68), 0° pointing down, clockwise; blurred, and faded by distance
                let bw = w + 48, bh = h + 48
                let o = CGPoint(x: 409 * sx, y: -44 * sy)          // the origin in the ray box, which overhangs the screen by 24 pt
                AngularGradient(stops: Self.rayStops, center: UnitPoint(x: o.x / bw, y: o.y / bh),
                                startAngle: .degrees(90), endAngle: .degrees(450))
                    .frame(width: bw, height: bh)
                    .blur(radius: LightTuning.rayBlur)
                    .mask {
                        GlowEllipse(stops: [.init(color: .black, location: 0), .init(color: .black.opacity(0.8), location: 0.3),
                                            .init(color: .black.opacity(0.3), location: 0.6), .init(color: .clear, location: 0.88)],
                                    rx: 511 * sx, ry: 613 * sy, center: o)
                            .frame(width: bw, height: bh)
                    }
                    .position(x: w / 2, y: h / 2)
                // (3) grain
                if let grain = Self.grain {
                    Image(uiImage: grain).resizable(resizingMode: .tile).opacity(LightTuning.grain)
                }
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

// MARK: - Brand mark

/// The IRIS lotus, redrawn from the preview's glyph (35 × 22 grid): a centre petal, two inner petals, two low
/// outer petals. Stroked thin like the mockup, or filled when Theme.iconsFilled is on.
struct LotusMark: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 35, sy = rect.height / 22
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x * sx, y: rect.minY + y * sy) }
        var path = Path()
        // centre petal
        path.move(to: p(17.5, 1.2))
        path.addCurve(to: p(17.5, 15.6), control1: p(21.2, 5.6), control2: p(21.2, 11))
        path.addCurve(to: p(17.5, 1.2), control1: p(13.8, 11), control2: p(13.8, 5.6))
        path.closeSubpath()
        // inner left
        path.move(to: p(11.3, 5.6))
        path.addCurve(to: p(17.5, 15.6), control1: p(14.9, 7.2), control2: p(17, 10.6))
        path.addCurve(to: p(11.3, 5.6), control1: p(13, 14.6), control2: p(10.9, 11.1))
        path.closeSubpath()
        // inner right
        path.move(to: p(23.7, 5.6))
        path.addCurve(to: p(17.5, 15.6), control1: p(20.1, 7.2), control2: p(18, 10.6))
        path.addCurve(to: p(23.7, 5.6), control1: p(22, 14.6), control2: p(24.1, 11.1))
        path.closeSubpath()
        // outer left
        path.move(to: p(1.6, 15.3))
        path.addCurve(to: p(17.5, 17.8), control1: p(6.2, 11.8), control2: p(12.6, 12.6))
        path.addCurve(to: p(1.6, 15.3), control1: p(11.5, 20.4), control2: p(5.6, 19.7))
        path.closeSubpath()
        // outer right
        path.move(to: p(33.4, 15.3))
        path.addCurve(to: p(17.5, 17.8), control1: p(28.8, 11.8), control2: p(22.4, 12.6))
        path.addCurve(to: p(33.4, 15.3), control1: p(23.5, 20.4), control2: p(29.4, 19.7))
        path.closeSubpath()
        return path
    }
}

/// The lotus at a size, in a colour: hairline stroke (or filled, per Theme.iconsFilled).
struct Lotus: View {
    var width: CGFloat = 35
    var height: CGFloat = 22
    var color: Color
    var lineWidth: CGFloat = 1.05
    var body: some View {
        Group {
            if Theme.iconsFilled { LotusMark().fill(color) }
            else { LotusMark().stroke(color, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round)) }
        }
        .frame(width: width, height: height)
        .accessibilityHidden(true)
    }
}
