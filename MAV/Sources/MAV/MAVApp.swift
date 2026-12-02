import SwiftUI

@main
struct MAVApp: App {
    @State private var store = AppStore()
    @Environment(\.scenePhase) private var phase
    @State private var bgTask: UIBackgroundTaskIdentifier = .invalid

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(store.community.accent)
                .preferredColorScheme(store.community.forcedScheme)
                .task { Notifier.shared.setUp(); store.startPolling() }
        }
        .onChange(of: phase) { _, p in
            // Keep listening for ~30 s after the phone is locked, so a gate event
            // fired from the console in that window still reaches the lock screen.
            if p == .background {
                bgTask = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(bgTask) }
            } else if p == .active, bgTask != .invalid {
                UIApplication.shared.endBackgroundTask(bgTask); bgTask = .invalid
            }
        }
    }
}

enum Tab: Hashable { case home, manager, myHome, promises }

struct RootView: View {
    @Environment(AppStore.self) private var store
    @State private var tab: Tab = .home

    var body: some View {
        ZStack {
            if store.signedIn {
                TabView(selection: $tab) {
                    HomeView(tab: $tab)
                        .tabItem { Label("Home", systemImage: "house") }.tag(Tab.home)
                    ManagerChatView()
                        .tabItem { Label(store.community.deskTitle, systemImage: "bubble.left.and.text.bubble.right") }
                        .tag(Tab.manager)
                    MyHomeView()
                        .tabItem { Label("My home", systemImage: "cube.transparent") }.tag(Tab.myHome)
                    PromiseLedgerView()
                        .tabItem { Label("Promises", systemImage: "checkmark.seal") }.tag(Tab.promises)
                }
                .overlay(alignment: .top) { GuestBanner() }
                // build the 3D flat in the background now, so "Walk through your home" opens instantly
                .task { if store.community.tier == "Signature" { Flat3D.shared.preload() } }
                .transition(.opacity)
            } else {
                SignInView().transition(.opacity)
            }
        }
        .animation(store.community.motionSpring, value: store.signedIn)
        .id(store.community.id)          // a different world redraws everything
        .transition(.opacity)
    }
}
