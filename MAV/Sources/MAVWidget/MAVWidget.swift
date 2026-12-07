import WidgetKit
import SwiftUI
import ActivityKit
import MAVShared

@main
struct MAVWidgetBundle: WidgetBundle {
    var body: some Widget {
        MAVLiveActivity()
    }
}

private extension Color {
    init(hex: String) {
        var v: UInt64 = 0
        Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

struct MAVLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: MAVActivityAttributes.self) { context in
            LockScreenView(context: context)
                .dynamicTypeSize(...DynamicTypeSize.xxLarge)   // Live Activities have a fixed height
                .activityBackgroundTint(Color(hex: context.attributes.bgHex).opacity(0.92))   // the community's background
                .activitySystemActionForegroundColor(Color(hex: context.attributes.inkHex))   // warm ink, never pure white
        } dynamicIsland: { context in
            let accent = Color(hex: context.attributes.accentHex)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    if context.attributes.kind == .technician {
                    PersonMark(initials: context.state.initials, photo: context.state.photo, accent: accent, size: 40,
                               fallback: "wrench.and.screwdriver")
                    }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let eta = context.state.eta, context.attributes.kind == .technician {
                        (Text("by ") + Text(eta, style: .time))
                            .font(.subheadline.weight(.medium)).foregroundStyle(accent)
                            .lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: 84)
                    }
                }
                DynamicIslandExpandedRegion(.center) {
                    if context.attributes.kind == .technician {
                        Text(context.state.headline).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                            .foregroundStyle(Color(hex: context.attributes.inkHex))
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if context.attributes.kind == .guest {
                        GuestCard(context: context, size: 44)
                    } else {
                        Text(context.state.detail).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                    }
                }
            } compactLeading: {
                if context.attributes.kind == .guest {
                    PersonMark(initials: context.state.initials, photo: context.state.photo, accent: accent, size: 24, fallback: "person.fill")
                } else {
                    Image(systemName: "wrench.fill").foregroundStyle(accent)
                }
            } compactTrailing: {
                if let eta = context.state.eta, context.attributes.kind == .technician {
                    Text(eta, style: .time)
                        .lineLimit(1).minimumScaleFactor(0.6).frame(maxWidth: 56).foregroundStyle(accent)
                } else {
                    Text(compactLabel(context)).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(accent)
                }
            } minimal: {
                Image(systemName: context.attributes.kind == .guest ? "person.fill" : "wrench.fill").foregroundStyle(accent)
            }
        }
    }

    /// Same status words as the app's request steps.
    private func compactLabel(_ context: ActivityViewContext<MAVActivityAttributes>) -> String {
        if context.attributes.kind == .guest {
            switch context.state.status {
            case "approved": return "Let in"
            case "declined": return "Declined"
            default: return "At the gate"
            }
        }
        switch context.state.status {
        case "assigned": return "Assigned"
        case "arrived": return "Arrived"
        case "done": return "Fixed"
        default: return "On the way"
        }
    }
}

struct LockScreenView: View {
    let context: ActivityViewContext<MAVActivityAttributes>

    var body: some View {
        if context.attributes.kind == .guest {
            GuestCard(context: context, size: 48).padding(16)
        } else {
            technician
        }
    }

    private var technician: some View {
        let accent = Color(hex: context.attributes.accentHex)
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Text(context.attributes.community.uppercased())
                    .font(.caption2.weight(.bold)).tracking(1.5).foregroundStyle(accent)
                Spacer()
                if let eta = context.state.eta, context.attributes.kind == .technician {
                    (Text("by ") + Text(eta, style: .time))
                        .font(.subheadline.weight(.medium)).foregroundStyle(accent)
                        .lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            HStack(spacing: 12) {
                // the person, not a glyph: the technician's photo when the console has one, otherwise their monogram
                PersonMark(initials: context.state.initials, photo: context.state.photo, accent: accent, size: 44,
                           fallback: context.attributes.kind == .guest ? "person.fill" : "wrench.and.screwdriver.fill")
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.state.headline).font(.system(.headline, design: .serif).weight(.light)).foregroundStyle(Color(hex: context.attributes.inkHex))
                        .lineLimit(2).minimumScaleFactor(0.8)
                    Text(context.state.detail).font(.subheadline).foregroundStyle(Color(hex: context.attributes.inkHex).opacity(0.7))
                        .lineLimit(2).minimumScaleFactor(0.8)
                }
            }
        }
        .padding(16)
    }
}

