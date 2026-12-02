import SwiftUI

struct Promise: Identifiable {
    let id: String
    let title: String
    let scope: String          // "Your home" / "Tower 2" / "Community"
    let detail: String
    let evidence: String       // what proves it
    let signedBy: String
    let date: String
    let image: String?
}

/// Moment 5: every brochure commitment, with status, evidence and sign-off.
/// SAMPLE DATA. The real list comes from Raghava (DPR §14.2), agreed before go-live.
enum Ledger {
    static func items(for c: Community) -> [Promise] {
        if c.id == "wave" {
            return [
                .init(id: "w1", title: "Sky Bridge on the 19th floor", scope: "Community", detail: "Linking the towers, open to all residents.", evidence: "Completion certificate and site photographs", signedBy: "Project Director", date: "14 Oct 2026", image: "wave-towers-hero"),
                .init(id: "w2", title: "Rooftop pool and café", scope: "Community", detail: "Pool, deck and poolside café on the clubhouse roof.", evidence: "Commissioning report", signedBy: "MEP Lead", date: "2 Nov 2026", image: "wave-rooftop"),
                .init(id: "w3", title: "3 BHK, 1,660 sq ft carpet as sold", scope: "Your home", detail: "Measured at handover against the agreement.", evidence: "Measurement sheet, owner-signed", signedBy: "Handover Engineer", date: "20 Nov 2026", image: nil),
            ]
        }
        return [
            .init(id: "p1", title: "Sky Island linking all three towers", scope: "Community", detail: "Landscaped level with water garden, forest walk and social pods.", evidence: "Occupancy certificate and site photographs", signedBy: "Project Director", date: "12 Oct 2026", image: "iris-sky-island-water-garden"),
            .init(id: "p2", title: "Four homes per floor", scope: "Tower 2", detail: "On each of the 45 floors.", evidence: "As-built floor plates", signedBy: "Chief Architect", date: "30 Sep 2026", image: "iris-towers-dusk"),
            .init(id: "p3", title: "Double-height arrival lobby", scope: "Tower 2", detail: "Concierge desk and lounge at the ground floor.", evidence: "Photographs and snag closure", signedBy: "Interiors Lead", date: "18 Oct 2026", image: "iris-tower-lobby"),
            .init(id: "p4", title: "Air-conditioning in every room", scope: "Your home", detail: "Units commissioned and tested in all rooms of 3201.", evidence: "Commissioning sheet, owner-signed", signedBy: "MEP Lead", date: "21 Nov 2026", image: nil),
            .init(id: "p5", title: "Specified flooring and fittings", scope: "Your home", detail: "Flooring, sanitaryware and fittings match the specification schedule.", evidence: "Specification checklist with brand and model numbers", signedBy: "Handover Engineer", date: "21 Nov 2026", image: nil),
            .init(id: "p6", title: "100% power backup", scope: "Community", detail: "Backup for homes and common areas.", evidence: "DG load-test report", signedBy: "Facility Head", date: "5 Nov 2026", image: nil),
        ]
    }
}

struct PromiseLedgerView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var scope = "All"
    private let scopes = ["All", "Your home", "Tower", "Community"]
    var c: Community { store.community }
    var items: [Promise] { Ledger.items(for: c).filter { scope == "All" || $0.scope == scope || (scope == "Tower" && $0.scope.hasPrefix("Tower")) } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    let all = Ledger.items(for: c)
                    Text("\(all.count) of \(all.count) delivered").displayFont(22, c, weight: .medium).foregroundStyle(c.ink)
                    scopePicker
                    ForEach(items) { p in
                        NavigationLink { PromiseDetail(promise: p) } label: { PromiseRow(promise: p, c: c) }
                            .buttonStyle(PressStyle())
                    }
                }
                .padding(Space.l)
            }
            .background(c.background)
            .navigationTitle("Promises")
        }
    }

    /// Four segments truncate at accessibility text sizes, so fall back to a menu there.
    @ViewBuilder private var scopePicker: some View {
        if typeSize.isAccessibilitySize {
            Picker("Scope", selection: $scope) { ForEach(scopes, id: \.self) { Text($0) } }
                .pickerStyle(.menu)
        } else {
            Picker("Scope", selection: $scope) { ForEach(scopes, id: \.self) { Text($0) } }
                .pickerStyle(.segmented)
        }
    }
}

struct PromiseRow: View {
    let promise: Promise; let c: Community
    var body: some View {
        HStack(spacing: Space.m) {
            Image(systemName: "checkmark.circle.fill").font(.title3).foregroundStyle(StatusTone.good)
                .accessibilityLabel("Delivered")
            VStack(alignment: .leading, spacing: 2) {
                Text(promise.title).font(.subheadline.weight(.semibold)).foregroundStyle(c.ink).multilineTextAlignment(.leading)
                Text("\(promise.scope) · \(promise.date)").font(.caption).foregroundStyle(c.inkSoft)
            }
            .layoutPriority(1)
            Spacer(minLength: Space.s)
            Image(systemName: "chevron.right").font(.caption).foregroundStyle(c.inkSoft)
        }
        .padding(Space.l).card(c)
    }
}

struct PromiseDetail: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dynamicTypeSize) private var typeSize
    let promise: Promise
    @State private var asked = false
    var c: Community { store.community }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                if let img = promise.image {
                    Assets.image(img).resizable().scaledToFill().frame(height: 220).frame(maxWidth: .infinity).clipped()
                        .clipShape(RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
                }
                Label("Delivered", systemImage: "checkmark.seal.fill")
                    .font(.subheadline.bold()).foregroundStyle(StatusTone.good)
                Text(promise.title).displayFont(28, c).foregroundStyle(c.ink)
                Text(promise.detail).foregroundStyle(c.inkSoft)

                VStack(alignment: .leading, spacing: 0) {
                    row("Scope", promise.scope)
                    Divider()
                    row("Evidence", promise.evidence)
                    Divider()
                    row("Signed off by", promise.signedBy)
                    Divider()
                    row("Date", promise.date)
                }
                .card(c)

                Button {
                    asked = true; Haptics.tap()
                    Task { await store.send("I have a question about the promise: \(promise.title).") }
                } label: {
                    Label(asked ? "Sent to \(c.manager.short)" : "Ask about this", systemImage: "questionmark.bubble")
                        .frame(maxWidth: .infinity, minHeight: 44).padding(.vertical, Space.s)
                        .background(c.accentSoft, in: Capsule()).foregroundStyle(c.ink)
                }
                .disabled(asked)
            }
            .padding(Space.l)
        }
        .background(c.background)
        .navigationBarTitleDisplayMode(.inline)
    }

    /// Key and value side by side; stacked at accessibility text sizes.
    private func row(_ k: String, _ v: String) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Space.xs))
            : AnyLayout(HStackLayout(alignment: .top, spacing: Space.m))
        return layout {
            Text(k).font(.subheadline).foregroundStyle(c.inkSoft)
                .frame(minWidth: typeSize.isAccessibilitySize ? nil : 110, alignment: .leading)
            Text(v).font(.subheadline).foregroundStyle(c.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(Space.l)
    }
}
