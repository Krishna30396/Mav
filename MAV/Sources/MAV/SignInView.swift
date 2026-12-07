import SwiftUI
import LocalAuthentication

/// Moment 1: first open. Phone number, then the passkey with Face ID; no password. The app already knows who the
/// owner is (linked to their home in the MAV registry before handover), so the number finds the home.
/// Real passkeys (ASAuthorizationPlatformPublicKeyCredentialProvider) need a paid Apple account and an associated
/// domain; until then Face ID through LocalAuthentication stands in for the passkey ceremony.
///
/// Layout (web twin preview/app.html #signin): a brochure photo fills the top, "MAV · a word" over it, then the
/// words, the control and one quiet link below, left-aligned. The towers from afar for the number; the lobby once
/// the home is found; then a short "You're in." before Home (Home says the greeting, so no "welcome" here).
struct SignInView: View {
    @Environment(AppStore.self) private var store
    @State private var stage = 0          // 0 = phone number, 1 = home found (Face ID), 2 = you're in
    @State private var phone = ""
    @State private var authError: String?
    @State private var showHelp = false
    @FocusState private var phoneFocused: Bool

    var c: Community { store.community }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                Group {
                    switch stage {
                    case 0: step(photo: "brochure-towers-dusk", over: c.name, height: geo.size.height) { numberStep }
                    case 1: step(photo: "brochure-grand-lobby", over: "Arriving", height: geo.size.height) { foundStep }
                    default: done.frame(minHeight: geo.size.height)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: geo.size.height, alignment: .top)
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .ignoresSafeArea(edges: .top)
        }
        .background { WordmarkLight.ground.ignoresSafeArea() }
        .animation(c.motionSpring, value: stage)
        .sheet(isPresented: $showHelp) { help }
    }

    // MARK: the shared frame: photo, overline, then the step

    private func step<Content: View>(photo: String, over: String, height: CGFloat, @ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topLeading) {
                // the photo fills a screen-wide box; it must not set the column's width (the wide lobby photo
                // pushed "Open with Face ID" and "Not you?" off the right edge)
                Color.clear.frame(maxWidth: .infinity).frame(height: max(300, height * 0.46))
                    .overlay { Assets.image(photo).resizable().scaledToFill() }
                    .clipped()
                    .saturation(0.8).brightness(-0.12).contrast(1.06)
                    .overlay { Rectangle().fill(Color(red: 40.0 / 255, green: 32.0 / 255, blue: 18.0 / 255, opacity: 0.18)).blendMode(BlendMode.multiply) }
                    .overlay(LinearGradient(colors: [Color.black.opacity(0.55), .clear], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.3)))
                    .clipped()
                    // dissolves into the ground: no edge where the photo stops
                    .mask(LinearGradient(stops: [.init(color: .black, location: 0.5), .init(color: Color.black.opacity(0.4), location: 0.78),
                                                 .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom))
                HStack(spacing: 10) {
                    MAVWordmark(width: 44)
                    Text("·").foregroundStyle(Color.white.opacity(0.6))
                    Text(over).font(.caption2.weight(.medium)).tracking(2.4).textCase(.uppercase)
                        .foregroundStyle(Color(red: 240 / 255, green: 232 / 255, blue: 218 / 255).opacity(0.92))
                }
                .shadow(color: .black.opacity(0.45), radius: 4, y: 1)
                .padding(.leading, Layout.side + 6).padding(.top, 62)
                .accessibilityElement(children: .combine).accessibilityLabel("MAV, \(over)")
            }
            content()
                .padding(.horizontal, Layout.side + 6)
                .padding(.top, 26).padding(.bottom, 44)
        }
        .transition(.opacity)
    }

    private func heading(_ lines: [String]) -> some View {
        StackedDisplay(lines: lines, size: 38, lineHeight: 40, color: c.displayInk)
    }

    private func quietLink(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(title) { Haptics.tap(); action() }
            .font(.subheadline).foregroundStyle(c.ink.opacity(0.6))
            .frame(maxWidth: .infinity, minHeight: 44)
            .padding(.top, 14)
    }

    // MARK: 1. the phone number

    private var digits: String { phone.filter(\.isNumber) }
    private var numberReady: Bool { digits.count >= 10 }

    private var numberStep: some View {
        VStack(alignment: .leading, spacing: 0) {
            heading(["Let's get you", "home."])
            Text("Use the mobile number registered with your home.").font(.subheadline).foregroundStyle(c.ink2)
                .padding(.top, 12)
            HStack(spacing: Space.m) {
                Text("+91").font(.body.weight(.medium)).foregroundStyle(c.ink2)
                Rectangle().fill(c.line.opacity(0.18)).frame(width: 1, height: 22).accessibilityHidden(true)
                TextField("Mobile number", text: $phone, prompt: Text("Mobile number").foregroundStyle(c.ink.opacity(0.55)))
                    .keyboardType(.phonePad)
                    .textContentType(.telephoneNumber)
                    .focused($phoneFocused)
                    .font(.body.monospacedDigit())
                    .foregroundStyle(c.ink)
                    .onChange(of: phone) { _, v in
                        let d = String(v.filter(\.isNumber).prefix(10))
                        let pretty = d.count > 5 ? "\(d.prefix(5)) \(d.dropFirst(5))" : d
                        if pretty != v { phone = pretty }
                    }
            }
            .padding(.horizontal, 2).frame(minHeight: 54)
            .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(phoneFocused ? 0.45 : 0.24)).frame(height: 1) }
            .animation(.easeOut(duration: 0.25), value: phoneFocused)
            .padding(.top, 28)
            Button("Continue") {
                Haptics.tap()
                phoneFocused = false
                stage = 1
            }
            .buttonStyle(.primary)
            .disabled(!numberReady)
            .opacity(numberReady ? 1 : 0.45)
            .animation(.easeOut(duration: 0.3), value: numberReady)
            .padding(.top, 24)
            quietLink("Need a hand? Talk to the concierge") { showHelp = true }
        }
    }

    private var help: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            Text("The concierge").heading(relativeTo: .headline).foregroundStyle(c.ink)
            Text("Someone is at the desk around the clock and can help you sign in.").font(.subheadline).foregroundStyle(c.ink2)
            Button("Call the concierge") { showHelp = false }.buttonStyle(.primary)
        }
        .padding(Layout.side + 4)
        .presentationDetents([.height(240)])
    }

    // MARK: 2. the home is found → Face ID

    private var foundStep: some View {
        VStack(alignment: .leading, spacing: 0) {
            // nothing personal yet: her name appears only on Home
            heading(["Your home is", "ready."])
            Text(store.homeLabel).font(.subheadline).foregroundStyle(c.ink2).padding(.top, 12)
            // her own number, masked, so "Not you?" makes sense
            Text("+91 ••••• •\(String(digits.suffix(4)))").font(.footnote.monospacedDigit()).foregroundStyle(c.ink.opacity(0.55))
                .padding(.top, 6)
            Button { Task { await authenticate() } } label: {
                Label("Open with Face ID", systemImage: "faceid")
            }
            .buttonStyle(.primary)
            .padding(.top, 28)
            if let authError { Text(authError).font(.caption).foregroundStyle(c.inkSoft).padding(.top, 10) }
            quietLink("Not you? Use another number") { authError = nil; phone = ""; stage = 0 }
        }
    }

    // MARK: 3. "You're in." — the check draws, a short line fills, then Home

    @State private var drawn = false

    private var done: some View {
        VStack(spacing: 0) {
            ZStack {
                Circle().trim(from: 0, to: drawn ? 1 : 0).stroke(c.accent.opacity(0.6), lineWidth: 0.9).rotationEffect(.degrees(-90))
                CheckShape().trim(from: 0, to: drawn ? 1 : 0)
                    .stroke(c.accent.opacity(0.85), style: StrokeStyle(lineWidth: 1.3, lineCap: .round, lineJoin: .round))
                    .animation(.timingCurve(0.4, 0, 0.2, 1, duration: 0.45).delay(0.45), value: drawn)
            }
            .frame(width: 48, height: 48)
            .animation(.timingCurve(0.4, 0, 0.2, 1, duration: 0.7), value: drawn)
            StackedDisplay(lines: ["You're in."], size: 38, lineHeight: 40, color: c.displayInk, alignment: .center)
                .padding(.top, 22)
            Text("Opening \(store.homeLabel)").font(.subheadline).foregroundStyle(c.inkSoft).padding(.top, 8)
            ZStack(alignment: .leading) {
                Rectangle().fill(c.line.opacity(0.14))
                Rectangle().fill(c.accent.opacity(0.7)).scaleEffect(x: drawn ? 1 : 0, anchor: .leading)
                    .animation(.timingCurve(0.4, 0, 0.2, 1, duration: 1.3).delay(0.3), value: drawn)
            }
            .frame(width: 64, height: 1)
            .padding(.top, 26)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .combine)
        .transition(.opacity)
        .task {
            drawn = true
            Haptics.success()
            try? await Task.sleep(for: .seconds(1.7))
            // every sign-in ends with the Residence Manager introducing themselves on Home (the onboarding)
            UserDefaults.standard.removeObject(forKey: "managerIntroSeen.\(c.id)")
            store.signedIn = true
        }
    }

    private func authenticate() async {
        let ctx = LAContext()
        ctx.localizedFallbackTitle = "Use passcode"
        var err: NSError?
        if ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) {
            do {
                let ok = try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Open your home in MAV")
                if ok { stage = 2 }
            } catch { authError = "No rush. Try again when you're ready." }
        } else {
            stage = 2   // simulator / no passcode set: continue for the demo
        }
    }
}

/// The check inside the confirmation circle (48 pt box).
private struct CheckShape: Shape {
    func path(in rect: CGRect) -> Path {
        let s = rect.width / 64
        var p = Path()
        p.move(to: CGPoint(x: 20 * s, y: 33 * s))
        p.addLine(to: CGPoint(x: 28.5 * s, y: 41 * s))
        p.addLine(to: CGPoint(x: 44 * s, y: 24 * s))
        return p
    }
}
