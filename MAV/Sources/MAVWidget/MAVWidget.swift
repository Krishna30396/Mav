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
                .activityBackgroundTint(Color.black.opacity(0.82))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            let accent = Color(hex: context.attributes.accentHex)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: context.attributes.kind == .guest ? "person.crop.circle.badge.clock" : "wrench.and.screwdriver")
                        .font(.title2).foregroundStyle(accent)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let eta = context.state.eta, context.attributes.kind == .technician {
                        Text(timerInterval: Date.now...max(eta, .now), countsDown: true)
                            .monospacedDigit().font(.headline).foregroundStyle(accent)
                            .minimumScaleFactor(0.7).frame(maxWidth: 64)
                    } else {
                        Text(context.attributes.community).font(.caption.weight(.semibold)).foregroundStyle(accent)
                    }
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.headline).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if context.attributes.kind == .guest && context.state.status == "waiting" {
                        GuestButtons(id: context.attributes.refID, accent: accent)
                    } else {
                        Text(context.state.detail).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                    }
                }
            } compactLeading: {
                Image(systemName: context.attributes.kind == .guest ? "person.fill" : "wrench.fill").foregroundStyle(accent)
            } compactTrailing: {
                if let eta = context.state.eta, context.attributes.kind == .technician {
                    Text(timerInterval: Date.now...max(eta, .now), countsDown: true)
                        .monospacedDigit().minimumScaleFactor(0.7).frame(maxWidth: 44).foregroundStyle(accent)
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
                    Text(timerInterval: Date.now...max(eta, .now), countsDown: true)
                        .monospacedDigit().font(.title3.weight(.semibold)).foregroundStyle(accent)
                        .multilineTextAlignment(.trailing).minimumScaleFactor(0.7).frame(maxWidth: 80)
                }
            }
            HStack(spacing: 12) {
                ZStack {
                    Circle().fill(accent.opacity(0.18))
                    Image(systemName: context.attributes.kind == .guest ? "person.fill" : "wrench.and.screwdriver.fill")
                        .foregroundStyle(accent)
                }
                .frame(width: 40, height: 40)
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.state.headline).font(.headline).foregroundStyle(.white)
                        .lineLimit(2).minimumScaleFactor(0.8)
                    Text(context.state.detail).font(.subheadline).foregroundStyle(.white.opacity(0.7))
                        .lineLimit(2).minimumScaleFactor(0.8)
                }
            }
            if context.attributes.kind == .guest && context.state.status == "waiting" {
                GuestButtons(id: context.attributes.refID, accent: accent)
            }
        }
        .padding(16)
    }
}

struct GuestButtons: View {
    let id: String
    let accent: Color
    var body: some View {
        HStack(spacing: 10) {
            Button(intent: GuestDecisionIntent(guestID: id, allow: false)) {
                Text("Decline").frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered).tint(.white)
            Button(intent: GuestDecisionIntent(guestID: id, allow: true)) {
                Text("Let in").bold().frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent).tint(accent)
        }
    }
}
