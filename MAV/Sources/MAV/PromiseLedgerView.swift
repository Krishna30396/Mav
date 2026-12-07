import SwiftUI
import QuickLook

/// Moment 5: the Promise Ledger. Every brochure commitment for the home, the tower and the community, grouped by
/// category, each with its delivered status, its evidence (photographs and sample certificates) and the resident's
/// queries. The list comes from the console (`promises`); the fallback below keeps the screen whole offline.
/// SAMPLE DATA. The real list comes from Raghava (DPR §14.2), agreed before go-live.
enum Ledger {
    static func fallback(for c: Community) -> [LedgerItem] {
        func item(_ id: String, _ cat: String, _ label: String, _ title: String, _ detail: String, _ on: String, _ by: String,
                  _ summary: String, _ hero: String?) -> LedgerItem {
            LedgerItem(id: id, category: cat, categoryLabel: label, title: title, detail: detail, status: "delivered",
                       deliveredOn: on, signedOffBy: by, evidenceSummary: summary, heroAsset: hero,
                       evidence: hero.map { [Evidence(id: "\(id)-photo", type: "photo", title: title, asset: $0)] } ?? [])
        }
        if c.id == "wave" {
            return [
                item("w3", "Your home", c.home, "3 BHK, 1,660 sq ft carpet as sold", "Measured at handover against the agreement.", "20 Nov 2026", "Handover Engineer", "Measurement sheet, owner-signed", nil),
                item("w1", "Tower", "Tower 3", "Sky Bridge on the 19th floor", "Linking the towers, open to all residents.", "14 Oct 2026", "Project Director", "Completion certificate and site photographs", "wave-towers-skybridge"),
                item("w2", "Community", c.fullName, "Rooftop pool and café", "Pool, deck and poolside café on the clubhouse roof.", "2 Nov 2026", "MEP Lead", "Commissioning report", "wave-rooftop"),
            ]
        }
        return [
            item("p4", "Your home", c.home, "Air-conditioning in every room", "Units commissioned and tested in all rooms of Flat D.", "21 Nov 2026", "MEP Lead", "Commissioning certificate, owner-signed", "brochure-residence-bedroom"),
            item("p5", "Your home", c.home, "Specified flooring and fittings", "Flooring, sanitaryware and fittings match the specification schedule.", "21 Nov 2026", "Handover Engineer", "Specification checklist with brand and model numbers", nil),
            item("p2", "Tower", "Tower 1", "Four homes per floor", "On each of the 45 floors.", "30 Sep 2026", "Chief Architect", "As-built floor plates", "brochure-towers-twin"),
            item("p3", "Tower", "Tower 1", "Double-height arrival lobby", "Concierge desk and lounge at the ground floor.", "18 Oct 2026", "Interiors Lead", "Photographs and snag closure", "brochure-tower-lobby-copper"),
            item("p1", "Community", c.fullName, "Sky Island linking all three towers", "Landscaped level with water garden, forest walk and social pods.", "12 Oct 2026", "Project Director", "Occupancy certificate and site photographs", "iris-sky-island-water-garden"),
            item("p6", "Community", c.fullName, "100% power backup", "Backup for homes and common areas.", "5 Nov 2026", "Facility Head", "DG load-test report", nil),
        ]
    }
}

extension AppStore {
    /// The ledger for this world: the console's list, or the bundled sample when the console hasn't answered yet.
    /// Wave's Sky Bridge belongs to her tower (so Wave, like IRIS, shows home, tower and community).
    var ledger: [LedgerItem] {
        let list = promises ?? Ledger.fallback(for: community)
        guard community.id == "wave" else { return list }
        return list.map { p in
            guard p.title.localizedCaseInsensitiveContains("Sky Bridge"), p.category != "Tower" else { return p }
            var q = p; q.category = "Tower"; q.categoryLabel = homeLabel.components(separatedBy: " · ").first ?? "Tower"
            return q
        }
    }
}

struct PromiseLedgerView: View {
    @Environment(AppStore.self) private var store
    var c: Community { store.community }

