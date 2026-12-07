import SwiftUI
import MAVShared

@main
struct MAVApp: App {
    @State private var store = AppStore()
    @Environment(\.scenePhase) private var phase
    @State private var bgTask: UIBackgroundTaskIdentifier = .invalid
    @State private var showLoader = true                  // the MAV loader: at launch and on every return to the app
    @State private var wasAway = false

    init() { Typeface.register() }       // bundled display serif, before the first view draws

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(store.community.accent)
                .preferredColorScheme(.dark)              // the app is always the dark "forest night" world
                .task { Notifier.shared.setUp(); store.startPolling() }
                .overlay { if showLoader { MAVLoader { showLoader = false } } }
                // Let in / Decline on the lock-screen Live Activity open MAV with mav://guest?id=…&allow=…
                .onOpenURL { url in
                    if let spot = QRSpot.parse(url.absoluteString) { store.openSpot = spot; return }
                    guard let (id, allow) = GuestLink.parse(url) else { return }
                    store.tab = .access
                    Task { await store.decideGuest(id: id, allow: allow) }
                }
        }
        .onChange(of: phase) { _, p in
            // Keep listening for ~30 s after the phone is locked, so a gate event
            // fired from the console in that window still reaches the lock screen.
            if p == .background {
                wasAway = true
                bgTask = UIApplication.shared.beginBackgroundTask {
                    // the grace period is over: the live-updates loop stops until the app is back
                    store.stopPolling()
                    UIApplication.shared.endBackgroundTask(bgTask)
                    bgTask = .invalid
                }
            } else if p == .active {
                if wasAway { wasAway = false; showLoader = true }
                if bgTask != .invalid { UIApplication.shared.endBackgroundTask(bgTask); bgTask = .invalid }
                if !store.isPolling { store.startPolling() }
            }
        }
    }
}

enum Tab: Hashable { case home, access, concierge, events, more }

struct RootView: View {
    @Environment(AppStore.self) private var store
    @State private var showScan = false

    var body: some View {
        @Bindable var store = store
        ZStack {
            if store.signedIn {
                // System tab bar hidden; our flat bar is docked at the bottom (Scan opens a sheet, not a tab).
                TabView(selection: $store.tab) {
                    HomeView().tag(Tab.home).toolbar(.hidden, for: .tabBar)
                    AccessView().tag(Tab.access).toolbar(.hidden, for: .tabBar)
                    ManagerChatView().tag(Tab.concierge).toolbar(.hidden, for: .tabBar)
                    AmenitiesView().tag(Tab.events).toolbar(.hidden, for: .tabBar)
                    ServicesView().tag(Tab.more).toolbar(.hidden, for: .tabBar)
                }
                .overlay(alignment: .bottom) {
                    if !store.tabBarHidden && store.tab != .concierge {     // Concierge is a full-screen chat (back returns Home)
                        DockTabBar(onScan: { showScan = true })
                            .ignoresSafeArea(.keyboard)
                            .transition(.move(edge: .bottom).combined(with: .opacity))
                    }
                }
                .sheet(isPresented: $showScan) { ScanSheet().themedSheet(store.community) }
                .sheet(item: $store.openSpot) { s in QRReportView(spot: s).themedSheet(store.community) }
                .sheet(item: $store.lastBooked) { b in BookedSheet(confirmation: b).themedSheet(store.community).presentationDetents([.medium]) }
                .overlay(alignment: .top) { if store.tab != .access && !store.tabBarHidden { GuestBanner() } }   // not over the full-screen 3D
                // web .tabbar: slides down and fades over .35 s cubic-bezier(.2,.8,.2,1)
                .animation(.timingCurve(0.2, 0.8, 0.2, 1, duration: 0.35), value: store.tabBarHidden || store.tab == .concierge)
                // build the 3D flat in the background now, so the residence opens instantly
                .task { if store.community.isSignature && !Flat3D.paused { Flat3D.shared.preload() } }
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
