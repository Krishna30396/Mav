import SwiftUI
import WebKit
import UIKit.UIGestureRecognizerSubclass

// MARK: - The 3D flat (three.js viewer bundled in Resources/Flat3D)
//
// The viewer is loaded once, in the background, right after sign-in: it is parked behind the app's UI so
// WebKit runs it at full speed, then paused. Opening "Walk through your home" just moves that same live
// view on screen, so it appears instantly with everything already built, compiled and on the GPU.

/// Serves the bundled viewer over a private scheme, so ES modules and fetch() work offline from the app.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let root: URL? = Bundle.module.url(forResource: "Flat3D", withExtension: nil, subdirectory: "Resources")?.standardizedFileURL
    private let queue = DispatchQueue(label: "mav.flat3d.files", qos: .userInitiated, attributes: .concurrent)
    private var stopped = Set<ObjectIdentifier>()     // main thread only

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let root = Self.root else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        let file = root.appendingPathComponent(String(url.path.drop(while: { $0 == "/" }))).standardizedFileURL
        guard file.path.hasPrefix(root.path) else { task.didFailWithError(URLError(.noPermissionsToReadFile)); return }
        let id = ObjectIdentifier(task)
        queue.async {
            let data = try? Data(contentsOf: file, options: .mappedIfSafe)
            DispatchQueue.main.async {
                if self.stopped.remove(id) != nil { return }
                guard let data else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
                let headers = ["Content-Type": Self.mime(file.pathExtension), "Content-Length": "\(data.count)", "Access-Control-Allow-Origin": "*"]
                task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
                task.didReceive(data)
                task.didFinish()
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { stopped.insert(ObjectIdentifier(task)) }

    static func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "gltf": return "model/gltf+json"
        case "glb": return "model/gltf-binary"
        case "jpg", "jpeg": return "image/jpeg"
        case "png": return "image/png"
        case "webp": return "image/webp"
        case "ttf": return "font/ttf"
        default: return "application/octet-stream"
        }
    }
}

/// Breaks the retain cycle between WKUserContentController and its handler.
private final class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
}

