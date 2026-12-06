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
                    PersonMark(initials: context.state.initials, photo: context.state.photo, accent: accent, size: 40,
                               fallback: context.attributes.kind == .guest ? "person.crop.circle.badge.clock" : "wrench.and.screwdriver")
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let eta = context.state.eta, context.attributes.kind == .technician {
                        (Text("by ") + Text(eta, style: .time))
                            .font(.subheadline.weight(.medium)).foregroundStyle(accent)
                            .lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: 84)
                    } else {
                        Text(context.attributes.community).font(.caption.weight(.semibold)).foregroundStyle(accent)
                    }
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.headline).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                        .foregroundStyle(Color(hex: context.attributes.inkHex))
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if context.attributes.kind == .guest && context.state.status == "waiting" {
                        GuestButtons(id: context.attributes.refID, accent: accent, onAccent: Color(hex: context.attributes.onAccentHex),
                                     ink: Color(hex: context.attributes.inkHex))
                    } else {
                        Text(context.state.detail).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                    }
                }
            } compactLeading: {
                Image(systemName: context.attributes.kind == .guest ? "person.fill" : "wrench.fill").foregroundStyle(accent)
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
        if context.attributes.kind == .guest { return "Gate" }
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
        let accent = Color(hex: context.attributes.accentHex)
        VStack(alignment: .leading, spacing: 10) {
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
            if context.attributes.kind == .guest && context.state.status == "waiting" {
                GuestButtons(id: context.attributes.refID, accent: accent, onAccent: Color(hex: context.attributes.onAccentHex),
                             ink: Color(hex: context.attributes.inkHex))
            }
        }
        .padding(16)
    }
}

struct GuestButtons: View {
    let id: String
    let accent: Color
    let onAccent: Color
    let ink: Color
    var body: some View {
        HStack(spacing: 10) {
            Button(intent: GuestDecisionIntent(guestID: id, allow: false)) {
                Text("Decline").frame(maxWidth: .infinity).foregroundStyle(ink)
            }
            .buttonStyle(.bordered).tint(accent).buttonBorderShape(.capsule)
            Button(intent: GuestDecisionIntent(guestID: id, allow: true)) {
                Text("Let in").bold().frame(maxWidth: .infinity).foregroundStyle(onAccent)
            }
            .buttonStyle(.borderedProminent).tint(accent).buttonBorderShape(.capsule)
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