    var body: some View {
        let items = store.ledger
        let delivered = items.filter(\.isDelivered).count
        ScrollView {
            VStack(alignment: .leading, spacing: Layout.section) {
                TopBar("Promise Ledger").padding(.horizontal, -22)
                let all = groups(items)
                VStack(alignment: .leading, spacing: 18) {
                    // one line, in Home's greeting face, with air on the right
                    Text(delivered == items.count ? "All \(items.count) promises kept" : "\(delivered) of \(items.count) promises kept")
                        .display(42, relativeTo: .largeTitle).foregroundStyle(c.displayInk)
                        .lineLimit(1).minimumScaleFactor(0.6)
                        .accessibilityAddTraits(.isHeader)
                    // the three places the promises were made: her home, her tower, her community
                    HStack(alignment: .top, spacing: 10) {
                        ForEach(all, id: \.0) { category, group in
                            LedgerPlace(title: Self.place(category), image: Self.image(category, group, c),
                                        kept: group.filter(\.isDelivered).count, total: group.count)
                        }
                    }
                    Text("Each one checked and signed off before you moved in.").font(.footnote).foregroundStyle(c.inkSoft)
                }
                ForEach(all, id: \.0) { category, group in
                    VStack(alignment: .leading, spacing: 9) {
                        // "YOUR HOME · FLAT D", "YOUR TOWER · TOWER 1", "YOUR COMMUNITY · IRIS"
                        Overline("\(Self.place(category)) · \(where_(category))")
                        // rows on the page, no panel, split by hairlines (as on Home)
                        VStack(spacing: 0) {
                            ForEach(Array(group.enumerated()), id: \.element.id) { i, p in
                                NavigationLink { PromiseDetail(id: p.id) } label: { PromiseRow(item: p, divider: i > 0) }
                                    .buttonStyle(PressStyle())
                            }
                        }
                    }
                }
            }
            .padding(.horizontal, 22)                 // every left edge at 22
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
        .tabBarClearance()
        .background { ScreenBackground() }
        .toolbar(.hidden, for: .navigationBar)
    }

    /// "Flat D" (her home), "Tower 1" (her tower), "IRIS" (her community).
    private func where_(_ category: String) -> String {
        let parts = store.homeLabel.components(separatedBy: " · ")
        switch category {
        case "Your home": return parts.last ?? store.homeLabel
        case "Tower": return parts.first ?? "Tower"
        case "Community": return c.name
        default: return ""
        }
    }

    /// "Your home", "Your tower", "Your community".
    static func place(_ category: String) -> String {
        switch category {
        case "Your home": "Your home"
        case "Tower": "Your tower"
        case "Community": "Your community"
        default: category
        }
    }

    /// A project photo for each place: her residence, the tower's lobby, the Sky Island (Wave: the towers, the rooftop).
    static func image(_ category: String, _ group: [LedgerItem], _ c: Community) -> String {
        switch (c.isSignature, category) {
        case (true, "Your home"): "brochure-residence-bedroom"
        case (true, "Tower"): "brochure-tower-lobby-copper"
        case (true, "Community"): "brochure-sky-island-above"
        case (false, "Your home"): "wave-towers-hero"
        case (false, "Tower"): "wave-towers-skybridge"
        case (false, "Community"): "wave-rooftop"
        default: group.compactMap(\.heroAsset).first ?? c.heroImage
        }
    }

    /// Groups in the console's category order (Your home, Tower, Community), then anything else.
    private func groups(_ items: [LedgerItem]) -> [(String, [LedgerItem])] {
        var order = store.promiseCategories
        for i in items where !order.contains(i.category) { order.append(i.category) }
        return order.compactMap { cat in
            let g = items.filter { $0.category == cat }
            return g.isEmpty ? nil : (cat, g)
        }
    }
}

/// The query state in a word: "Query open" (tan) or "Answered" (champagne).
private func queryPill(_ state: String?) -> (String, Color?)? {
    switch state {
    case "open": ("Query open", nil)
    case "answered": ("Answered", StatusTone.good)
    default: nil
    }
}

/// A promise's hero image: the bundled brochure photo, or the console's copy.
private struct LedgerHero: View {
    let item: LedgerItem
    var body: some View {
        RemotePhoto(path: item.heroUrl, asset: item.heroAsset, grade: .thumb)
    }
}

/// One of the three places at the top of the ledger: its photo, its name and how many of its promises are kept.
private struct LedgerPlace: View {
    @Environment(AppStore.self) private var store
    let title: String
    let image: String
    let kept: Int
    let total: Int
    var body: some View {
        let c = store.community
        VStack(alignment: .leading, spacing: 8) {
            Photo(name: image)
                .frame(maxWidth: .infinity).frame(height: 138)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.footnote.weight(.medium)).foregroundStyle(c.ink).lineLimit(1).minimumScaleFactor(0.85)
                Text("\(kept) of \(total) kept").font(.caption).monospacedDigit().foregroundStyle(c.inkSoft).lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// One promise as a plain row on the page: the promise on one line, and the date it was delivered right-aligned
/// beside a small champagne dot. No picture here; the photographs and certificates are inside the promise.
struct PromiseRow: View {
    @Environment(AppStore.self) private var store
    let item: LedgerItem
    var divider = false
    var body: some View {
        let c = store.community
        HStack(spacing: 10) {
            Text(item.title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                .lineLimit(1).truncationMode(.tail)
                .frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 6) {
                Circle().fill(item.isDelivered ? c.accent : c.gold).frame(width: 6, height: 6)   // champagne: no system green
                Text(item.isDelivered ? (item.deliveredOn.map(Self.short) ?? "Delivered") : (item.status ?? "In progress").capitalized)
                    .font(.caption).monospacedDigit().foregroundStyle(c.inkSoft)
            }
            .fixedSize()
            Chevron(size: 13)
        }
        .frame(maxWidth: .infinity, minHeight: 58, alignment: .leading)
        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }   // under every row
        .contentShape(Rectangle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(item.title). \(item.isDelivered ? "Delivered \(item.deliveredOn ?? "")" : (item.status ?? "In progress"))")
    }

    /// "21 Nov" from "21 Nov 2026".
    static func short(_ date: String) -> String {
        let parts = date.split(separator: " ")
        return parts.count == 3 ? parts.prefix(2).joined(separator: " ") : date
    }
}

struct PromiseDetail: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dynamicTypeSize) private var typeSize
    let id: String
    @State private var viewing: Evidence?
    @State private var asking = false
    var c: Community { store.community }

