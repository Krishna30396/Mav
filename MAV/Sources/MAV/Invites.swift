import SwiftUI
import CoreImage.CIFilterBuiltins

// Moment 3: the resident invites a guest from the app; the guest gets a link to an IRIS-styled pass.

/// When the guest is expected. The console labels the window in IST ("Today · 7:00 – 9:00 PM").
enum InviteWindow: String, CaseIterable, Identifiable {
    case soon = "Next 3 hours"
    case evening = "This evening"
    case tomorrowMorning = "Tomorrow morning"
    case tomorrowEvening = "Tomorrow evening"
    var id: String { rawValue }

    /// Options that still make sense now ("This evening" disappears late at night).
    static func available(_ now: Date = .now) -> [InviteWindow] {
        Calendar.current.component(.hour, from: now) < 20 ? allCases : allCases.filter { $0 != .evening }
    }

    func range(_ now: Date = .now) -> (Date, Date) {
        let cal = Calendar.current
        func at(_ dayOffset: Int, _ hour: Int) -> Date {
            let day = cal.date(byAdding: .day, value: dayOffset, to: cal.startOfDay(for: now)) ?? now
            return cal.date(bySettingHour: hour, minute: 0, second: 0, of: day) ?? now
        }
        switch self {
        case .soon: return (now, now.addingTimeInterval(3 * 3600))
        case .evening:
            let start = max(now, at(0, 18)), end = max(at(0, 21), start.addingTimeInterval(2 * 3600))
            return (start, end)
        case .tomorrowMorning: return (at(1, 9), at(1, 12))
        case .tomorrowEvening: return (at(1, 18), at(1, 21))
        }
    }
}

/// Invite a guest: who and when, then the pass with its shareable link.
struct InviteGuestSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var window: InviteWindow = .soon
    @State private var sending = false
    @State private var failed = false
    @State private var created: Invite?

    var body: some View {
        if let created {
            InvitePassView(invite: created, closeLabel: "Done")
        } else {
            form
        }
    }

    private var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var form: some View {
        let c = store.community
        return ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                SheetHeader(title: "Invite a guest", closeLabel: "Cancel").padding(.horizontal, -Layout.side)
                Text("Who's coming?").display(TypeScale.title).foregroundStyle(c.ink)
                TextField("Guest's name", text: $name, prompt: Text("Guest's name").foregroundStyle(c.inkFaint))
                    .textInputAutocapitalization(.words)
                    .textContentType(.name)
                    .submitLabel(.done)
                    .foregroundStyle(c.ink)
                    .padding(.horizontal, Space.l).frame(minHeight: 52)
                    .glass(radius: Radius.m)
                Overline("When")
                PillSegment(options: InviteWindow.available().map { ($0, $0.rawValue) }, selection: $window)
                Text("They'll get a link to their pass. Security at the gate is told before they arrive.")
                    .font(.footnote).foregroundStyle(c.inkSoft).fixedSize(horizontal: false, vertical: true)
                VStack(alignment: .leading, spacing: Space.m) {
                    Button(sending ? "Creating the pass" : (failed ? "Try again" : "Create the pass")) {
                        Task { await create() }
                    }
                    .buttonStyle(.primary)
                    .disabled(trimmed.isEmpty || sending)
                    if failed { NotSentLine() }
                }
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
    }

    private func create() async {
        sending = true; failed = false
        let (start, end) = window.range()
        let inv = await store.createInvite(name: trimmed, start: start, end: end)
        sending = false
        if let inv {
            Haptics.success()
            withAnimation(store.community.motionSpring) { created = inv }
        } else {
            failed = true
            Haptics.alert()
        }
    }
}

