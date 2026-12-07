import SwiftUI
import VisionKit

/// One of Home's four actions (preview/home-v3.html .tile): icon at the top, title and a short line at the foot.
/// `lit` is the champagne tile (Scan).
struct HomeTile: View {
    @Environment(AppStore.self) private var store
    let icon: String
    let title: String
    let detail: String
    var lit = false
    let action: () -> Void

    var body: some View {
        let c = store.community
        Button { Haptics.tap(); action() } label: {
            VStack(alignment: .leading, spacing: 0) {
                // the same icon scale as the More tiles (36 pt hairline in a 40 pt box)
                LineIcon(systemName: icon, size: 36, color: lit ? c.onAccent : nil, thin: true)
                    .frame(width: 40, height: 40, alignment: .leading)
                Spacer(minLength: 12)
                Text(title).font(.subheadline.weight(.medium)).foregroundStyle(lit ? c.onAccent : c.ink).lineLimit(1).minimumScaleFactor(0.8)
                Text(detail).font(.caption).foregroundStyle(lit ? c.onAccent.opacity(0.72) : c.inkSoft).lineLimit(1)
                    .minimumScaleFactor(0.85).padding(.top, 2)
            }
            .padding(15)
            .frame(maxWidth: .infinity, minHeight: 112, maxHeight: .infinity, alignment: .leading)
            .background {
                if lit { RoundedRectangle(cornerRadius: Radius.tile, style: .continuous).fill(c.accent) }
            }
            .modifier(TileGlass(on: !lit))
            .contentShape(RoundedRectangle(cornerRadius: Radius.tile, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel("\(title). \(detail)")
    }
}

private struct TileGlass: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        if on { content.glass(radius: Radius.tile) } else { content }
    }
}

/// Scan any IRIS code placed around the building (lifts, the clubhouse, amenities). Uses the system's live scanner;
/// what the code opens is decided by the console (for the POC it shows what was read and passes it to the manager).
struct ScanSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var code: String?

    var body: some View {
        if let code, let spot = QRSpot.parse(code) {
            QRReportView(spot: spot).presentationDetents([.large])   // a sign in a lift or on a floor: report straight from it
        } else {
            scanner
        }
    }

    private var scanner: some View {
        let c = store.community
        return VStack(spacing: 18) {
            Text("Scan a code").heading(relativeTo: .headline).foregroundStyle(c.ink).padding(.top, 24)
            Group {
                if DataScannerViewController.isSupported && DataScannerViewController.isAvailable {
                    QRScanner { found in if code == nil { Haptics.success(); code = found } }
                } else {
                    VStack(spacing: 8) {
                        Image(systemName: "qrcode.viewfinder").font(.system(size: 44, weight: .ultraLight)).foregroundStyle(c.accent)
                        Text("The camera isn't available here.").font(.footnote).foregroundStyle(c.inkSoft)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .frame(height: 320)
            .clipShape(RoundedRectangle(cornerRadius: Radius.lg, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Radius.lg, style: .continuous).strokeBorder(c.line.opacity(0.16)))
            if let code {
                Text(code).font(.footnote).foregroundStyle(c.ink2).lineLimit(2).multilineTextAlignment(.center)
                Button("Send to \(c.manager.short)") {
                    Task { await store.send("I scanned this code: \(code)") }
                    store.tab = .concierge
                    dismiss()
                }
                .buttonStyle(.primary)
            } else {
                Text("Point your camera at any \(c.name) code.").font(.footnote).foregroundStyle(c.inkSoft)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, Layout.side)
        .presentationDetents([.large])
    }
}

private struct QRScanner: UIViewControllerRepresentable {
    let onCode: (String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let vc = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.qr])],
                                           qualityLevel: .balanced, isHighlightingEnabled: true)
        vc.delegate = context.coordinator
        try? vc.startScanning()
        return vc
    }
    func updateUIViewController(_ vc: DataScannerViewController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(onCode: onCode) }

    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        let onCode: (String) -> Void
        init(onCode: @escaping (String) -> Void) { self.onCode = onCode }
        func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
            for item in addedItems {
                if case .barcode(let b) = item, let s = b.payloadStringValue { onCode(s); return }
            }
        }
    }
}
