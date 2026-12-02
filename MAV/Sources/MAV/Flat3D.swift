import SwiftUI
import WebKit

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
    static let background = UIColor(red: 0xf4 / 255, green: 0xf1 / 255, blue: 0xec / 255, alpha: 1)

    @Published private(set) var ready = false
    /// A fixture tapped inside the 3D view and sent with "Report a problem".
    @Published var reported: Fixture?

    let webView: WKWebView
    private var started = false
    private var onScreen = false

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

    /// Move the live view into a container on screen.
    func show(in container: UIView) {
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
        Flat3D.shared.hide()
    }
}

/// Full-screen 3D home: orbit, walk through, Day / Evening, tap a fitting to report it.
struct Flat3DScreen: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var host = Flat3D.shared
    @State private var report: Fixture?

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color(Flat3D.background).ignoresSafeArea()
            Flat3DView()
                .ignoresSafeArea()
                .opacity(host.ready ? 1 : 0)
            if !host.ready {
                VStack(spacing: Space.m) {
                    ProgressView()
                    Text("Preparing your home").font(.footnote).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .transition(.opacity)
            }
            Button { dismiss() } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 15, weight: .semibold))
                    .frame(width: 40, height: 40)
                    .background(.regularMaterial, in: Circle())
            }
            .tint(.primary)
            .padding(.leading, 14)
            .padding(.top, 6)
            .accessibilityLabel("Close 3D home")
        }
        .animation(.easeOut(duration: 0.35), value: host.ready)
        .onAppear { host.preload() }
        .onChange(of: host.reported) { _, f in if let f { report = f; host.reported = nil } }
        .sheet(item: $report) { f in
            ReportSheet(fixture: f) {}
                .environment(store)
                .presentationDetents([.medium, .large])
        }
        .statusBarHidden(false)
    }
}

/// The card on "My home": a still of the flat that opens the live 3D view.
struct Home3DCard: View {
    @Environment(AppStore.self) private var store
    let c: Community
    @State private var open = false

    var body: some View {
        Button { Haptics.tap(); open = true } label: {
            ZStack(alignment: .bottomLeading) {
                Assets.image("flat3d-poster")
                    .resizable()
                    .scaledToFill()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .clipped()
                LinearGradient(colors: [.clear, .black.opacity(0.55)], startPoint: .center, endPoint: .bottom)
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Walk through your home").font(.headline)
                        Text("Tap any light or fitting to report it").font(.caption).opacity(0.85)
                    }
                    Spacer()
                    Image(systemName: "cube.transparent")
                        .font(.title3.weight(.semibold))
                        .frame(width: 44, height: 44)
                        .background(c.accent, in: Circle())
                }
                .foregroundStyle(.white)
                .padding(Space.m)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Walk through your home in 3D")
        .fullScreenCover(isPresented: $open) { Flat3DScreen().environment(store) }
    }
}
