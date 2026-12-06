import SwiftUI

/// Moment 6: one account, homes in two communities. Switching redraws the whole world.
/// Also the resident's linked records (family and vehicles, from the console's profile).
struct ProfileView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var showConsole = false        // presenter-only: long-press the monogram
    @FocusState private var consoleFocused: Bool

    var body: some View {
        @Bindable var store = store
        let c = store.community
        let profile = store.profile
        ScrollView {
            VStack(alignment: .leading, spacing: Layout.section) {
                SheetHeader(title: "Profile", closeLabel: "Done").padding(.horizontal, -Layout.side)
                HStack(spacing: Space.l) {
                    Monogram(initials: profile?.resident?.initials ?? store.residentName.initials, size: 64)
                        .onLongPressGesture { showConsole.toggle() }
                        .accessibilityAddTraits(.isButton)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(store.residentName).display(TypeScale.title, relativeTo: .title).foregroundStyle(c.ink)
                        Text("\(profile?.resident?.role ?? "Owner") · \(store.homeLabel)").font(.caption).foregroundStyle(c.inkSoft)
                        if let phone = profile?.resident?.phoneMasked {
                            Text(phone).font(.caption.monospacedDigit()).foregroundStyle(c.inkFaint)
                        }
                    }
                }

                VStack(alignment: .leading, spacing: Space.m) {
                    Overline("Your homes")
                    ForEach(Community.all) { home in
                        Button {
                            // the current home: nothing to switch (and nothing to tear down)
                            guard home != c else { Haptics.tap(); return }
                            Haptics.success()
                            dismiss()
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { store.switchCommunity(home) }
                        } label: {
                            HStack(spacing: Space.l) {
                                Photo(name: home.homeThumb).frame(width: 56, height: 56)
                                    .clipShape(RoundedRectangle(cornerRadius: Radius.thumb, style: .continuous))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(home.fullName).heading(relativeTo: .headline).foregroundStyle(c.ink)
                                    Text("\(home == c ? store.homeLabel : home.home) · \(home.tier)").font(.caption).foregroundStyle(c.inkSoft)
                                }
                                .layoutPriority(1)
                                Spacer(minLength: Space.s)
                                if home == c { Image(systemName: "checkmark").foregroundStyle(c.accent) }
                            }
                            .padding(.leading, 12).padding(.trailing, 18).padding(.vertical, 12)
                            .glass(radius: Radius.tile)
                        }
                        .buttonStyle(PressStyle())
                        .accessibilityAddTraits(home == c ? .isSelected : [])
                    }
                }

                if let family = profile?.family, !family.isEmpty {
                    VStack(alignment: .leading, spacing: Space.m) {
                        Overline("Family")
                        list(family.map { f in
                            AnyView(HStack(spacing: 14) {
                                PersonPhoto(initials: f.initials ?? f.name.initials, photoUrl: f.photoUrl, size: 40)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(f.name).font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                                    if let r = f.relation { Text(r).font(.caption).foregroundStyle(c.inkSoft) }
                                }
                                Spacer(minLength: 0)
                            })
                        })
                    }
                }

                if let vehicles = profile?.vehicles, !vehicles.isEmpty {
                    VStack(alignment: .leading, spacing: Space.m) {
                        Overline("Vehicles")
                        list(vehicles.map { v in
                            AnyView(HStack(alignment: .top, spacing: 14) {
                                LineIcon(systemName: "car", size: 22).frame(width: 40, height: 40)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("\(v.make) \(v.model)").font(.subheadline.weight(.medium)).foregroundStyle(c.ink)
                                    Text([v.colour, v.plate].compactMap { $0 }.joined(separator: " · ")).font(.caption.monospacedDigit()).foregroundStyle(c.inkSoft)
                                    if let p = v.parking { Text(p).font(.caption).foregroundStyle(c.inkFaint) }
                                }
                                .layoutPriority(1)
                                Spacer(minLength: 0)
                            })
                        })
                    }
                }

                if showConsole { VStack(alignment: .leading, spacing: Space.m) {
                    Overline("Demo console") {
                        StatusDot(text: store.connected ? "Live" : "Offline", color: store.connected ? StatusTone.good : StatusTone.bad)
                    }
                    TextField("Console address", text: $store.consoleURL, prompt: Text(AppStore.defaultConsole).foregroundStyle(c.inkFaint))
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .submitLabel(.go)
                        .focused($consoleFocused)
                        .onSubmit { store.applyConsoleURL() }
                        .foregroundStyle(c.ink)
                        .padding(.horizontal, Space.l).frame(minHeight: 52)
                        .glass(radius: Radius.m)
                    HStack(alignment: .firstTextBaseline) {
                        Text(store.connected ? "Connected to \(store.activeConsole)" : "Trying \(store.activeConsole), then \(AppStore.defaultConsole)")
                            .font(.caption).foregroundStyle(c.inkSoft)
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: Space.s)
                        Button("Connect") { consoleFocused = false; store.applyConsoleURL() }
                            .font(.subheadline.weight(.medium)).foregroundStyle(c.accent).frame(minHeight: 44)
                    }
                } }

                Button("Sign out") { store.signOut(); dismiss() }
                    .buttonStyle(.secondary)
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, Space.xl)
            .contentColumn()
        }
        .scrollIndicators(.hidden)
    }

    /// Rows in one glass list with hairlines between them.
    private func list(_ rows: [AnyView]) -> some View {
        let c = store.community
        return VStack(spacing: 0) {
            ForEach(rows.indices, id: \.self) { i in
                rows[i]
                    .padding(.leading, 12).padding(.trailing, 16).padding(.vertical, 10)
                    .accessibilityElement(children: .combine)
                if i < rows.count - 1 { Rectangle().fill(c.line.opacity(0.10)).frame(height: 1) }
            }
        }
        .glass(radius: Radius.tile)
    }
}
