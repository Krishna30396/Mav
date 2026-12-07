import SwiftUI
import PhotosUI

/// A QR code fixed in a common area (a lift, a floor). It carries only the spot id: mav://report?spot=IRIS-T1-LIFT-A&community=iris.
/// The console holds where each spot is; the app knows the names too, so the screen can say where you are before sending.
struct QRSpot: Identifiable, Equatable {
    let id: String
    let kind: String
    let place: String
    let short: String

    static let known: [String: QRSpot] = [
        "IRIS-T1-LIFT-A": QRSpot(id: "IRIS-T1-LIFT-A", kind: "Lift", place: "Tower 1 · Passenger lift A", short: "Lift A, Tower 1"),
        "IRIS-T1-F12": QRSpot(id: "IRIS-T1-F12", kind: "Floor", place: "Tower 1 · Floor 12 · Lift lobby and corridor", short: "Floor 12, Tower 1"),
    ]

    /// mav://report?spot=… (from the scanner, or from the iPhone Camera opening MAV).
    static func parse(_ text: String) -> QRSpot? {
        guard let u = URLComponents(string: text), u.scheme == "mav", u.host == "report",
              let id = u.queryItems?.first(where: { $0.name == "spot" })?.value?.uppercased() else { return nil }
        return known[id] ?? QRSpot(id: id, kind: "Common area", place: id, short: id)
    }
}

/// Report something where the code is: what's wrong in a few words, a photo if it helps, then Send.
struct QRReportView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let spot: QRSpot
    @State private var text = ""
    @State private var pick: PhotosPickerItem?
    @State private var photo: UIImage?
    @State private var sending = false
    @State private var sent = false
    @State private var failed = false
    @FocusState private var typing: Bool

    var body: some View {
        let c = store.community
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                SheetHeader(title: "Report", closeLabel: sent ? "Done" : "Cancel").padding(.horizontal, -Layout.side)
                HStack(spacing: 14) {
                    ZStack {
                        Circle().fill(c.accent.opacity(0.16))
                        Image(systemName: spot.kind == "Lift" ? "arrow.up.arrow.down" : "building.2").font(.system(size: 20, weight: .light)).foregroundStyle(c.accent)
                    }
                    .frame(width: 48, height: 48)
                    VStack(alignment: .leading, spacing: 3) {
                        Text("You're at").overlineStyle(c, size: 10)
                        Text(spot.short).heading(relativeTo: .title3).foregroundStyle(c.ink)
                        Text(spot.place).font(.caption).foregroundStyle(c.inkSoft)
                    }
                }
                if sent { done } else { form }
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task { if let d = try? await item.loadTransferable(type: Data.self) { photo = UIImage(data: d) } }
        }
    }

    @ViewBuilder private var form: some View {
        let c = store.community
        VStack(alignment: .leading, spacing: Space.s) {
            Text("What's wrong?").font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
            TextField(spot.kind == "Lift" ? "e.g. The lift stops between floors" : "e.g. A light is out near the lift", text: $text, axis: .vertical)
                .lineLimit(3...6)
                .focused($typing)
                .font(.body).foregroundStyle(c.ink)
                .padding(Space.l)
                .glass(radius: Radius.tile)
        }
        if let photo {
            ZStack(alignment: .topTrailing) {
                Image(uiImage: photo).resizable().scaledToFill()
                    .frame(maxWidth: .infinity).frame(height: 190)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.tile, style: .continuous))
                CircleIconButton(systemName: "xmark", label: "Remove photo", size: 34) { self.photo = nil; pick = nil }.padding(10)
            }
        } else {
            PhotosPicker(selection: $pick, matching: .images) {
                HStack(spacing: 12) {
                    LineIcon(systemName: "camera", size: 22).frame(width: 26)
                    Text("Add a photo").font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                    Spacer()
                    Text("Optional").font(.caption).foregroundStyle(c.inkSoft)
                }
                .padding(.horizontal, Space.l).frame(minHeight: 56)
                .glass(radius: Radius.tile)
            }
            .buttonStyle(PressStyle())
        }
        Text("\(c.manager.shortAtStart) and the building team see who sent it and exactly where.")
            .font(.caption).foregroundStyle(c.inkSoft)
        Button(sending ? "Sending" : "Send report") { Task { await send() } }
            .buttonStyle(.primary)
            .disabled(sending || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        if failed { NotSentLine() }
    }

    private var done: some View {
        let c = store.community
        return VStack(alignment: .leading, spacing: Space.l) {
            HStack(spacing: 12) {
                Image(systemName: "checkmark.circle.fill").font(.system(size: 26)).foregroundStyle(StatusTone.good)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Reported").heading(relativeTo: .headline).foregroundStyle(c.ink)
                    Text("\(c.manager.shortAtStart) has it, with where it is. You'll see each step in Concierge.")
                        .font(.caption).foregroundStyle(c.inkSoft).fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(Space.l).frame(maxWidth: .infinity, alignment: .leading)
            .glass(radius: Radius.tile)
            Button("Follow it in Concierge") { store.tab = .concierge; dismiss() }.buttonStyle(.primary)
        }
    }

    private func send() async {
        typing = false; sending = true; failed = false
        var url: String?
        if let photo, let jpeg = photo.jpegData(compressionQuality: 0.8) {
            url = await store.uploadPhoto(jpeg, kind: "ticket")
        }
        let ok = await store.reportAtSpot(spot, text: text, photoUrl: url)
        sending = false
        if ok { Haptics.success(); withAnimation(store.community.motionSpring) { sent = true } } else { failed = true; Haptics.alert() }
    }
}