    var body: some View {
        ScrollView {
            if let item = store.ledger.first(where: { $0.id == id }) {
                content(item)
                    .padding(.horizontal, 22)
                    .padding(.bottom, Space.xl)
                    .contentColumn()
            }
        }
        .scrollIndicators(.hidden)
        .tabBarClearance()
        .background { ScreenBackground() }
        .toolbar(.hidden, for: .navigationBar)
        .fullScreenCover(item: $viewing) { e in EvidenceViewer(evidence: e).environment(store) }
        .sheet(isPresented: $asking) {
            if let item = store.ledger.first(where: { $0.id == id }) {
                QuerySheet(item: item).themedSheet(c).presentationDetents([.medium, .large])
            }
        }
    }

    private func content(_ item: LedgerItem) -> some View {
        let queries = store.queries.filter { $0.promiseId == item.id }.sorted { $0.ts > $1.ts }
        return VStack(alignment: .leading, spacing: Layout.section) {
            TopBar("Promise Ledger").padding(.horizontal, -22)
            Group {
                if item.heroAsset != nil || item.heroUrl != nil {
                    LedgerHero(item: item)
                } else {
                    // no photo of its own: the ledger's tile image for its place (as on the list)
                    RemotePhoto(path: nil, asset: PromiseLedgerView.image(item.category, [item], c), grade: .thumb)
                }
            }
            .aspectRatio(16 / 9, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
            VStack(alignment: .leading, spacing: Space.m) {
                // the state in plain words beside a dot, not pills
                HStack(spacing: Space.l) {
                    StatusDot(text: item.isDelivered ? "Delivered" : (item.status ?? "In progress").capitalized, color: item.isDelivered ? c.accent : c.gold)
                    if let q = queryPill(item.queryState) { StatusDot(text: q.0, color: q.1 == nil ? c.gold : c.accent) }
                }
                Text(item.title).display(TypeScale.title).foregroundStyle(c.ink).accessibilityAddTraits(.isHeader)
                if let d = item.detail {
                    Text(d).font(.subheadline).foregroundStyle(c.inkSoft)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            // key and value rows on the page, values right-aligned, split by hairlines
            VStack(alignment: .leading, spacing: 0) {
                row("For", item.categoryLabel ?? item.category); divider
                if let by = item.signedOffBy { row("Signed off by", Self.plainRole(by)); divider }
                row("Delivered", item.deliveredOn ?? "—")
            }

            if let evidence = item.evidence, !evidence.isEmpty {
                VStack(alignment: .leading, spacing: Space.m) {
                    Overline("Evidence")
                    if evidence.count == 1, let e = evidence.first {
                        Button { Haptics.tap(); viewing = e } label: { evidenceCard(e, wide: true) }
                            .buttonStyle(PressStyle())
                            .accessibilityLabel("\(e.type == "certificate" ? "Certificate" : "Photograph"): \(e.title)")
                    } else {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(alignment: .top, spacing: Space.m) {
                            ForEach(evidence) { e in
                                Button { Haptics.tap(); viewing = e } label: { evidenceCard(e) }
                                    .buttonStyle(PressStyle())
                                    .accessibilityLabel("\(e.type == "certificate" ? "Certificate" : "Photograph"): \(e.title)")
                            }
                        }
                    }
                    .scrollClipDisabled()
                    }
                }
            }

            if !queries.isEmpty {
                VStack(alignment: .leading, spacing: 0) {
                    Overline("Your queries")
                    ForEach(queries) { q in queryCard(q) }
                }
            }

            Button("Raise a query") { Haptics.tap(); asking = true }
                .buttonStyle(.secondary)
        }
    }

    /// A piece of evidence: the image, then a plain caption under it ("Certificate" or "Photograph", "Sample" in soft).
    /// No pill on the image, no panel around it.
    private func evidenceCard(_ e: Evidence, wide: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            RemotePhoto(path: e.url, asset: e.asset, grade: e.type == "photo" ? .thumb : .none)
                .frame(width: wide ? nil : 150, height: wide ? 200 : 112)
                .frame(maxWidth: wide ? .infinity : nil)
                .background(c.bg0.opacity(0.4))
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                (Text(e.type == "certificate" ? "Certificate" : "Photograph").foregroundStyle(c.ink)
                 + Text(e.type == "certificate" && e.sample == true ? " · Sample" : "").foregroundStyle(c.inkSoft))
                    .font(.caption.weight(.medium))
                Text(e.title).font(.caption).foregroundStyle(c.inkSoft).lineLimit(2).multilineTextAlignment(.leading)
            }
            .frame(width: wide ? nil : 150, alignment: .leading)
            .frame(maxWidth: wide ? .infinity : nil, alignment: .leading)
        }
    }

