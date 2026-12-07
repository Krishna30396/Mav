import SwiftUI
import PhotosUI

/// A fixture the resident can point at.
struct Fixture: Identifiable, Equatable {
    let id: String
    let name: String
    let room: String
    let category: String
    let issues: [String]
}

enum HomeModel {
    static let fixtures: [Fixture] = [
        .init(id: "pendant", name: "Pendant light", room: "Dining", category: "Electrical", issues: ["Not switching on", "Flickering", "Loose fitting"]),
        .init(id: "ceiling", name: "Ceiling light", room: "Living room", category: "Electrical", issues: ["Not switching on", "Flickering", "Buzzing"]),
        .init(id: "ac", name: "Air conditioner", room: "Living room", category: "HVAC", issues: ["Not cooling", "Leaking water", "Noisy"]),
        .init(id: "tap", name: "Kitchen tap", room: "Kitchen", category: "Plumbing", issues: ["Leaking", "Low pressure", "No hot water"]),
        .init(id: "window", name: "Sliding window", room: "Living room", category: "Carpentry", issues: ["Stuck", "Not locking", "Draught"]),
        .init(id: "switch", name: "Switch panel", room: "Living room", category: "Electrical", issues: ["Switch not working", "Sparking", "Loose plate"]),
    ]
    static func fixture(_ id: String) -> Fixture? { fixtures.first { $0.id == id } }
}

/// My Residence (web twin preview/app.html #residence). Signature homes open on the live 3D flat at the top of the
/// page, turnable with a finger, under a glass sheet with the home's details; "Walk through" makes it full screen.
/// Premium homes keep the tappable floor plan (DPR tiers). Both then show the home's systems, actions and requests.
struct MyResidenceView: View {
    @Environment(AppStore.self) private var store
    @ObservedObject private var host = Flat3D.shared
    @State private var selected: Fixture?
    @State private var report: Fixture?
    @State private var scrollToRequests: (() -> Void)?
    /// My Residence is the screen in front (the live 3D runs only then).
    @State private var onScreen = false
    /// The 3D is full screen (the walk-through, with the viewer's own bars and fixture card).
    @State private var expanded = false
    /// The viewer has been put in its compact look (clean, framed for the hero): until then the poster shows.
    @State private var heroClean = false
    /// The resident has touched the 3D: the "Drag to turn" hint fades.
    @State private var turned = false

    static let heroHeight: CGFloat = 460          // .r-hero, from the top of the screen
    static let sheetOverlap: CGFloat = 64         // .r-info margin-top: -64px

    var c: Community { store.community }
    private var repairs: [Ticket] {
        store.tickets.filter { $0.status != "cancelled" }.sorted { $0.createdTs > $1.createdTs }
    }
    private var openRepairs: [Ticket] { repairs.filter(\.isOpen) }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                ScrollViewReader { proxy in
                    ScrollView {
                        VStack(alignment: .leading, spacing: 0) {
                            // no glass card under the picture ("Tower · Flat / All systems normal" is gone)
                            if c.isSignature {
                                hero(safeTop: geo.safeAreaInsets.top)
                                    .padding(.horizontal, -Layout.side)
                            } else {
                                TopBar("My Residence").padding(.horizontal, -Layout.side)
                                plan.padding(.top, Space.m)
                            }

                            actions(proxy).padding(.top, 22)
                            systems.padding(.top, Layout.section)

                            // every request, from the 3D home, a form or the chat; the open one live at the top
                            if !repairs.isEmpty {
                                VStack(alignment: .leading, spacing: Space.m) {
                                    Overline("Requests").padding(.leading, 4)
                                    if store.liveTicket != nil { LiveTicketCard() }
                                    ForEach(repairs) { t in TicketCard(ticket: t) }
                                }
                                .padding(.top, Layout.section)
                                .id("requests")
                            }
                        }
                        .padding(.horizontal, Layout.side)
                        .padding(.bottom, Space.xl)
                        .contentColumn()
                    }
                    .scrollIndicators(.hidden)
                    .ignoresSafeArea(edges: c.isSignature ? .top : [])     // the hero runs under the status bar
                }

