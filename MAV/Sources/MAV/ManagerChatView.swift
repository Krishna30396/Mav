import SwiftUI

/// Moment 2: ask the Residence Manager. A person replies live from the console;
/// requests become tickets the resident can see in the thread.
struct ManagerChatView: View {
    @Environment(AppStore.self) private var store
    @State private var draft = ""
    @FocusState private var focused: Bool

    var c: Community { store.community }

    private var suggestions: [String] { ["Car wash tomorrow morning", "\(c.skyName) at sunrise for two", "Hold my parcels this week"] }

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: Space.m) {
                        header
                        Bubble(text: c.manager.intro, mine: false, c: c, ts: nil)
                        ForEach(store.chat) { m in
                            if m.from == "system" {
                                SystemRow(message: m, c: c)
                            } else {
                                Bubble(text: m.text, mine: m.from == "resident", c: c, ts: m.ts)
                            }
                        }
                        if store.managerTyping { TypingDots(c: c) }
                        Color.clear.frame(height: 1).id("end")
                    }
                    .padding(Space.l)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: store.chat.count) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
                .onChange(of: store.managerTyping) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
            }
            .background(c.background)
            .safeAreaInset(edge: .bottom) { composer }
            .toolbar(.hidden, for: .navigationBar)
        }
    }

    private var header: some View {
        HStack(spacing: Space.m) {
            Avatar(initials: c.manager.initials, community: c, size: 48)
            VStack(alignment: .leading, spacing: 2) {
                Text(c.manager.name).font(.headline).foregroundStyle(c.ink)
                HStack(spacing: Space.xs) {
                    Circle().fill(store.connected ? StatusTone.good : StatusTone.bad).frame(width: 6, height: 6)
                    Text(c.manager.role).font(.caption).foregroundStyle(c.inkSoft)
                }
            }
        }
        .padding(.bottom, Space.s)
    }

    private var composer: some View {
        VStack(spacing: Space.s) {
            if store.chat.filter({ $0.from == "resident" }).isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Space.s) {
                        ForEach(suggestions, id: \.self) { s in
                            Button(s) { draft = s; focused = true }
                                .font(.footnote).padding(.horizontal, Space.m).frame(minHeight: 44)
                                .background(c.accentSoft, in: Capsule()).foregroundStyle(c.ink)
                        }
                    }
                    .padding(.horizontal, Space.l)
                }
            }
            HStack(spacing: Space.s) {
                TextField("Ask for anything", text: $draft, axis: .vertical)
                    .lineLimit(1...4)
                    .focused($focused)
                    .padding(.horizontal, Space.m).padding(.vertical, Space.s)
                    .frame(minHeight: 44)
                    .background(c.surface, in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
                Button {
                    let text = draft; draft = ""
                    Haptics.tap()
                    Task { await store.send(text) }
                } label: {
                    Image(systemName: "arrow.up").font(.headline).foregroundStyle(.white)
                        .frame(width: 44, height: 44).background(c.accent, in: Circle())
                }
                .disabled(draft.trimmingCharacters(in: .whitespaces).isEmpty)
                .accessibilityLabel("Send")
            }
            .padding(.horizontal, Space.l)
        }
        .padding(.vertical, Space.s)
        .background(.bar)
    }
}

struct Bubble: View {
    let text: String; let mine: Bool; let c: Community; let ts: Double?
    var body: some View {
        HStack {
            if mine { Spacer(minLength: 48) }
            VStack(alignment: mine ? .trailing : .leading, spacing: Space.xs) {
                Text(text)
                    .font(.body)
                    .foregroundStyle(mine ? .white : c.ink)
                    .padding(.horizontal, Space.m).padding(.vertical, Space.s)
                    .background(mine ? AnyShapeStyle(c.accent) : AnyShapeStyle(c.surface),
                                in: RoundedRectangle(cornerRadius: Radius.m, style: .continuous))
                if let ts {
                    Text(Date(timeIntervalSince1970: ts), style: .time).font(.caption2).foregroundStyle(c.inkSoft)
                }
            }
            if !mine { Spacer(minLength: 48) }
        }
        .transition(.move(edge: mine ? .trailing : .leading).combined(with: .opacity))
    }
}

/// "Request created" rows: the chat turns into accountable tickets.
struct SystemRow: View {
    let message: ChatMessage; let c: Community
    var body: some View {
        HStack(spacing: Space.s) {
            Image(systemName: "checkmark.circle.fill").foregroundStyle(StatusTone.good)
            Text(message.text).font(.footnote.weight(.medium)).foregroundStyle(c.ink)
            Spacer()
        }
        .padding(Space.m)
        .background(c.accentSoft.opacity(0.6), in: RoundedRectangle(cornerRadius: Radius.s, style: .continuous))
        .transition(.scale(scale: 0.95).combined(with: .opacity))
    }
}

struct TypingDots: View {
    let c: Community
    var body: some View {
        TimelineView(.animation) { t in
            HStack(spacing: Space.xs) {
                ForEach(0..<3) { i in
                    let phase = (t.date.timeIntervalSinceReferenceDate * 3 + Double(i) * 0.5).truncatingRemainder(dividingBy: 3)
                    Circle().fill(c.inkSoft).frame(width: 7, height: 7).opacity(phase < 1 ? 1 : 0.35)
                }
            }
            .padding(.horizontal, Space.m).padding(.vertical, Space.m)
            .background(c.surface, in: Capsule())
        }
        .accessibilityLabel("\(c.manager.name) is typing")
    }
}