@MainActor
final class Flat3D: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let shared = Flat3D()
    /// The 3D home is on hold (client, 6 Dec 2026): nothing loads it and nothing links to it. Set false to bring it back.
    static let paused = true
    static let background = UIColor(red: 0x15 / 255, green: 0x1D / 255, blue: 0x16 / 255, alpha: 1)   // matches the viewer's evening backdrop

    @Published private(set) var ready = false
    /// A fixture tapped inside the 3D view and sent with "Report a problem".
    @Published var reported: Fixture?

    let webView: WKWebView
    private var started = false
    private var onScreen = false
    private var pendingJS: [(js: String, done: (() -> Void)?)] = []

    /// Run script in the viewer once it is ready (queued until then); `done` runs on the main actor after it ran.
    func run(_ js: String, done: (() -> Void)? = nil) {
        if ready { evaluate(js, done) } else { pendingJS.append((js, done)) }
    }

    private func evaluate(_ js: String, _ done: (() -> Void)?) {
        webView.evaluateJavaScript(js) { _, _ in
            guard let done else { return }
            MainActor.assumeIsolated { done() }
        }
    }

    /// Plan view (2D, with room specs) or the dollhouse (3D).
    func setMode(_ m: Flat3DMode) {
        run("(function(){var b=document.querySelector('#top');if(!b)return;if((b.getAttribute('aria-pressed')==='true')!==\(m == .plan))b.click();})()")
    }

    override init() {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: "mav3d")
        let wv = WKWebView(frame: UIScreen.main.bounds, configuration: cfg)
        wv.isOpaque = true
        wv.backgroundColor = Self.background
        wv.scrollView.backgroundColor = Self.background
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.bounces = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView = wv
        super.init()
        cfg.userContentController.add(WeakScriptHandler(self), name: "mav")
        wv.navigationDelegate = self
    }

    /// Start building the flat in the background (call once the resident is signed in).
    func preload() {
        guard !started else { return }
        started = true
        park()
        webView.load(URLRequest(url: URL(string: "mav3d://flat/web/index.html?app=1")!))
    }

    /// Keep the view in the window, behind everything, while it is not on screen.
    func park() {
        guard !onScreen else { return }
        guard let win = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
            .flatMap(\.windows).first(where: \.isKeyWindow) else {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in self?.park() }
            return
        }
        webView.removeFromSuperview()
        webView.frame = win.bounds
        win.insertSubview(webView, at: 0)
        setRunning(false)
    }

    /// Containers that currently want the view, latest last (weak: a dismantled container drops out).
    private var claimants: [WeakContainer] = []
    private struct WeakContainer { weak var view: UIView? }

    /// Move the live view into a container on screen.
    func show(in container: UIView) {
        claimants.removeAll { $0.view == nil || $0.view === container }
        claimants.append(WeakContainer(view: container))
        onScreen = true
        if webView.superview !== container {
            webView.removeFromSuperview()
            webView.frame = container.bounds
            container.addSubview(webView)
        }
        setRunning(true)
    }

    func hide() {
        onScreen = false
        park()
    }

    /// Park the view only if it is still in `container`: another on-screen container (the full-screen walk-through,
    /// or the compact hero again) may already have taken it, and must keep it.
    /// If another container still wants it (e.g. the hero while the walk-through fades out), it goes there instead.
    func release(_ container: UIView) {
        claimants.removeAll { $0.view == nil || $0.view === container }
        guard webView.superview === container else { return }
        if let next = claimants.last?.view, next.window != nil { show(in: next) } else { hide() }
    }

    private func setRunning(_ on: Bool) {
        guard ready else { return }
        webView.evaluateJavaScript("window.__mav && window.__mav.pause(\(on ? "false" : "true"))", completionHandler: nil)
    }

    // MARK: messages from the viewer
    nonisolated func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        MainActor.assumeIsolated {
            guard let body = m.body as? [String: Any], let type = body["type"] as? String else { return }
            let fx = body["fixture"] as? [String: Any]
            switch type {
            case "ready":
                ready = true
                setRunning(onScreen)
                let queued = pendingJS
                pendingJS.removeAll()
                queued.forEach { evaluate($0.js, $0.done) }
            case "report":
                guard let fx else { return }
                Haptics.tap()
                reported = Fixture(id: fx["id"] as? String ?? "fixture",
                                   name: fx["name"] as? String ?? "Fitting",
                                   room: fx["room"] as? String ?? "Home",
                                   category: fx["category"] as? String ?? "General",
                                   issues: (fx["issues"] as? [String]).flatMap { $0.isEmpty ? nil : $0 } ?? ["Not working"])
            default: break
            }
        }
    }

    // If iOS ever reclaims the web content process, rebuild quietly.
    nonisolated func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        MainActor.assumeIsolated {
            ready = false
            webView.reload()
        }
    }
}

/// Hosts the shared live 3D view.
struct Flat3DView: UIViewRepresentable {
    func makeUIView(context: Context) -> UIView {
        let v = UIView()
        v.backgroundColor = Flat3D.background
        return v
    }
    func updateUIView(_ v: UIView, context: Context) {
        Flat3D.shared.show(in: v)
    }
    static func dismantleUIView(_ v: UIView, coordinator: ()) {
        Flat3D.shared.release(v)
    }
}

/// A place on screen for the shared live 3D view: My Residence's compact hero, or its full-screen walk-through.
/// Only an `active` slot holds the view; an inactive one hands it back (parked and paused) if it still has it.
struct Flat3DSlot: UIViewRepresentable {
    var active: Bool
    /// The hero sits inside the page's ScrollView: a drag or pinch that starts on it turns the flat, never scrolls the page.
    var holdsPageScroll = false
    /// The resident's first touch on the 3D (fades the "Drag to turn" hint).
    var onTouch: (() -> Void)? = nil

    func makeUIView(context: Context) -> Flat3DHostView { Flat3DHostView(holdsPageScroll: holdsPageScroll) }

    func updateUIView(_ v: Flat3DHostView, context: Context) {
        v.onTouch = onTouch
        if active { Flat3D.shared.show(in: v) } else { Flat3D.shared.release(v) }
    }

    static func dismantleUIView(_ v: Flat3DHostView, coordinator: ()) {
        Flat3D.shared.release(v)
    }
}