/// The guest at the gate, centred: who (photo or initials), one line that says what is happening, one short line
/// under it, then Decline / Let in while they wait. After the answer: the same card, saying what happened.
struct GuestCard: View {
    let context: ActivityViewContext<MAVActivityAttributes>
    var size: CGFloat = 44
    var body: some View {
        let accent = Color(hex: context.attributes.accentHex)
        let ink = Color(hex: context.attributes.inkHex)
        let waiting = context.state.status == "waiting"
        VStack(spacing: 8) {
            ZStack(alignment: .bottomTrailing) {
                PersonMark(initials: context.state.initials, photo: context.state.photo, accent: accent, size: size, fallback: "person.fill")
                if !waiting {
                    Image(systemName: context.state.status == "approved" ? "checkmark.circle.fill" : "xmark.circle.fill")
                        .font(.system(size: size * 0.34)).foregroundStyle(context.state.status == "approved" ? accent : ink.opacity(0.6))
                        .background(Circle().fill(Color(hex: context.attributes.bgHex)).padding(1))
                        .offset(x: 3, y: 3)
                }
            }
            VStack(spacing: 2) {
                Text(context.state.headline).font(.system(.headline, design: .serif).weight(.regular)).foregroundStyle(ink)
                    .lineLimit(1).minimumScaleFactor(0.75)
                Text(context.state.detail).font(.footnote).foregroundStyle(ink.opacity(0.7))
                    .lineLimit(1).minimumScaleFactor(0.8)
            }
            .multilineTextAlignment(.center)
            if waiting {
                GuestButtons(id: context.attributes.refID, accent: accent, onAccent: Color(hex: context.attributes.onAccentHex), ink: ink)
                    .padding(.top, 2)
            }
        }
        .frame(maxWidth: .infinity)
    }
}

struct GuestButtons: View {
    let id: String
    let accent: Color
    let onAccent: Color
    let ink: Color
    var body: some View {
        // Links, not intent buttons: Button(intent:) needs App Intents metadata that the xtool (Linux) build can't
        // produce, so on the phone it did nothing. A link opens MAV, which sends the decision (MAVApp .onOpenURL).
        HStack(spacing: 10) {
            Link(destination: GuestLink.url(guestID: id, allow: false)) {
                Text("Decline").font(.subheadline.weight(.medium)).foregroundStyle(ink)
                    .frame(maxWidth: .infinity, minHeight: 36)
                    .background(Capsule().fill(accent.opacity(0.16)))
                    .overlay(Capsule().strokeBorder(accent.opacity(0.45), lineWidth: 1))
            }
            Link(destination: GuestLink.url(guestID: id, allow: true)) {
                Text("Let in").font(.subheadline.weight(.semibold)).foregroundStyle(onAccent)
                    .frame(maxWidth: .infinity, minHeight: 36)
                    .background(Capsule().fill(accent))
            }
        }
    }
}

/// A person on the lock screen: a small photo, or serif initials on a tinted disc (never a stock face).
struct PersonMark: View {
    let initials: String?
    let photo: Data?
    let accent: Color
    var size: CGFloat = 40
    let fallback: String
    var body: some View {
        ZStack {
            Circle().fill(accent.opacity(0.18))
            if let photo, let ui = UIImage(data: photo) {
                Image(uiImage: ui).resizable().scaledToFill().frame(width: size, height: size).clipShape(Circle())
            } else if let initials, !initials.isEmpty {
                Text(initials).font(.system(size: size * 0.38, weight: .regular, design: .serif)).foregroundStyle(accent)
                    .minimumScaleFactor(0.6)
            } else {
                Image(systemName: fallback).symbolVariant(.fill).foregroundStyle(accent)
            }
        }
        .frame(width: size, height: size)
        .overlay(Circle().strokeBorder(accent.opacity(0.4), lineWidth: 1))
        .accessibilityHidden(true)
    }
}
