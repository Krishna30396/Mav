import SwiftUI
import RealityKit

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

/// Moment 4: something needs fixing.
struct MyHomeView: View {
    @Environment(AppStore.self) private var store
    @State private var selected: Fixture?
    @State private var showReport = false

    var c: Community { store.community }
    var uses3D: Bool { c.tier == "Signature" }   // DPR: Signature = 3D, Premium = floor plan

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    ZStack(alignment: .bottomLeading) {
                        Group {
                            if uses3D { Home3DCard(c: c) }      // the full three.js flat, preloaded at sign-in
                            else { FloorPlan(selected: $selected, c: c) }
                        }
                        // fits an SE screen with the strip below; never taller than 360
                        .containerRelativeFrame(.vertical) { h, _ in min(360, h * 0.55) }
                        .background(c.surface)
                        .clipShape(RoundedRectangle(cornerRadius: Radius.l, style: .continuous))

                        if !uses3D { HStack(spacing: Space.s) {
                            Image(systemName: selected == nil ? "hand.tap" : "scope")
                            Text(selected.map { "\($0.name) · \($0.room)" } ?? "Tap what needs fixing")
                                .lineLimit(2)
                                .layoutPriority(1)
                            Spacer(minLength: Space.s)
                            if selected != nil {
                                Button("Report") { showReport = true }.font(.subheadline.weight(.semibold))
                                    .padding(.horizontal, Space.m).frame(minHeight: 44)
                                    .background(c.accent, in: Capsule()).foregroundStyle(.white)
                                    .fixedSize()
                            }
                        }
                        .font(.footnote)
                        .padding(Space.m)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
                        .padding(Space.m)
                        }
                    }

                    if !store.tickets.isEmpty {
                        SectionTitle("Requests", c)
                        ForEach(store.tickets.sorted { $0.createdTs > $1.createdTs }) { t in
                            TicketCard(ticket: t)
                        }
                    }
                }
                .padding(Space.l)
            }
            .background(c.background)
            .navigationTitle("My home")
            .sheet(isPresented: $showReport) {
                if let f = selected { ReportSheet(fixture: f) { selected = nil }.presentationDetents([.medium, .large]) }
            }
            .onChange(of: selected) { _, f in if f != nil { Haptics.tap() } }
        }
    }
}

// MARK: - 3D home (RealityKit, built procedurally until as-built models arrive from Raghava)

struct Home3D: View {
    @Binding var selected: Fixture?
    let accent: UIColor

    @State private var originals: [String: [any RealityKit.Material]] = [:]

    var body: some View {
        RealityView { content in
            content.camera = .virtual
            content.add(Self.buildApartment())
        } update: { content in
            // highlight the selected fixture
            guard let root = content.entities.first else { return }
            for f in HomeModel.fixtures {
                guard let e = root.findEntity(named: f.id) as? ModelEntity else { continue }
                if f.id == selected?.id {
                    e.model?.materials = [UnlitMaterial(color: accent)]
                } else if let m = Self.baseMaterial[f.id] {
                    e.model?.materials = [m]
                }
            }
        }
        .realityViewCameraControls(.orbit)
        .gesture(
            SpatialTapGesture().targetedToAnyEntity().onEnded { value in
                var e: Entity? = value.entity
                while let cur = e, HomeModel.fixture(cur.name) == nil { e = cur.parent }
                if let id = e?.name { selected = HomeModel.fixture(id) }
            }
        )
        .accessibilityLabel("3D model of your home. Tap a fixture to report it.")
    }

    static let baseMaterial: [String: SimpleMaterial] = [
        "pendant": SimpleMaterial(color: UIColor(white: 0.95, alpha: 1), roughness: 0.3, isMetallic: false),
        "ceiling": SimpleMaterial(color: UIColor(white: 0.97, alpha: 1), roughness: 0.4, isMetallic: false),
        "ac": SimpleMaterial(color: UIColor(white: 0.92, alpha: 1), roughness: 0.5, isMetallic: false),
        "tap": SimpleMaterial(color: UIColor(white: 0.75, alpha: 1), roughness: 0.15, isMetallic: true),
        "window": SimpleMaterial(color: UIColor(red: 0.72, green: 0.84, blue: 0.9, alpha: 1), roughness: 0.05, isMetallic: false),
        "switch": SimpleMaterial(color: UIColor(white: 0.98, alpha: 1), roughness: 0.4, isMetallic: false),
    ]