/// The guest's pass, as the guest will see it: name, host, window, the code and its QR, and the link to share.
struct InvitePassView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    let invite: Invite
    var closeLabel = "Close"
    @State private var cancelling = false
    @State private var cancelFailed = false

    /// The live copy (status moves on as the guest arrives and is let in).
    private var inv: Invite { store.invites.first { $0.id == invite.id } ?? invite }

    var body: some View {
        let c = store.community
        let first = inv.name.split(separator: " ").first.map(String.init) ?? inv.name
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                SheetHeader(title: "Guest pass", closeLabel: closeLabel).padding(.horizontal, -Layout.side)
                StackedDisplay(lines: inv.status == "invited" ? ["\(first)", "is invited."] : ["\(first)'s", "visit"],
                               size: TypeScale.title, color: c.ink)
                pass
                if let url = inv.shareURL, ["invited", "arrived"].contains(inv.status) {
                    VStack(spacing: Space.m) {
                        // WhatsApp first: it opens with the invitation written and the pass link in it; she picks the guest
                        Button { openURL(Self.whatsApp(shareMessage + "\n" + url.absoluteString)) } label: {
                            Label("Send on WhatsApp", systemImage: "paperplane.fill")
                        }
                        .buttonStyle(.primary)
                        ShareLink(item: url, subject: Text("Your pass to \(c.fullName)"), message: Text(shareMessage)) {
                            Label("Other ways to send", systemImage: "square.and.arrow.up")
                        }
                        .buttonStyle(.secondary)
                    }
                }
                if inv.status == "invited" {
                    VStack(alignment: .leading, spacing: Space.m) {
                        Button(cancelling ? "Cancelling" : "Cancel the invitation") {
                            Task {
                                cancelling = true; cancelFailed = false
                                let ok = await store.cancelInvite(inv)
                                cancelling = false
                                if ok { dismiss() } else { cancelFailed = true }
                            }
                        }
                        .buttonStyle(.secondary)
                        .disabled(cancelling)
                        if cancelFailed { NotSentLine() }
                    }
                }
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
    }

    /// wa.me opens WhatsApp with the text ready (or WhatsApp Web where the app isn't installed).
    static func whatsApp(_ text: String) -> URL {
        var u = URLComponents(string: "https://wa.me/")!
        u.queryItems = [URLQueryItem(name: "text", value: text)]
        return u.url!
    }

    private var shareMessage: String {
        "You're invited to \(store.community.fullName), \(inv.hostHome ?? store.homeLabel), \(inv.windowLabel). Show this pass at the gate."
    }

    private var pass: some View {
        let c = store.community
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 14) {
                Monogram(initials: inv.name.initials, size: 52)
                VStack(alignment: .leading, spacing: 3) {
                    Text(inv.name).heading(relativeTo: .title3).foregroundStyle(c.ink)
                    Text("Guest of \(inv.host ?? store.residentName)").font(.caption).foregroundStyle(c.inkSoft)
                }
                .layoutPriority(1)
                Spacer(minLength: Space.s)
                StatusPill(text: inv.statusText, tone: tone)
            }
            .padding(Space.l)
            divider
            fact("When", inv.windowLabel)
            divider
            fact("Where", "\(c.fullName) · \(inv.hostHome ?? store.homeLabel)")
            if let code = inv.codeDisplay {
                divider
                fact("Pass", code, mono: true)
            }
            if let url = inv.url, let qr = QRCode.image(url, dark: c.bgHex, light: c.inkHex) {
                divider
                Image(uiImage: qr)
                    .interpolation(.none)
                    .resizable()
                    .scaledToFit()
                    .frame(width: 168, height: 168)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, Space.xl)
                    .accessibilityLabel("Pass QR code")
            }
        }
        .glass(radius: Radius.xl)
    }

    private var tone: Color? {
        switch inv.status {
        case "approved": StatusTone.good
        case "declined", "cancelled", "expired": StatusTone.bad
        default: nil
        }
    }

    private var divider: some View { Rectangle().fill(store.community.line.opacity(0.10)).frame(height: 1) }

    private func fact(_ k: String, _ v: String, mono: Bool = false) -> some View {
        let c = store.community
        return HStack(alignment: .firstTextBaseline, spacing: Space.m) {
            Text(k).font(.caption).foregroundStyle(c.inkSoft).frame(width: 64, alignment: .leading)
            Text(v).font(mono ? .body.weight(.medium).monospaced() : .subheadline).tracking(mono ? 2 : 0).foregroundStyle(c.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, Space.l).padding(.vertical, 13)
        .accessibilityElement(children: .combine)
    }
}

/// A guest on the Access list: monogram, name, window, state.
struct InviteRow: View {
    @Environment(AppStore.self) private var store
    let invite: Invite
    var body: some View {
        let c = store.community
        HStack(spacing: 14) {
            Monogram(initials: invite.name.initials, size: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(invite.name).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                Text(invite.windowLabel).font(.caption).foregroundStyle(c.inkSoft)
            }
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            // the state in a plain word, right-aligned (no pill)
            Text(invite.statusText).font(.footnote).foregroundStyle(c.inkSoft).lineLimit(1)
        }
        .padding(.leading, 4).padding(.trailing, 2).padding(.vertical, 11)
        .frame(minHeight: 62)
        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// The pass's QR (it encodes the same link the console's pass page encodes), in the community's colours.
enum QRCode {
    @MainActor private static var cache: [String: UIImage] = [:]

    @MainActor static func image(_ text: String, dark: String, light: String) -> UIImage? {
        let key = "\(text)|\(dark)|\(light)"
        if let hit = cache[key] { return hit }
        let gen = CIFilter.qrCodeGenerator()
        gen.message = Data(text.utf8)
        gen.correctionLevel = "M"
        guard let code = gen.outputImage else { return nil }
        let tint = CIFilter.falseColor()
        tint.inputImage = code
        tint.color0 = ciColor(dark)
        tint.color1 = ciColor(light)
        guard let coloured = tint.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)),
              let cg = CIContext().createCGImage(coloured, from: coloured.extent) else { return nil }
        let ui = UIImage(cgImage: cg)
        cache[key] = ui
        return ui
    }

    private static func ciColor(_ hex: String) -> CIColor {
        var v: UInt64 = 0
        Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&v)
        return CIColor(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255)
    }
}