                if expanded { walkThrough.transition(.opacity) }
            }
        }
        .tabBarClearance()
        .background { ScreenBackground() }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(item: $report) { f in
            ReportSheet(fixture: f) {
                selected = nil
                // a request sent from the 3D: show its card
                guard c.isSignature else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { withAnimation { scrollToRequests?() } }
            }
            .themedSheet(c)
            .presentationDetents([.medium, .large])
        }
        .onAppear {
            onScreen = true
            presentHero()
        }
        .onDisappear {
            onScreen = false
            if expanded { expanded = false; store.tabBarHidden = false }
        }
        // the viewer (re)built itself: put it back in the compact look
        .onChange(of: host.ready) { _, ready in
            if ready { presentHero() } else { heroClean = false }
        }
        // "Report a problem" on a fitting in the 3D: close the walk-through, then open the report sheet
        .onChange(of: host.reported) { _, f in
            guard let f, onScreen else { return }
            host.reported = nil
            let wasFull = expanded
            collapse()
            DispatchQueue.main.asyncAfter(deadline: .now() + (wasFull ? 0.4 : 0)) { report = f }
        }
    }

    // MARK: 3D hero (Signature)

    private func hero(safeTop: CGFloat) -> some View {
        let live = host.ready && heroClean
        return ZStack(alignment: .top) {
            GeometryReader { g in
                let w = g.size.width, h = g.size.height
                ZStack {
                    // radial(70% 55% at 55% 45%, rgba(70,72,50,.45), transparent 70%) over #151D16 → #131910
                    LinearGradient(colors: [Color(hex: "#151D16"), Color(hex: "#131910")], startPoint: .top, endPoint: .bottom)
                    Assets.image("flat3d-poster")
                        .resizable()
                        .scaledToFit()
                        .saturation(0.9)
                        .frame(width: w * 1.12)
                        .position(x: w / 2, y: h * 0.56)
                        .opacity(live ? 0 : 1)
                        .allowsHitTesting(false)
                        .accessibilityLabel("Your home in 3D")
                    if Flat3D.inMyResidence {
                        Flat3DSlot(active: onScreen && !expanded, holdsPageScroll: true) {
                            guard !turned else { return }
                            withAnimation(.easeOut(duration: 0.5)) { turned = true }
                        }
                        .opacity(live ? 1 : 0)
                        .accessibilityLabel("3D model of your home. Drag to turn it.")
                    }
                }
            }
            // a soft fade from the hero into the page
            LinearGradient(colors: [Color(hex: "#131910").opacity(0), c.bg1], startPoint: .top, endPoint: .bottom)
                .frame(height: 90)
                .frame(maxHeight: .infinity, alignment: .bottom)
                .allowsHitTesting(false)
            if Flat3D.inMyResidence { turnHint
                .frame(maxHeight: .infinity, alignment: .bottom)
                .padding(.bottom, Self.sheetOverlap + 12) }
            TopBar("My Residence") {
                if Flat3D.inMyResidence {
                    CircleIconButton(systemName: "cube", label: "Walk through your home in 3D", size: 34, lit: true) { expand() }
                }
            }
            .padding(.top, safeTop)
        }
        .frame(height: Self.heroHeight)
        .clipped()
        .animation(.easeInOut(duration: 0.6), value: live)
    }

    /// Glass "Drag to turn" chip (.r-turn); fades once the resident first touches the 3D.
    private var turnHint: some View {
        HStack(spacing: 7) {
            Image(systemName: "arrow.triangle.2.circlepath").font(.system(size: 13, weight: .light))
            Text("Drag to turn").font(.caption)
        }
        .foregroundStyle(c.inkSoft)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background {
            RoundedRectangle(cornerRadius: 14, style: .continuous).fill(.ultraThinMaterial)
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(Color(red: 20 / 255, green: 26 / 255, blue: 15 / 255).opacity(0.55)))
        }
        .environment(\.colorScheme, .dark)
        .opacity(turned ? 0 : 1)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    /// Full-screen 3D (.r-hero.full): the viewer's own Walls / Specs / Tour bars and fixture card, and a glass Done.
    private var walkThrough: some View {
        ZStack(alignment: .topLeading) {
            Color(Flat3D.background).ignoresSafeArea()
            Flat3DSlot(active: onScreen && expanded).ignoresSafeArea()
            Button { Haptics.tap(); collapse() } label: {
                Text("Done").font(.subheadline).foregroundStyle(c.ink)
                    .padding(.horizontal, 16).padding(.vertical, 9)
                    .glass(radius: 20)
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .padding(.leading, 16)
            .padding(.top, 10)
        }
    }

    /// The compact look: no viewer chrome, and (once per load of the viewer) the camera stepped back so the whole
    /// flat fits the portrait hero. The step-back is guarded in the page so returning to the screen never compounds it.
    private func presentHero() {
        guard c.isSignature, Flat3D.inMyResidence, !expanded else { return }
        host.run("""
        (function(){document.body.classList.add('clean');var m=window.__mav;if(!m||window.__mavHeroFit)return;window.__mavHeroFit=1;\
        var t=m.controls.target;m.camera.position.sub(t).multiplyScalar(1.4).add(t);m.controls.update();})()
        """) { heroClean = true }
    }

    private func expand() {
        guard c.isSignature, !expanded else { return }
        withAnimation(.easeOut(duration: 0.3)) { expanded = true; store.tabBarHidden = true }
        host.run("document.body.classList.remove('clean')")
    }

    private func collapse() {
        guard expanded else { return }
        host.run("(function(){document.body.classList.add('clean');var x=document.getElementById('card-close');if(x)x.click();var k=document.getElementById('card');if(k)k.hidden=true;})()")
        withAnimation(.easeOut(duration: 0.3)) { expanded = false; store.tabBarHidden = false }
    }

    // MARK: floor plan (Premium)

    private var plan: some View {
        ZStack(alignment: .bottom) {
            FloorPlan(selected: $selected)
                .aspectRatio(4 / 3, contentMode: .fit)          // plain on the background, no glass box
            HStack(spacing: Space.s) {
                Image(systemName: selected == nil ? "hand.tap" : "scope").foregroundStyle(c.accent)
                Text(selected.map { "\($0.name) · \($0.room)" } ?? "Tap what needs fixing")
                    .font(.footnote).foregroundStyle(c.ink).lineLimit(2).layoutPriority(1)
                Spacer(minLength: Space.s)
                if let f = selected {
                    Button("Report") { report = f }.buttonStyle(ChipButtonStyle(selected: true)).fixedSize()
                }
            }
            .padding(.horizontal, Space.m).padding(.vertical, Space.s)
            .glass(radius: Radius.m, strong: true)
            .padding(Space.m)
        }
        .onChange(of: selected) { _, f in if f != nil { Haptics.tap() } }
    }

    // MARK: info sheet (.r-info)

    /// Brochure facts for the flat (IRIS Flat D: Tower 1 typical floor plan; Wave: 3 BHK residence).
    private var facts: [(String, String)] {
        c.isSignature
            ? [("Area", "6,605 sft"), ("Bedrooms", "4"), ("Bathrooms", "4 + powder"), ("Balconies", "5 + 2 sit-outs")]
            : [("Area", "1,660 sft"), ("Bedrooms", "3"), ("Floor", "19th"), ("Type", "3 BHK")]
    }

    /// "Raidurg" from "IRIS by Raghava, Raidurg, Hyderabad" (the console's address), else the brand's place.
    private var locality: String {
        if let a = store.profile?.home?.address {
            let parts = a.components(separatedBy: ", ")
            if parts.count >= 2 { return parts[parts.count - 2] }
        }
        return c.place.components(separatedBy: ",").first?.trimmingCharacters(in: .whitespaces) ?? c.place
    }

    private var infoSheet: some View {
        let open = openRepairs.count
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(store.homeLabel).heading(22, relativeTo: .title2).foregroundStyle(c.ink)
                        .lineLimit(2).minimumScaleFactor(0.85)
                        .accessibilityAddTraits(.isHeader)
                    Text("\(c.fullName) · \(locality)").font(.caption).foregroundStyle(c.inkSoft)
                }
                .layoutPriority(1)
                Spacer(minLength: 0)
                if c.isSignature && Flat3D.inMyResidence {
                    Button { Haptics.tap(); expand() } label: {
                        Image(systemName: "arrow.up.right")
                            .font(.system(size: 15, weight: .light))
                            .foregroundStyle(c.ink)
                            .frame(width: 40, height: 40)
                            .background(Circle().fill(c.line.opacity(0.07)))
                            .overlay(Circle().strokeBorder(c.line.opacity(0.10), lineWidth: 1))
                            .frame(minWidth: 44, minHeight: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                    .padding(.top, -2)
                    .padding(.trailing, -2)
                    .accessibilityLabel("Walk through your home in 3D")
                }
            }
            StatusDot(text: open == 0 ? "All systems normal" : (open == 1 ? "1 request in progress" : "\(open) requests in progress"),
                      color: open == 0 ? StatusTone.good : c.gold)
                .padding(.top, 12)
            Rectangle().fill(c.line.opacity(0.10)).frame(height: 1).padding(.top, 16)
            Grid(alignment: .leading, horizontalSpacing: 18, verticalSpacing: 14) {
                ForEach(0..<2, id: \.self) { r in
                    GridRow {
                        ForEach(0..<2, id: \.self) { col in
                            let f = facts[r * 2 + col]
                            VStack(alignment: .leading, spacing: 3) {
                                Text(f.0).font(.caption).tracking(0.24).foregroundStyle(c.mute)
                                Text(f.1).font(.body.weight(.medium)).foregroundStyle(c.ink)
                                    .lineLimit(1).minimumScaleFactor(0.8)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .accessibilityElement(children: .combine)
                        }
                    }
                }
            }
            .padding(.top, 16)
        }
        .padding(.top, 20)
        .padding(.horizontal, 18)
        .padding(.bottom, 18)
        .glass(radius: Radius.xl)
    }

    // MARK: systems (#rSystems)

    private struct SystemLine: Identifiable {
        let icon: String, name: String, detail: String, state: String, normal: Bool
        var id: String { name }
    }

    /// Power, water, air conditioning, lifts and security, from the notices, requests and gate the app already has.
    private var systemLines: [SystemLine] {
        func notice(_ word: String) -> Notice? {
            store.notices.first { "\($0.title) \($0.body)".localizedCaseInsensitiveContains(word) }
        }
        func firstSentence(_ n: Notice) -> String {
            let text = n.body.isEmpty ? n.title : n.body
            let s = text.components(separatedBy: ".").first?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return s.isEmpty ? n.title : s
        }
        /// Short enough for one line: "Paused Thursday, 2 to 3 PM" (water), "Lift 3, Saturday morning" (lifts).
        let days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        func day(_ text: String) -> String? { days.first { text.localizedCaseInsensitiveContains($0) } }
        func waterLine(_ n: Notice) -> String {
            let text = "\(n.title) \(n.body)"
            guard let d = day(text) else { return firstSentence(n) }
            if let r = text.range(of: #"from \d{1,2}(:\d\d)? to \d{1,2}(:\d\d)? ?(AM|PM)"#, options: .regularExpression) {
                return "Paused \(d), \(text[r].dropFirst(5))"
            }
            return "Paused \(d)"
        }
        func liftLine(_ n: Notice) -> String {
            let text = "\(n.title) \(n.body)"
            guard let r = text.range(of: #"Lift \d+"#, options: .regularExpression), let d = day(text) else { return firstSentence(n) }
            let part = text.range(of: #"\d{1,2} ?AM"#, options: .regularExpression) != nil ? " morning" : ""
            return "\(text[r]), \(d)\(part)"
        }
        let water = notice("water"), lift = notice("lift")
        // only an AC / cooling request changes the Air conditioning line
        let ticket = openRepairs.first { t in
            t.category == "HVAC" || t.title.range(of: #"\bAC\b"#, options: .regularExpression) != nil
                || ["air con", "cooling"].contains { t.title.localizedCaseInsensitiveContains($0) }
        }
        let guest = store.guest.flatMap { $0.status == "waiting" ? $0 : nil }
        return [
            .init(icon: "bolt", name: "Power", detail: "Mains and backup ready", state: "Normal", normal: true),
            .init(icon: "drop", name: "Water", detail: water.map(waterLine) ?? "Supply running",
                  state: water == nil ? "Normal" : "Planned pause", normal: water == nil),
            .init(icon: "snowflake", name: "Air conditioning", detail: ticket?.title ?? "All rooms",
                  state: ticket == nil ? "Normal" : "In progress", normal: ticket == nil),
            .init(icon: "arrow.up.arrow.down", name: "Lifts", detail: lift.map(liftLine) ?? "All lifts running",
                  state: lift == nil ? "Normal" : "Servicing", normal: lift == nil),
            .init(icon: "shield", name: "Security", detail: guest.map { "\($0.name) is at the gate" } ?? "Gate 2 staffed",
                  state: guest == nil ? "Normal" : "Guest waiting", normal: guest == nil),
        ]
    }

    private var systems: some View {
        let lines = systemLines
        return VStack(alignment: .leading, spacing: Space.m) {
            Overline("Systems").padding(.leading, 4)
            // rows on the page, no panel, split by hairlines (as on Home)
            VStack(spacing: 0) {
                ForEach(lines) { l in
                    systemRow(l)
                    Rectangle().fill(c.line.opacity(0.09)).frame(height: 1)
                }
            }
        }
    }

    private func systemRow(_ l: SystemLine) -> some View {
        HStack(spacing: 14) {
            LineIcon(systemName: l.icon, size: 19, color: c.iconInk, thin: true)
                .frame(width: 22)
            VStack(alignment: .leading, spacing: 2) {
                Text(l.name).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                Text(l.detail).font(.caption).foregroundStyle(c.inkSoft).lineLimit(1).truncationMode(.tail)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 6) {
                if !l.normal { Circle().fill(c.accent).frame(width: 6, height: 6) }     // only when it needs her
                Text(l.state).font(.caption).foregroundStyle(c.inkSoft).lineLimit(1)
            }
            .fixedSize()
        }
        .padding(.leading, 4).padding(.trailing, 2)
        .padding(.vertical, 13)
        .frame(minHeight: 56)
        .accessibilityElement(children: .combine)
    }

    // MARK: actions

    /// Three hairline rows with chevrons: report a problem, the Promise Ledger, her requests.
    private func actions(_ proxy: ScrollViewProxy) -> some View {
        VStack(spacing: 0) {
            action("Report a problem", "exclamationmark.triangle") {
                // Signature: the full-screen 3D, to tap the fitting; Premium: the plan's fitting
                if c.isSignature && Flat3D.inMyResidence { expand() } else if let f = selected { report = f } else { selected = HomeModel.fixtures.first }
            }
            NavigationLink { PromiseLedgerView() } label: { actionLabel("Promise Ledger", "checkmark.seal") }
                .buttonStyle(PressStyle())
            action("Requests", "wrench.adjustable") { withAnimation { proxy.scrollTo("requests", anchor: .top) } }
                .disabled(repairs.isEmpty)
                .opacity(repairs.isEmpty ? 0.5 : 1)
        }
        .onAppear { scrollToRequests = { proxy.scrollTo("requests", anchor: .top) } }
    }

    private func action(_ title: String, _ icon: String, _ run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: { actionLabel(title, icon) }.buttonStyle(PressStyle())
    }

    private func actionLabel(_ title: String, _ icon: String) -> some View {
        HStack(spacing: 14) {
            LineIcon(systemName: icon, size: 21).frame(width: 24)
            Text(title).font(.subheadline.weight(.medium)).foregroundStyle(c.ink).lineLimit(1)
            Spacer(minLength: 8)
            Chevron(size: 13)
        }
        .padding(.leading, 4).padding(.trailing, 2)
        .frame(maxWidth: .infinity, minHeight: 58)
        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
        .contentShape(Rectangle())
    }
}

// MARK: - Floor plan (Premium tier)

struct FloorPlan: View {
    @Environment(AppStore.self) private var store
    @Binding var selected: Fixture?

    // normalised positions on the plan
    let spots: [(String, CGPoint)] = [("pendant", .init(x: 0.62, y: 0.55)), ("ceiling", .init(x: 0.25, y: 0.45)),
                                      ("ac", .init(x: 0.06, y: 0.4)), ("tap", .init(x: 0.8, y: 0.12)),
                                      ("window", .init(x: 0.3, y: 0.06)), ("switch", .init(x: 0.45, y: 0.1))]

    var body: some View {
        let c = store.community
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            ZStack {
                Canvas { ctx, size in
                    let r = CGRect(origin: .zero, size: size).insetBy(dx: 22, dy: 22)
                    ctx.stroke(Path(r), with: .color(c.ink.opacity(0.75)), lineWidth: 3)
                    var p = Path()
                    p.move(to: CGPoint(x: r.minX + r.width * 0.68, y: r.minY)); p.addLine(to: CGPoint(x: r.minX + r.width * 0.68, y: r.minY + r.height * 0.3))
                    p.move(to: CGPoint(x: r.minX, y: r.minY + r.height * 0.72)); p.addLine(to: CGPoint(x: r.minX + r.width * 0.45, y: r.minY + r.height * 0.72))
                    ctx.stroke(p, with: .color(c.ink.opacity(0.45)), lineWidth: 1.5)
                    for (label, x, y) in [("Living", 0.25, 0.6), ("Kitchen", 0.84, 0.22), ("Dining", 0.62, 0.7), ("Bedroom", 0.22, 0.88)] {
                        ctx.draw(Text(label).font(.caption).foregroundStyle(c.inkSoft), at: CGPoint(x: r.minX + r.width * x, y: r.minY + r.height * y))
                    }
                }
                ForEach(spots, id: \.0) { id, pt in
                    Button { selected = HomeModel.fixture(id) } label: {
                        Circle().fill(c.accent)                       // an 8 pt solid champagne dot (12 when chosen)
                            .frame(width: selected?.id == id ? 12 : 8, height: selected?.id == id ? 12 : 8)
                            .frame(width: 44, height: 44)
                            .contentShape(Circle())
                    }
                    .position(x: 22 + (w - 44) * pt.x, y: 22 + (h - 44) * pt.y)
                    .accessibilityLabel(HomeModel.fixture(id)?.name ?? id)
                }
            }
        }
    }
}

// MARK: - Report sheet

/// The fitting the resident pointed at, what's wrong, an optional note and photo. The request carries the exact
/// location: room, fixture id and label (contract §6.4).
struct ReportSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let fixture: Fixture
    var onDone: () -> Void
    @State private var issue: String?
    @State private var note = ""
    @State private var pick: PhotosPickerItem?
    @State private var photo: (jpeg: Data, preview: UIImage)?
    @State private var uploadedURL: String?
    @State private var sending = false
    @State private var failure: String?

    var c: Community { store.community }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                SheetHeader(title: "Report an issue", closeLabel: "Cancel").padding(.horizontal, -Layout.side)
                VStack(alignment: .leading, spacing: Space.s) {
                    Text(fixture.name).display(TypeScale.title).foregroundStyle(c.ink).accessibilityAddTraits(.isHeader)
                    Text("\(fixture.room) · \(store.homeLabel)").font(.subheadline).foregroundStyle(c.inkSoft)
                }
                Overline("What's wrong?")
                VStack(spacing: 0) {
                    ForEach(fixture.issues, id: \.self) { i in
                        Button { issue = i; Haptics.tap() } label: {
                            HStack {
                                Text(i).foregroundStyle(c.ink).multilineTextAlignment(.leading)
                                Spacer(minLength: Space.s)
                                RadioMark(on: issue == i)
                            }
                            .padding(.horizontal, Space.l).frame(minHeight: 54).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(issue == i ? .isSelected : [])
                        if i != fixture.issues.last { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1) }
                    }
                }
                .glass(radius: Radius.tile)
                Overline("Note (optional)")
                TextField("Note", text: $note, prompt: Text("e.g. started this morning").foregroundStyle(c.inkFaint), axis: .vertical)
                    .lineLimit(2...5)
                    .foregroundStyle(c.ink)
                    .padding(Space.l)
                    .glass(radius: Radius.m)
                Overline("Photo (optional)")
                photoRow
                VStack(alignment: .leading, spacing: Space.m) {
                    Button(sending ? "Sending" : (failure == nil ? "Send request" : "Try again")) { Task { await send(withPhoto: true) } }
                        .buttonStyle(.primary)
                        .disabled(issue == nil || sending)
                    if let failure {
                        NotSentLine(text: failure)
                        if photo != nil && uploadedURL == nil {
                            Button("Send without the photo") { Task { await send(withPhoto: false) } }
                                .font(.subheadline.weight(.medium)).foregroundStyle(c.ink2).frame(minHeight: 44)
                                .disabled(sending)
                        }
                    }
                }
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
        .onChange(of: pick) { _, item in Task { await load(item) } }
    }

    @ViewBuilder private var photoRow: some View {
        if let photo {
            HStack(spacing: Space.l) {
                Image(uiImage: photo.preview).resizable().scaledToFill()
                    .frame(width: 76, height: 76)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.thumb, style: .continuous))
                    .accessibilityLabel("Your photo")
                VStack(alignment: .leading, spacing: 4) {
                    PhotosPicker(selection: $pick, matching: .images, photoLibrary: .shared()) {
                        Text("Choose another").font(.subheadline.weight(.medium)).foregroundStyle(c.ink).frame(minHeight: 36)
                    }
                    Button("Remove") { self.photo = nil; pick = nil; uploadedURL = nil }
                        .font(.subheadline).foregroundStyle(c.inkSoft).frame(minHeight: 36)
                }
                Spacer(minLength: 0)
            }
            .padding(Space.m)
            .glass(radius: Radius.tile)
        } else {
            PhotosPicker(selection: $pick, matching: .images, photoLibrary: .shared()) {
                GlassRow(leading: { LineIcon(systemName: "camera", size: 24) }, title: "Add a photo",
                         subtitle: "It helps the technician bring the right part")
            }
            .buttonStyle(PressStyle())
        }
    }

    /// The picked photo as a JPEG, long edge at most 2048 px (contract §4: the console's browser can't show HEIC).
    private func load(_ item: PhotosPickerItem?) async {
        guard let item, let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) else { return }
        let s = img.size, k = min(1, 2048 / max(s.width, s.height, 1))
        let size = CGSize(width: floor(s.width * k), height: floor(s.height * k))
        let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
        let out = UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
        guard let jpeg = out.jpegData(compressionQuality: 0.8) else { return }
        photo = (jpeg, out)
        uploadedURL = nil
        failure = nil
    }

    private func send(withPhoto: Bool) async {
        guard let issue else { return }
        sending = true; failure = nil
        defer { sending = false }
        var photoURL: String?
        if withPhoto, let photo {
            if uploadedURL == nil { uploadedURL = await store.uploadPhoto(photo.jpeg) }
            guard let u = uploadedURL else {
                failure = "The photo didn't upload. Try again, or send the request without it."
                Haptics.alert()
                return
            }
            photoURL = u
        }
        if await store.raiseRepair(fixture: fixture, issue: issue, note: note, photoUrl: photoURL) {
            Haptics.success()
            dismiss()
            onDone()
        } else {
            failure = AppStore.notSent
            Haptics.alert()
        }
    }
}