    @MainActor
    static func buildApartment() -> Entity {
        let root = Entity()
        let wall = SimpleMaterial(color: UIColor(red: 0.96, green: 0.94, blue: 0.91, alpha: 1), roughness: 0.9, isMetallic: false)
        let floor = SimpleMaterial(color: UIColor(red: 0.78, green: 0.68, blue: 0.56, alpha: 1), roughness: 0.6, isMetallic: false)
        let wood = SimpleMaterial(color: UIColor(red: 0.45, green: 0.32, blue: 0.22, alpha: 1), roughness: 0.5, isMetallic: false)
        let fabric = SimpleMaterial(color: UIColor(red: 0.55, green: 0.58, blue: 0.6, alpha: 1), roughness: 1, isMetallic: false)
        let stone = SimpleMaterial(color: UIColor(white: 0.88, alpha: 1), roughness: 0.3, isMetallic: false)

        func box(_ w: Float, _ h: Float, _ d: Float, _ m: SimpleMaterial, at p: SIMD3<Float>, r: Float = 0) -> ModelEntity {
            let e = ModelEntity(mesh: .generateBox(width: w, height: h, depth: d, cornerRadius: r), materials: [m])
            e.position = p; root.addChild(e); return e
        }

        // Shell: 8 m × 6 m living / dining / kitchen, walls 2.8 m (cut-away front and right walls)
        _ = box(8, 0.05, 6, floor, at: [0, -0.025, 0])
        _ = box(8, 2.8, 0.1, wall, at: [0, 1.4, -3])          // back wall
        _ = box(0.1, 2.8, 6, wall, at: [-4, 1.4, 0])          // left wall
        _ = box(3, 0.1, 0.1, wall, at: [2.5, 2.8, -3])         // lintel
        // Living: sofa, coffee table, rug
        _ = box(2.4, 0.45, 0.9, fabric, at: [-2.2, 0.225, -2.2], r: 0.08)
        _ = box(2.4, 0.5, 0.2, fabric, at: [-2.2, 0.7, -2.6], r: 0.08)
        _ = box(1.1, 0.35, 0.6, wood, at: [-2.2, 0.175, -1.0], r: 0.03)
        _ = box(3, 0.01, 2.2, SimpleMaterial(color: UIColor(red: 0.85, green: 0.82, blue: 0.76, alpha: 1), roughness: 1, isMetallic: false), at: [-2.2, 0.005, -1.4])
        // Dining
        _ = box(1.8, 0.05, 0.9, wood, at: [0.8, 0.75, -0.6], r: 0.02)
        for x: Float in [0.05, 1.55] { for z: Float in [-0.95, -0.25] { _ = box(0.05, 0.75, 0.05, wood, at: [x, 0.375, z]) } }
        // Kitchen counter along the back right
        _ = box(3, 0.9, 0.65, stone, at: [2.5, 0.45, -2.65])
        _ = box(3, 0.7, 0.4, wood, at: [2.5, 2.2, -2.78])

        // ---- Fixtures (tappable) ----
        func fixture(_ id: String, mesh: MeshResource, at p: SIMD3<Float>) {
            let e = ModelEntity(mesh: mesh, materials: [baseMaterial[id]!])
            e.name = id
            e.position = p
            e.generateCollisionShapes(recursive: false)
            e.components.set(InputTargetComponent())
            e.components.set(HoverEffectComponent())
            root.addChild(e)
        }
        fixture("pendant", mesh: .generateCylinder(height: 0.22, radius: 0.22), at: [0.8, 1.9, -0.6])
        let cord = ModelEntity(mesh: .generateCylinder(height: 0.8, radius: 0.008), materials: [SimpleMaterial(color: .darkGray, isMetallic: false)])
        cord.position = [0.8, 2.4, -0.6]; root.addChild(cord)
        fixture("ceiling", mesh: .generateCylinder(height: 0.06, radius: 0.35), at: [-2.2, 2.77, -1.4])
        fixture("ac", mesh: .generateBox(width: 1.0, height: 0.3, depth: 0.22, cornerRadius: 0.05), at: [-3.85, 2.3, -1.4])
        root.findEntity(named: "ac")?.orientation = simd_quatf(angle: .pi / 2, axis: [0, 1, 0])
        fixture("tap", mesh: .generateBox(width: 0.06, height: 0.3, depth: 0.06, cornerRadius: 0.02), at: [2.2, 1.05, -2.75])
        fixture("window", mesh: .generateBox(width: 2.2, height: 1.6, depth: 0.06), at: [-1.5, 1.5, -2.97])
        fixture("switch", mesh: .generateBox(width: 0.25, height: 0.12, depth: 0.03, cornerRadius: 0.01), at: [-0.4, 1.2, -2.94])

        // Lights
        let sun = DirectionalLight()
        sun.light.intensity = 2500
        sun.look(at: .zero, from: [3, 6, 4], relativeTo: nil)
        root.addChild(sun)
        let fill = PointLight()
        fill.light.intensity = 8000; fill.light.attenuationRadius = 12
        fill.position = [0, 2.6, 0]
        root.addChild(fill)

        root.position = [0, -1.2, 0]
        root.orientation = simd_quatf(angle: -.pi / 9, axis: [0, 1, 0])
        return root
    }
}