    /// A query as rows on the page: "You asked · 6:50 PM" left, "Answered" right in soft, then the words; a hairline under.
    private func queryCard(_ q: PromiseQuery) -> some View {
        VStack(alignment: .leading, spacing: Space.s) {
            HStack(alignment: .firstTextBaseline) {
                (Text("You asked · ") + Text(Date(timeIntervalSince1970: q.ts), style: .time))
                    .font(.subheadline).foregroundStyle(c.ink)
                Spacer(minLength: Space.s)
                Text(q.status == "answered" ? "Answered" : "Open").font(.footnote).foregroundStyle(c.inkSoft)
            }
            Text(q.text).font(.subheadline).foregroundStyle(c.ink).fixedSize(horizontal: false, vertical: true)
            if let a = q.answer {
                Rectangle().fill(c.line.opacity(0.10)).frame(height: 1).padding(.vertical, 2)
                HStack(alignment: .top, spacing: Space.m) {
                    PersonPhoto(store.manager, size: 30)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(q.answeredBy ?? store.manager.name).font(.caption.weight(.medium)).foregroundStyle(c.ink2)
                        Text(a).font(.subheadline).foregroundStyle(c.ink).fixedSize(horizontal: false, vertical: true)
                    }
                }
            } else {
                Text("\(c.manager.shortAtStart) will answer here and in your chat.").font(.caption).foregroundStyle(c.inkSoft)
            }
        }
        .padding(.vertical, 14)
        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
        .accessibilityElement(children: .combine)
    }

    private var divider: some View { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }

    /// Roles in plain words, sentence case: "MEP Lead" → "Building services engineer", "Handover Engineer" → "Handover engineer".
    static func plainRole(_ role: String) -> String {
        if role == "MEP Lead" { return "Building services engineer" }
        let words = role.split(separator: " ").map(String.init)
        guard let first = words.first else { return role }
        return ([first] + words.dropFirst().map { $0.count > 1 && $0 == $0.uppercased() ? $0 : $0.lowercased() }).joined(separator: " ")
    }

    /// Key and value side by side; stacked at accessibility text sizes.
    private func row(_ k: String, _ v: String) -> some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Space.xs))
            : AnyLayout(HStackLayout(alignment: .top, spacing: Space.m))
        return layout {
            Text(k).font(.subheadline).foregroundStyle(c.inkSoft)
                .fixedSize()
            Text(v).font(.subheadline).foregroundStyle(c.ink)
                .multilineTextAlignment(typeSize.isAccessibilitySize ? .leading : .trailing)
                .frame(maxWidth: .infinity, alignment: typeSize.isAccessibilitySize ? .leading : .trailing)
        }
        .padding(.vertical, 14)
    }
}