// MARK: - Visible accountability: technician, live ETA, SLA, completion, confirmation, rating

struct TicketCard: View {
    @Environment(AppStore.self) private var store
    let ticket: Ticket
    @State private var busy = false
    @State private var failed = false
    @State private var chosenStars: Int?
    @State private var showTimeline = false
    var c: Community { store.community }
    var steps: [String] { ticket.stageLabels }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            HStack(alignment: .top, spacing: Space.m) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(ticket.title).heading(relativeTo: .headline).foregroundStyle(c.ink)
                    Text(ticket.location).font(.caption).foregroundStyle(c.inkSoft)
                }
                .layoutPriority(1)
                Spacer(minLength: 0)          // no ticket numbers in the UI: people, not IDs
                if let p = ticket.photoUrl {
                    RemotePhoto(path: p).frame(width: 46, height: 46)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .accessibilityLabel("Your photo")
                }
            }

            HStack(spacing: Space.xs) {
                ForEach(0..<steps.count, id: \.self) { i in
                    Capsule().fill(i <= ticket.stageIndex ? c.accent : Color.white.opacity(0.1)).frame(height: 3)
                }
            }
            .accessibilityHidden(true)
            StatusDot(text: ticket.liveLabel, color: ticket.isOpen ? (ticket.isEscalated ? StatusTone.warn : c.gold) : StatusTone.good)

            if let tech = ticket.person {
                HStack(spacing: Space.m) {
                    PersonPhoto(tech, size: 42)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(tech.name).font(.subheadline).foregroundStyle(c.ink)
                        if let role = tech.role { Text(role).font(.caption).foregroundStyle(c.inkSoft) }
                    }
                    .layoutPriority(1)
                    Spacer(minLength: 0)
                }
                // a time, not a countdown: "Ravi will be with you by 7:20 PM"
                if let eta = ticket.eta, ["assigned", "on_way"].contains(ticket.status) {
                    (Text("\(tech.firstName) will be with you by ") + Text(eta, style: .time))
                        .font(.footnote).foregroundStyle(c.ink2)
                } else if ticket.status == "arrived" {
                    Text("\(tech.firstName) is with you now").font(.footnote).foregroundStyle(c.ink2)
                }
            }

            if ticket.isOpen {
                if ticket.isEscalated { escalation } else { due }
            }
            switch ticket.isRepair ? ticket.status : "" {
            case "done":
                completion
                if ticket.confirmation == nil { confirm } else { rateRow }
            case "rated":
                completion
                rated
            default: EmptyView()
            }
            if failed { NotSentLine() }
            timeline
        }
        // no glass box: a hairline above and below
        .padding(.vertical, Space.l)
        .overlay(alignment: .top) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
        .animation(c.motionSpring, value: ticket.status)
        .animation(c.motionSpring, value: ticket.confirmation)
    }

    // MARK: SLA and escalation

    private var due: some View {
        Label { Text("\(c.manager.shortAtStart) has your request · due by ") + Text(ticket.slaDue, style: .time) }
            icon: { Image(systemName: "clock").symbolVariant(.fill).foregroundStyle(c.accent) }
            .font(.caption).foregroundStyle(c.inkSoft)
    }

    /// One gentle line: "Taking longer than promised · Meera is on it" (level 2: "… · Sanjay Menon, Head of Facilities, is on it").
    private var escalation: some View {
        HStack(spacing: Space.s) {
            if let to = ticket.escalation?.to { PersonPhoto(to, size: 24) }
            Text(ticket.escalationLine(fallback: store.managerFirst) ?? "")
                .font(.caption).foregroundStyle(c.ink2)
                .fixedSize(horizontal: false, vertical: true)
                .layoutPriority(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    // MARK: completion, confirmation, rating

    @ViewBuilder private var completion: some View {
        if let done = ticket.completion {
            VStack(alignment: .leading, spacing: Space.s) {
                if let p = done.photoUrl {
                    RemotePhoto(path: p)
                        .aspectRatio(16 / 10, contentMode: .fit)
                        .clipShape(RoundedRectangle(cornerRadius: Radius.s, style: .continuous))
                        .accessibilityLabel("Photo of the finished work")
                }
                Group {
                    if let ts = done.ts {
                        Text("Fixed by \(done.by ?? ticket.techName) at ") + Text(Date(timeIntervalSince1970: ts), style: .time)
                    } else {
                        Text("Fixed by \(done.by ?? ticket.techName)")
                    }
                }
                .font(.caption.weight(.medium)).foregroundStyle(c.ink2)
                if let n = done.note { Text(n).font(.caption).foregroundStyle(c.inkSoft) }
            }
        }
    }

    private var confirm: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Text("Is it working now?").font(.subheadline).foregroundStyle(c.ink)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: Space.m) { yes; no }
                VStack(spacing: Space.m) { yes; no }
            }
            .disabled(busy)
        }
    }
    private var yes: some View {
        Button("Yes, it's fixed") { act { await store.confirmFixed(ticket, fixed: true) } }.buttonStyle(.primary)
    }
    private var no: some View {
        Button("Not fixed") { act { await store.confirmFixed(ticket, fixed: false) } }.buttonStyle(.secondary)
    }

    /// "How was Ravi's visit?" with the stars under it.
    private var rateRow: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(ticket.person.map { "How was \($0.firstName)'s visit?" } ?? "How was the visit?")
                .font(.subheadline).foregroundStyle(c.ink)
            stars(chosen: chosenStars ?? 0, interactive: true)
        }
    }

    /// Thin outline stars in the soft ink; the chosen ones fill with champagne.
    private func stars(chosen: Int, interactive: Bool) -> some View {
        HStack(spacing: 0) {
            ForEach(1...5, id: \.self) { s in
                Button {
                    chosenStars = s
                    act { await store.rate(ticket, stars: s) }
                } label: {
                    Image(systemName: s <= chosen ? "star.fill" : "star")
                        .font(.system(size: 18, weight: .thin))
                        .foregroundStyle(s <= chosen ? c.accent : c.inkSoft)
                        .frame(width: 40, height: 44)
                }
                .buttonStyle(.plain)
                .disabled(busy || !interactive)
                .accessibilityLabel("\(s) of 5")
            }
        }
        .padding(.leading, -11)          // the first star's outline lines up with the text above
    }

    @ViewBuilder private var rated: some View {
        if let r = ticket.rating {
            stars(chosen: r, interactive: false)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Rated \(r) of 5")
        }
    }

    // MARK: timeline

    @ViewBuilder private var timeline: some View {
        if let events = ticket.timeline, events.count > 1 {
            VStack(alignment: .leading, spacing: Space.s) {
                Button { withAnimation(c.motionSpring) { showTimeline.toggle() } } label: {
                    HStack(spacing: 6) {
                        Text(showTimeline ? "Hide the timeline" : "Timeline")
                        Image(systemName: "chevron.down").font(.system(size: 10, weight: .medium)).rotationEffect(.degrees(showTimeline ? 180 : 0))
                    }
                    .font(.caption.weight(.medium)).foregroundStyle(c.ink2)
                    .frame(minHeight: 32)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                if showTimeline {
                    VStack(alignment: .leading, spacing: 7) {
                        ForEach(Array(events.enumerated()), id: \.offset) { _, e in
                            HStack(alignment: .firstTextBaseline, spacing: Space.m) {
                                Text(Date(timeIntervalSince1970: e.ts), style: .time)
                                    .font(.caption2.monospacedDigit()).foregroundStyle(c.inkFaint)
                                    .frame(width: 62, alignment: .leading)
                                Text(e.label).font(.caption).foregroundStyle(e.status == "escalated" ? c.gold : c.inkSoft)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                    .transition(.opacity)
                }
            }
        }
    }

    private func act(_ op: @escaping () async -> Bool) {
        Task {
            busy = true; failed = false
            let ok = await op()
            busy = false
            if ok { Haptics.success() } else { failed = true; chosenStars = nil; Haptics.alert() }
        }
    }
}
