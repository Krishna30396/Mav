import SwiftUI
import LocalAuthentication

/// Moment 1: first open. Passkey + Face ID, no password. The app already knows who
/// the owner is (linked to their home in the MAV registry before handover).
struct SignInView: View {
    @Environment(AppStore.self) private var store
    @State private var stage = 0          // 0 = sign in, 1 = welcome, 2 = manager intro
    @State private var authError: String?
    @ScaledMetric(relativeTo: .largeTitle) private var logoHeight: CGFloat = 44

    var c: Community { store.community }

    var body: some View {
        GeometryReader { geo in
            // Content sits at the bottom; at large text sizes it scrolls instead of clipping.
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    Spacer(minLength: 0)
                    if stage == 0 { signIn } else if stage == 1 { welcome } else { managerIntro }
                }
                .padding(Space.xl)
                .padding(.bottom, Space.l)
                .frame(maxWidth: .infinity, minHeight: geo.size.height, alignment: .bottomLeading)
                .foregroundStyle(.white)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .background {
            Assets.image(c.heroImage)
                .resizable().scaledToFill()
                .overlay(LinearGradient(colors: [.black.opacity(0.15), .black.opacity(0.55), .black.opacity(0.92)],
                                        startPoint: .top, endPoint: .bottom))
                .ignoresSafeArea()
        }
        .animation(c.motionSpring, value: stage)
    }

    private var brandMark: some View {
        Group {
            if let logo = c.logoImage {
                Assets.image(logo).resizable().scaledToFit().frame(height: logoHeight)
            } else {
                Text(c.name).displayFont(40, c, weight: .semibold)
            }
        }
        .accessibilityLabel(c.fullName)
    }

    private var signIn: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            brandMark
            Text("Welcome home").displayFont(34, c)
            Text("\(c.home)\n\(c.place)")
                .font(.subheadline).foregroundStyle(.white.opacity(0.75))
            Button {
                Task { await authenticate() }
            } label: {
                Label("Continue with passkey", systemImage: "person.badge.key.fill")
                    .font(.headline).frame(maxWidth: .infinity, minHeight: 44).padding(.vertical, Space.s)
                    .background(c.accent, in: Capsule())
                    .foregroundStyle(.white)
            }
            .padding(.top, Space.s)
            if let authError { Text(authError).font(.footnote).foregroundStyle(.white.opacity(0.8)) }
        }
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            brandMark
            Text("\(Greeting.now),\n\(store.firstName)").displayFont(40, c)
        }
        .transition(.opacity.combined(with: .scale(scale: 0.98)))
        .task {
            try? await Task.sleep(for: .seconds(1.8))
            stage = 2
        }
    }

    private var managerIntro: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            HStack(spacing: Space.m) {
                Avatar(initials: c.manager.initials, community: c, size: 56)
                VStack(alignment: .leading) {
                    Text(c.manager.name).font(.headline)
                    Text(c.manager.role).font(.subheadline).foregroundStyle(.white.opacity(0.7))
                }
            }
            Text(c.manager.intro).font(.body).foregroundStyle(.white.opacity(0.9))
                .padding(Space.l)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
            Button {
                Haptics.success()
                store.signedIn = true
            } label: {
                Text("Take me home").font(.headline).frame(maxWidth: .infinity, minHeight: 44).padding(.vertical, Space.s)
                    .background(.white, in: Capsule()).foregroundStyle(.black)
            }
        }
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    private func authenticate() async {
        let ctx = LAContext()
        var err: NSError?
        if ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) {
            do {
                let ok = try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Sign in to \(c.name)")
                if ok { Haptics.success(); stage = 1 }
            } catch { authError = "Sign-in cancelled" }
        } else {
            stage = 1   // simulator / no biometrics: continue for the demo
        }
    }
}

struct Avatar: View {
    let initials: String
    let community: Community
    var size: CGFloat = 40
    var body: some View {
        Text(initials)
            .font(.system(size: size * 0.38, weight: .semibold, design: community.displayDesign))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(community.accent.gradient, in: Circle())
    }
}