// MARK: - Floor plan (Premium tier)

struct FloorPlan: View {
    @Binding var selected: Fixture?
    let c: Community

    // normalised positions on the plan
    let spots: [(String, CGPoint)] = [("pendant", .init(x: 0.62, y: 0.55)), ("ceiling", .init(x: 0.25, y: 0.45)),
                                      ("ac", .init(x: 0.06, y: 0.4)), ("tap", .init(x: 0.8, y: 0.12)),
                                      ("window", .init(x: 0.3, y: 0.06)), ("switch", .init(x: 0.45, y: 0.1))]

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            ZStack {
                Canvas { ctx, size in
                    let r = CGRect(origin: .zero, size: size).insetBy(dx: 20, dy: 20)
                    ctx.stroke(Path(r), with: .color(c.ink.opacity(0.7)), lineWidth: 4)
                    var p = Path()
                    p.move(to: CGPoint(x: r.minX + r.width * 0.68, y: r.minY)); p.addLine(to: CGPoint(x: r.minX + r.width * 0.68, y: r.minY + r.height * 0.3))
                    p.move(to: CGPoint(x: r.minX, y: r.minY + r.height * 0.72)); p.addLine(to: CGPoint(x: r.minX + r.width * 0.45, y: r.minY + r.height * 0.72))
                    ctx.stroke(p, with: .color(c.ink.opacity(0.5)), lineWidth: 2)
                    ctx.draw(Text("Living").font(.caption).foregroundStyle(c.inkSoft), at: CGPoint(x: r.minX + r.width * 0.25, y: r.minY + r.height * 0.6))
                    ctx.draw(Text("Kitchen").font(.caption).foregroundStyle(c.inkSoft), at: CGPoint(x: r.minX + r.width * 0.84, y: r.minY + r.height * 0.22))
                    ctx.draw(Text("Dining").font(.caption).foregroundStyle(c.inkSoft), at: CGPoint(x: r.minX + r.width * 0.62, y: r.minY + r.height * 0.7))
                    ctx.draw(Text("Bedroom").font(.caption).foregroundStyle(c.inkSoft), at: CGPoint(x: r.minX + r.width * 0.22, y: r.minY + r.height * 0.88))
                }
                ForEach(spots, id: \.0) { id, pt in
                    Button { selected = HomeModel.fixture(id) } label: {
                        Circle().fill(selected?.id == id ? c.accent : c.accent.opacity(0.25))
                            .overlay(Circle().strokeBorder(c.accent, lineWidth: 2))
                            .frame(width: 26, height: 26)
                    }
                    .position(x: 20 + (w - 40) * pt.x, y: 20 + (h - 40) * pt.y)
                    .accessibilityLabel(HomeModel.fixture(id)?.name ?? id)
                }
            }
        }
    }
}

// MARK: - Report sheet