/// Hosts the live view. A touch that starts here is claimed at once by `TouchClaim`, which the enclosing scroll view's
/// pan gesture is made to wait on: the claim begins on touch-down, so the pan fails and the page stays put, while the
/// claim itself cancels and delays nothing, so WKWebView's own touch handling (three.js orbit and pinch) runs as usual.
/// Touches that start anywhere else on the page never reach the claim, so the page scrolls normally there.
final class Flat3DHostView: UIView, UIGestureRecognizerDelegate {
    var onTouch: (() -> Void)?
    private let holdsPageScroll: Bool
    private let claim = TouchClaim()
    private weak var heldPan: UIPanGestureRecognizer?

    init(holdsPageScroll: Bool) {
        self.holdsPageScroll = holdsPageScroll
        super.init(frame: .zero)
        backgroundColor = Flat3D.background
        clipsToBounds = true
        claim.addTarget(self, action: #selector(claimed(_:)))
        claim.delegate = self
        addGestureRecognizer(claim)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard holdsPageScroll, window != nil else { return }
        var v = superview
        while let s = v {
            if let scroll = s as? UIScrollView {
                if heldPan !== scroll.panGestureRecognizer {
                    scroll.panGestureRecognizer.require(toFail: claim)
                    heldPan = scroll.panGestureRecognizer
                }
                return
            }
            v = s.superview
        }
    }

    @objc private func claimed(_ g: UIGestureRecognizer) {
        if g.state == .began { onTouch?() }
    }

    // never compete with the web view's own recognizers
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
}

/// Begins on touch-down and lasts until the last finger lifts; observes only (cancels, delays and blocks nothing).
final class TouchClaim: UIGestureRecognizer {
    override init(target: Any?, action: Selector?) {
        super.init(target: target, action: action)
        cancelsTouchesInView = false
        delaysTouchesBegan = false
        delaysTouchesEnded = false
    }
    convenience init() { self.init(target: nil, action: nil) }

    private var live = 0

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        live += touches.count
        state = state == .possible ? .began : .changed
    }
    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
        if state == .began || state == .changed { state = .changed }
    }
    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
        live -= touches.count
        if live <= 0 { state = .ended }
    }
    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
        live -= touches.count
        if live <= 0 { state = .cancelled }
    }
    override func reset() {
        super.reset()
        live = 0
    }
}

enum Flat3DMode: String, Identifiable, Hashable { case orbit, plan; var id: String { rawValue } }

/// Full-screen 3D home: orbit, cinematic tour, specs, plan view, tap a fitting to report it.
struct Flat3DScreen: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var host = Flat3D.shared
    var mode: Flat3DMode = .orbit
    /// A request was sent from here: the 3D home closes so the resident sees its card on My Residence.
    var onSent: () -> Void = {}
    @State private var report: Fixture?
    @State private var sent = false

    var body: some View {
        let c = store.community
        ZStack(alignment: .topLeading) {
            Color(Flat3D.background).ignoresSafeArea()
            Flat3DView()
                .ignoresSafeArea()
                .opacity(host.ready ? 1 : 0)
            if !host.ready {
                VStack(spacing: Space.l) {
                    ProgressView().tint(c.accent)
                    Text("Preparing your home").heading().foregroundStyle(c.ink)
                    Text("Lighting every room for the evening").font(.caption).foregroundStyle(c.inkSoft)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .transition(.opacity)
            }
            CircleIconButton(systemName: "xmark", label: "Close 3D home") { dismiss() }
                .background(Circle().fill(.ultraThinMaterial))
                .environment(\.colorScheme, .dark)
                .padding(.leading, 14)
                .padding(.top, 6)
        }
        .animation(.easeOut(duration: 0.35), value: host.ready)
        .onAppear { host.preload(); host.setMode(mode) }
        .onChange(of: host.reported) { _, f in if let f { report = f; host.reported = nil } }
        .sheet(item: $report, onDismiss: {
            guard sent else { return }
            sent = false
            onSent()
            dismiss()
        }) { f in
            ReportSheet(fixture: f) { sent = true }
                .environment(store)
                .themedSheet(c)
                .presentationDetents([.medium, .large])
        }
        .preferredColorScheme(.dark)
    }
}