/// "Raise a query" against one promise: free text, sent to the console, linked to the item.
struct QuerySheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let item: LedgerItem
    @State private var text = ""
    @State private var sending = false
    @State private var failed = false
    @FocusState private var focused: Bool

    var body: some View {
        let c = store.community
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                SheetHeader(title: "Raise a query", closeLabel: "Cancel").padding(.horizontal, -Layout.side)
                VStack(alignment: .leading, spacing: Space.s) {
                    Text(item.title).heading(relativeTo: .title3).foregroundStyle(c.ink)
                    Text(item.categoryLabel ?? item.category).font(.caption).foregroundStyle(c.inkSoft)
                }
                TextField("Your question", text: $text, prompt: Text("What would you like to know?").foregroundStyle(c.inkFaint), axis: .vertical)
                    .lineLimit(4...8)
                    .focused($focused)
                    .foregroundStyle(c.ink)
                    .padding(Space.l)
                    .glass(radius: Radius.m)
                Text("\(c.manager.shortAtStart) will answer here and in your chat.").font(.footnote).foregroundStyle(c.inkSoft)
                VStack(alignment: .leading, spacing: Space.m) {
                    Button(sending ? "Sending" : (failed ? "Try again" : "Send to \(c.manager.short)")) {
                        Task {
                            sending = true; failed = false
                            let ok = await store.askAboutPromise(item, text: String(trimmed.prefix(1000)))
                            sending = false
                            if ok { Haptics.success(); dismiss() } else { failed = true; Haptics.alert() }
                        }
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
        .onAppear { focused = true }
    }
}

/// One piece of evidence, full screen: a photograph (pinch to zoom) or a sample certificate, with its PDF in QuickLook.
struct EvidenceViewer: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let evidence: Evidence
    @State private var zoom: CGFloat = 1
    @State private var settled: CGFloat = 1
    @State private var pdf: URL?
    @State private var loadingPDF = false
    @State private var pdfFailed = false

    var body: some View {
        let c = store.community
        ZStack {
            c.bg0.ignoresSafeArea()
            RemotePhoto(path: evidence.url, asset: evidence.asset, grade: .none, fit: true)
                .scaleEffect(zoom)
                .gesture(MagnifyGesture()
                    .onChanged { zoom = min(4, max(1, settled * $0.magnification)) }
                    .onEnded { _ in settled = zoom })
                .onTapGesture(count: 2) { withAnimation(.snappy) { zoom = zoom > 1 ? 1 : 2; settled = zoom } }
                .padding(.vertical, 90)
                .accessibilityLabel(evidence.title)
            VStack(spacing: 0) {
                HStack {
                    CircleIconButton(systemName: "xmark", label: "Close") { dismiss() }
                        .background(Circle().fill(.ultraThinMaterial))
                    Spacer()
                }
                .padding(.horizontal, 14).padding(.top, 6)
                Spacer()
                VStack(alignment: .leading, spacing: Space.m) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(evidence.type == "certificate" ? (evidence.sample == true ? "Sample certificate" : "Certificate") : "Photograph")
                            .overlineStyle(c, size: 10.5)
                        Text(evidence.title).heading(relativeTo: .headline).foregroundStyle(c.ink)
                    }
                    if evidence.pdfUrl != nil {
                        Button(loadingPDF ? "Opening the PDF" : "Open the PDF") { Task { await openPDF() } }
                            .buttonStyle(.secondary)
                            .disabled(loadingPDF)
                        if pdfFailed { NotSentLine(text: "The PDF didn't open. Check your connection and try again.") }
                    }
                }
                .padding(Space.l)
                .frame(maxWidth: .infinity, alignment: .leading)
                .glass(radius: Radius.tile, blur: 0.6)
                .padding(.horizontal, Layout.side).padding(.bottom, Space.l)
            }
        }
        .environment(\.colorScheme, .dark)
        .quickLookPreview($pdf)
    }

    private func openPDF() async {
        guard let url = store.mediaURL(evidence.pdfUrl) else { return }
        loadingPDF = true; pdfFailed = false
        defer { loadingPDF = false }
        guard let (tmp, resp) = try? await URLSession.shared.download(from: url),
              (resp as? HTTPURLResponse)?.statusCode == 200 else { pdfFailed = true; return }
        let dest = FileManager.default.temporaryDirectory.appendingPathComponent("\(evidence.id).pdf")
        try? FileManager.default.removeItem(at: dest)
        do { try FileManager.default.moveItem(at: tmp, to: dest); pdf = dest } catch { pdfFailed = true }
    }
}