struct ReportSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let fixture: Fixture
    var onDone: () -> Void
    @State private var issue: String?
    @State private var note = ""

    var c: Community { store.community }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Where", value: "\(fixture.room) · \(c.home)")
                }
                Section("What's wrong?") {
                    ForEach(fixture.issues, id: \.self) { i in
                        Button { issue = i; Haptics.tap() } label: {
                            HStack { Text(i).foregroundStyle(.primary); Spacer(); if issue == i { Image(systemName: "checkmark").foregroundStyle(c.accent) } }
                        }
                    }
                }
                Section("Note (optional)") {
                    TextField("e.g. started this morning", text: $note, axis: .vertical)
                }
                Section {
                    Button {
                        Haptics.success()
                        let title = "\(fixture.name): \((issue ?? fixture.issues[0]).lowercased())"
                        Task { await store.raiseTicket(title: title, location: "\(fixture.room) · \(c.home)", category: fixture.category, note: note) }
                        onDone(); dismiss()
                    } label: { Text("Send request").frame(maxWidth: .infinity).bold() }
                    .disabled(issue == nil)
                }
            }
            .navigationTitle(fixture.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarLeading) { Button("Cancel") { dismiss() } } }
        }
    }
}

// MARK: - Visible accountability: technician, live ETA, SLA

struct TicketCard: View {
    @Environment(AppStore.self) private var store
    let ticket: Ticket
    var c: Community { store.community }
    let steps = ["Raised", "Assigned", "On the way", "Arrived", "Fixed"]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(ticket.title).font(.headline).foregroundStyle(c.ink)
                    Text(ticket.location).font(.caption).foregroundStyle(c.inkSoft)
                }
                .layoutPriority(1)
                Spacer(minLength: Space.s)
                Text("#\(ticket.id.suffix(4))").font(.caption.monospaced()).foregroundStyle(c.inkSoft).fixedSize()
            }

            // progress
            HStack(spacing: Space.xs) {
                ForEach(0..<steps.count, id: \.self) { i in
                    Capsule().fill(i <= min(ticket.stepIndex, 4) ? c.accent : c.ink.opacity(0.1)).frame(height: 4)
                }
            }
            .accessibilityHidden(true)
            Text(steps[min(ticket.stepIndex, 4)]).font(.caption.weight(.semibold))
                .foregroundStyle(ticket.isOpen ? c.accent : StatusTone.good)

            if let tech = ticket.tech {
                HStack(spacing: Space.m) {
                    Avatar(initials: tech.initials, community: c, size: 36)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(tech).font(.subheadline.weight(.semibold)).foregroundStyle(c.ink)
                        if let role = ticket.techRole { Text(role).font(.caption).foregroundStyle(c.inkSoft) }
                    }
                    .layoutPriority(1)
                    Spacer(minLength: Space.s)
                    if let eta = ticket.eta, ["assigned", "on_way"].contains(ticket.status) {
                        VStack(alignment: .trailing, spacing: 0) {
                            Text(timerInterval: Date.now...max(eta, .now), countsDown: true)
                                .font(.title3.weight(.semibold).monospacedDigit()).foregroundStyle(c.accent)
                                .multilineTextAlignment(.trailing)
                            Text("ETA").font(.caption2).foregroundStyle(c.inkSoft)
                        }
                        .fixedSize()
                    }
                }
            }

            if ticket.isOpen {
                Label { Text("Due by ") + Text(ticket.slaDue, style: .time) } icon: { Image(systemName: "clock") }
                    .font(.caption).foregroundStyle(c.ink)
            } else if ticket.status == "done" {
                ViewThatFits(in: .horizontal) {
                    HStack {
                        Text("How did we do?").font(.subheadline)
                        Spacer(minLength: Space.s)
                        stars
                    }
                    VStack(alignment: .leading, spacing: Space.xs) {
                        Text("How did we do?").font(.subheadline)
                        stars
                    }
                }
            } else if let r = ticket.rating {
                HStack(spacing: 2) {
                    ForEach(0..<r, id: \.self) { _ in Image(systemName: "star.fill") }
                    Text("Rated").padding(.leading, Space.xs)
                }
                .font(.caption).foregroundStyle(c.accent)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Rated \(r) of 5")
            }
        }
        .padding(Space.l)
        .card(c)
        .animation(c.motionSpring, value: ticket.status)
    }

    private var stars: some View {
        HStack(spacing: 0) {
            ForEach(1...5, id: \.self) { s in
                Button { Task { await store.rate(ticket, stars: s) } } label: {
                    Image(systemName: "star").foregroundStyle(c.accent).frame(width: 44, height: 44)
                }
                .accessibilityLabel("\(s) of 5")
            }
        }
    }
}
