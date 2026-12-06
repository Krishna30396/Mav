import SwiftUI

/// The opening screen, matched to the web twin's mav-loader.js: the deep forest ground of the brand, and the MAV
/// wordmark written in softly, one stroke after another, held a moment, then the app appears beneath it.
/// About two and a half seconds, no tap needed.
struct MAVLoader: View {
    var onFinish: () -> Void

    @State private var written = 0.0
    @State private var leaving = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            ZStack {
                WordmarkLight.ground
                // the faintest warmth behind the name (as on the app icon)
                RadialGradient(colors: [Color(red: 60 / 255, green: 58 / 255, blue: 40 / 255).opacity(0.22), .clear],
                               center: .center, startRadius: 0, endRadius: w * 0.75)
                    .position(x: w / 2, y: h * 0.47)
                MAVWordmark(width: min(w * 0.52, 220), written: written)
                    .scaleEffect(leaving && !reduceMotion ? 1.03 : 1)
                    .position(x: w / 2, y: h * 0.47)
            }
            .opacity(leaving ? 0 : 1)
        }
        .ignoresSafeArea()
        .task { await run() }
    }

    private func sleep(_ s: Double) async { try? await Task.sleep(for: .seconds(s)) }

    private func run() async {
        await sleep(0.15)
        withAnimation(reduceMotion ? .easeOut(duration: 0.5) : .easeInOut(duration: 1.5)) { written = 1 }
        await sleep(1.5 + 0.6)
        withAnimation(.easeIn(duration: 0.5)) { leaving = true }
        await sleep(0.52)
        onFinish()
    }
}
