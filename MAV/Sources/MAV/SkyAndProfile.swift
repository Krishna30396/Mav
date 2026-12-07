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
                    ResidentAvatar(size: 64)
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

                VStack(alignment: .leading, spacing: 0) {
                    Overline("Your homes").padding(.leading, 4).padding(.bottom, 9)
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
                            .padding(.leading, 4).padding(.trailing, 2).padding(.vertical, 12)
                            .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                        .accessibilityAddTraits(home == c ? .isSelected : [])
                    }
                }

                if let family = profile?.family, !family.isEmpty {
                    VStack(alignment: .leading, spacing: 9) {
                        Overline("Family").padding(.leading, 4)
                        list(family.map { f in
                            // the name on the left, the relation right-aligned
                            AnyView(HStack(spacing: 14) {
                                PersonPhoto(initials: f.initials ?? f.name.initials, photoUrl: f.photoUrl, size: 40)
                                Text(f.name).font(.subheadline.weight(.medium)).foregroundStyle(c.ink).lineLimit(1)
                                    .layoutPriority(1)
                                Spacer(minLength: Space.s)
                                if let r = f.relation { Text(r).font(.footnote).foregroundStyle(c.inkSoft).lineLimit(1) }
                            })
                        })
                    }
                }

                if let vehicles = profile?.vehicles, !vehicles.isEmpty {
                    VStack(alignment: .leading, spacing: 9) {
                        Overline("Vehicles").padding(.leading, 4)
                        list(vehicles.map { v in
                            // the car and its plate on the left; its bay right-aligned ("B2 · Bay 15", EV charger under it)
                            AnyView(HStack(spacing: 14) {
                                LineIcon(systemName: "car", size: 22).frame(width: 40, height: 40)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("\(v.make) \(v.model)").font(.subheadline.weight(.medium)).foregroundStyle(c.ink).lineLimit(1)
                                    if let plate = v.plate { Text(plate).font(.caption.monospacedDigit()).foregroundStyle(c.inkSoft).lineLimit(1) }
                                }
                                .layoutPriority(1)
                                Spacer(minLength: Space.s)
                                if let p = v.parking {
                                    VStack(alignment: .trailing, spacing: 2) {
                                        Text(Self.bay(p)).font(.footnote).foregroundStyle(c.inkSoft).lineLimit(1)
                                        if p.contains("EV") { Text("EV charger").font(.caption2).foregroundStyle(c.inkFaint) }
                                    }
                                }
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

                // a plain text row in soft, not a button slab
                Button { store.signOut(); dismiss() } label: {
                    Text("Sign out").font(.subheadline).foregroundStyle(c.inkSoft)
                        .padding(.leading, 4)
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
            .padding(.horizontal, Layout.side)
            .padding(.bottom, store.tabBarSpace + 24)          // clear of the tab bar, plus 24
            .contentColumn()
        }
        .scrollIndicators(.hidden)
    }

    /// "B2 · Bay 15" from "Basement B2 · Bay 15 (EV charger)", "B1 · Bay 212" from "Basement 1 · Bay 212" (never "1 · Bay").
    static func bay(_ parking: String) -> String {
        var s = parking.replacingOccurrences(of: " (EV charger)", with: "")
        if let r = s.range(of: "Basement ") {
            let rest = s[r.upperBound...]
            s.replaceSubrange(r, with: rest.first == "B" ? "" : "B")
        }
        return s
    }

    /// Rows on the page, no panel, with hairlines between them (as on Home).
    private func list(_ rows: [AnyView]) -> some View {
        let c = store.community
        return VStack(spacing: 0) {
            ForEach(rows.indices, id: \.self) { i in
                rows[i]
                    .padding(.leading, 4).padding(.trailing, 2).padding(.vertical, 9)
                    .frame(minHeight: 58)
                    .accessibilityElement(children: .combine)
                Rectangle().fill(c.line.opacity(0.09)).frame(height: 1)       // under every row
            }
        }
    }
}
