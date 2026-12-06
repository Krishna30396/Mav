import SwiftUI

/// The MAV wordmark, drawn from the same polygons as brand/make_wordmark.py (the app icon and the web twin use
/// that script's output), so every surface shows exactly the same letters: thin capitals, an A with no crossbar,
/// the down-right strokes thick and the up-right strokes hairline, in soft champagne light.
struct MAVWordmarkShape: Shape {
    /// The eight strokes, in design units (word 781 × 206). Order = the order they are "written" in.
    private static let raw: [[(CGFloat, CGFloat)]] = [
        // M
        [(0, 9), (11, 9), (11, 206), (0, 206)],
        [(0, 9), (33, 9), (142, 140), (134, 150)],
        [(131, 146), (250, 9), (262, 9), (137, 152)],
        [(249, 9), (274, 9), (274, 206), (249, 206)],
        // A
        [(321, 206), (332, 206), (459, 15), (454, 6)],
        [(452, 6), (460, 6), (567, 206), (533, 206)],
        // V
        [(542, 9), (575, 9), (671, 202), (661, 206)],
        [(661, 198), (770, 9), (781, 9), (670, 206)],
    ]
    static let strokes: [[CGPoint]] = raw.map { $0.map { CGPoint(x: $0.0, y: $0.1) } }
    static let size = CGSize(width: 781, height: 206)
    static var aspect: CGFloat { size.width / size.height }

    /// Draw only these strokes (nil = all of them).
    var only: Range<Int>? = nil

    func path(in rect: CGRect) -> Path {
        let s = min(rect.width / Self.size.width, rect.height / Self.size.height)
        let ox = rect.minX + (rect.width - Self.size.width * s) / 2
        let oy = rect.minY + (rect.height - Self.size.height * s) / 2
        var p = Path()
        for (i, poly) in Self.strokes.enumerated() where only?.contains(i) ?? true {
            p.addLines(poly.map { CGPoint(x: ox + $0.x * s, y: oy + $0.y * s) })
            p.closeSubpath()
        }
        return p
    }
}

/// The wordmark's light: pale champagne at the top, warm bronze at the foot (brand/make_wordmark.py STOPS).
enum WordmarkLight {
    static let gradient = LinearGradient(
        stops: [.init(color: Color(red: 238 / 255, green: 222 / 255, blue: 198 / 255), location: 0),
                .init(color: Color(red: 218 / 255, green: 196 / 255, blue: 162 / 255), location: 0.55),
                .init(color: Color(red: 186 / 255, green: 156 / 255, blue: 118 / 255), location: 1)],
        startPoint: UnitPoint(x: 0, y: 0), endPoint: UnitPoint(x: 0.18, y: 1))
    /// The deep forest ground the mark sits on (the icon and the opening screen).
    static let groundTop = Color(red: 0x14 / 255, green: 0x1C / 255, blue: 0x10 / 255)
    static let groundBottom = Color(red: 0x0A / 255, green: 0x11 / 255, blue: 0x08 / 255)
    static var ground: LinearGradient { LinearGradient(colors: [groundTop, groundBottom], startPoint: .top, endPoint: .bottom) }
}

/// The wordmark at a given width. `written` (0…1) reveals the strokes one after another, each fading in softly,
/// as if the name were being written; leave it at 1 for a still mark.
struct MAVWordmark: View, Animatable {
    var width: CGFloat = 160
    var written: Double = 1
    // so withAnimation { written = 1 } writes the strokes in over time instead of jumping
    var animatableData: Double { get { written } set { written = newValue } }

    var body: some View {
        let n = MAVWordmarkShape.strokes.count
        ZStack {
            ForEach(0..<n, id: \.self) { i in
                // each stroke takes a 1/3-wide window of the timeline, overlapping its neighbours
                let start = Double(i) / Double(n) * 0.72
                let t = min(1, max(0, (written - start) / 0.28))
                // one gradient across the whole word, shown through each stroke
                Rectangle().fill(WordmarkLight.gradient)
                    .mask(MAVWordmarkShape(only: i..<(i + 1)))
                    .opacity(t)
                    .blur(radius: (1 - t) * 3)
            }
        }
        .frame(width: width, height: width / MAVWordmarkShape.aspect)
        .accessibilityElement()
        .accessibilityLabel("MAV")
    }
}
