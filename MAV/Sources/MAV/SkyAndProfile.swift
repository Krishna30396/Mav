import SwiftUI

/// Sky Island: live wind/weather, capacity, closures announced in advance.
/// Booking goes through the Residence Manager (DPR: amenities beyond Sky Island are full programme).
struct SkyIslandView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var slot = "Sunrise · 6:00 AM"
    @State private var guests = 2
    @State private var sent = false

    var c: Community { store.community }
    let slots = ["Sunrise · 6:00 AM", "Morning · 8:00 AM", "Sunset · 5:45 PM", "Evening · 7:30 PM"]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    Assets.image(c.skyImage).resizable().scaledToFill().frame(height: 220).frame(maxWidth: .infinity).clipped()
                        .clipShape(RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
                        .overlay(alignment: .topLeading) { SkyPill(sky: store.sky).foregroundStyle(.white).padding(Space.m) }

                    // One row of four when it fits, otherwise a 2 × 2 grid.
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: Space.m) { stats }
                        Grid(horizontalSpacing: Space.m, verticalSpacing: Space.m) {
                            GridRow { stat("wind", "\(store.sky.windKmh) km/h", "Wind"); stat("thermometer.medium", "\(store.sky.tempC)°", "Temp") }
                            GridRow { stat("aqi.low", "\(store.sky.aqi)", "AQI"); stat("person.2", "\(store.sky.capacityNow)/\(store.sky.capacityMax)", "People") }
                        }
                    }
                    Text(store.sky.note).font(.subheadline).foregroundStyle(c.inkSoft)

                    SectionTitle("Time", c)
                    VStack(spacing: 0) {
                        ForEach(slots, id: \.self) { s in
                            Button { slot = s; Haptics.tap() } label: {
                                HStack {
                                    Text(s).foregroundStyle(c.ink).multilineTextAlignment(.leading)
                                    Spacer(minLength: Space.s)
                                    Image(systemName: slot == s ? "checkmark.circle.fill" : "circle")
                                        .foregroundStyle(slot == s ? c.accent : c.inkSoft)
                                }
                                .padding(Space.l)
                                .frame(minHeight: 44)
                                .contentShape(Rectangle())
                            }
                            .accessibilityAddTraits(slot == s ? .isSelected : [])
                            if s != slots.last { Divider().padding(.leading, Space.l) }
                        }
                    }
                    .card(c)
                    Stepper("Guests: \(guests)", value: $guests, in: 1...6).padding(Space.l).card(c)

                    Button {
                        sent = true; Haptics.success()
                        Task { await store.send("Please book the \(c.skyName), \(slot), for \(guests).") }
                    } label: {
                        Text(sent ? "Sent to \(c.manager.short)" : "Request booking")
                            .font(.headline).frame(maxWidth: .infinity, minHeight: 44).padding(.vertical, Space.s)
                            .background(store.sky.status == "closed" ? Color.gray : c.accent, in: Capsule())
                            .foregroundStyle(.white)
                    }
                    .disabled(sent || store.sky.status == "closed")
                }
                .padding(Space.l)
            }
            .background(c.background)
            .navigationTitle(c.skyName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
        }
    }

    @ViewBuilder private var stats: some View {
        stat("wind", "\(store.sky.windKmh) km/h", "Wind")
        stat("thermometer.medium", "\(store.sky.tempC)°", "Temp")
        stat("aqi.low", "\(store.sky.aqi)", "AQI")
        stat("person.2", "\(store.sky.capacityNow)/\(store.sky.capacityMax)", "People")
    }

    private func stat(_ icon: String, _ value: String, _ label: String) -> some View {
        VStack(spacing: Space.xs) {
            Image(systemName: icon).foregroundStyle(c.accent)
            Text(value).font(.title3.weight(.semibold).monospacedDigit()).foregroundStyle(c.ink)
                .contentTransition(.numericText())
                .fixedSize()
            Text(label).font(.caption2).foregroundStyle(c.inkSoft).fixedSize()
        }
        .frame(maxWidth: .infinity).padding(.vertical, Space.m).card(c)
        .accessibilityElement(children: .combine)
    }
}

/// Moment 6: one account, homes in two communities. Switching redraws the whole world.
struct ProfileView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @ScaledMetric(relativeTo: .headline) private var avatarSize: CGFloat = 52

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            List {
                Section {
                    HStack(spacing: Space.m) {
                        Text(store.residentName.initials).font(.headline).foregroundStyle(.white)
                            .frame(width: avatarSize, height: avatarSize).background(store.community.accent.gradient, in: Circle())
                        VStack(alignment: .leading) {
                            Text(store.residentName).font(.headline)
                            Text("Owner").font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                Section("Your homes") {
                    ForEach(Community.all) { c in
                        Button {
                            Haptics.success()
                            dismiss()
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { store.switchCommunity(c) }
                        } label: {
                            HStack(spacing: Space.m) {
                                Assets.image(c.heroImage).resizable().scaledToFill().frame(width: avatarSize, height: avatarSize)
                                    .clipShape(RoundedRectangle(cornerRadius: Radius.s, style: .continuous))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(c.fullName).font(.headline).foregroundStyle(.primary)
                                    Text(c.home).font(.caption).foregroundStyle(.secondary)
                                }
                                Spacer(minLength: Space.s)
                                if c == store.community { Image(systemName: "checkmark").foregroundStyle(c.accent) }
                            }
                        }
                        .accessibilityAddTraits(c == store.community ? .isSelected : [])
                    }
                }
                Section {
                    TextField("http://192.168.1.10:5700", text: $store.consoleURL)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    HStack(spacing: Space.s) {
                        Circle().fill(store.connected ? StatusTone.good : StatusTone.bad).frame(width: 8, height: 8)
                        Text(store.connected ? "Live" : "Offline").font(.footnote)
                    }
                } header: { Text("Demo console") }
                Section {
                    Button("Sign out", role: .destructive) { store.signedIn = false; dismiss() }
                }
            }
            .navigationTitle("Profile")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
        }
    }
}
