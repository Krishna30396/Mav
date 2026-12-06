import SwiftUI

/// Concierge (mockup: "Concierge" chat). A person replies live from the console;
/// requests become tickets the resident can see in the thread. Sizes follow preview/app.html (#concierge).
struct ManagerChatView: View {
    @Environment(AppStore.self) private var store
    @State private var draft = ""
    @State private var callRequested = false
    @FocusState private var focused: Bool

    var c: Community { store.community }

    // as on the web twin, two only: a nudge on the open request (or a general "any updates"), then the community's news
    private var suggestions: [String] {
        let ticket = store.tickets.first(where: \.isOpen)
        let first = ticket.map { "Update on my \(($0.title.split(separator: ":").first.map(String.init) ?? $0.title).lowercased()) request" }
        return [first ?? "Any updates for me?", "What's new at \(c.name)?"]
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                TopBar(root: "Concierge", titleSize: 18) {
                    Menu {
                        Button(callRequested ? "Call requested" : "Ask \(c.manager.short) to call", systemImage: "phone") {
                            guard !callRequested else { return }
                            callRequested = true
                            Task { await store.send("Could you give me a call when you're free?") }
                        }
                        .disabled(callRequested)
                    } label: { NavIcon(systemName: "ellipsis") }
                    .accessibilityLabel("More")
                }
                .padding(.trailing, -2)
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 16) {
                            Bubble(text: store.manager.message ?? c.manager.intro, mine: false, ts: nil)
                            ForEach(store.chat) { m in
                                if m.from == "system" {
                                    SystemRow(message: m)
                                } else {
                                    Bubble(text: m.text, mine: m.from == "resident", ts: m.ts)
                                }
                            }
                            // what hasn't reached the console yet: sending, or not sent with a retry
                            ForEach(store.outbox) { o in
                                Bubble(text: o.text, mine: true, ts: o.ts, state: o.failed ? .failed : .sending) {
                                    Task { await store.retry(o.id) }
                                }
                            }
                            if store.managerTyping { TypingDots() }
                            Color.clear.frame(height: 1).id("end")
                        }
                        .padding(.horizontal, 23)
                        .padding(.top, 13)
                        .padding(.bottom, Space.l)
                        .contentColumn()
                    }
                    .scrollIndicators(.hidden)
                    .scrollDismissesKeyboard(.interactively)
                    .onChange(of: store.chat.count) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
                    .onChange(of: store.outbox.count) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
                    .onChange(of: store.managerTyping) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
                    .onChange(of: focused) { _, f in
                        if f { withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
                    }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) { composer }
            .background { ScreenBackground() }
            .toolbar(.hidden, for: .navigationBar)
            .onDisappear { focused = false }            // the tab bar itself hides on this tab (RootView)
        }
    }

    private var canSend: Bool { !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    /// The chips sit 12 pt above the composer, which rests just above the home indicator (no tab bar on this tab);
    /// as a bottom safe-area inset, the thread's last message always clears both (web .sugg / .composer).
    private var composer: some View {
        VStack(spacing: 12) {
            // each suggestion leaves once the resident has sent exactly that text, so the next one is still there to tap
            let remaining = suggestions.filter { s in
                !store.chat.contains { $0.from == "resident" && $0.text == s } && !store.outbox.contains { $0.text == s }
            }
            if !remaining.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Space.s) {
                        ForEach(remaining, id: \.self) { s in
                            // a tap sends it, as if typed and sent
                            Button(s) { Haptics.tap(); Task { await store.send(s) } }.buttonStyle(ChipButtonStyle())
                        }
                    }
                    .padding(.horizontal, Layout.side)
                }
            }
            // the mockup's composer: a capsule holding an attach button, the field and the champagne send button
            HStack(alignment: .bottom, spacing: 8) {
                Image(systemName: "paperclip")
                    .font(.system(size: 18, weight: .light))
                    .foregroundStyle(c.iconInk.mix(with: c.ink, by: 0.2))
                    .frame(width: 38, height: 38)
                    .background(Circle().fill(c.bg1.mix(with: c.glass, by: 0.15)))
                    .padding(.bottom, 2.5)
                    .accessibilityHidden(true)           // attachments aren't part of the demo yet
                TextField("Message", text: $draft, prompt: Text("Type a message…").foregroundStyle(c.inkFaint), axis: .vertical)
                    .lineLimit(1...4)
                    .focused($focused)
                    .font(.body)
                    .foregroundStyle(c.ink)
                    .padding(.horizontal, 16).padding(.vertical, 11)
                    .frame(minHeight: 43)
                    .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(c.field))
                Button {
                    let text = draft; draft = ""
                    Haptics.tap()
                    Task { await store.send(text) }
                } label: {
                    Image(systemName: "paperplane").symbolVariant(Theme.iconVariant)
                        .font(.system(size: 17, weight: .regular))
                        .foregroundStyle(c.onAccent)
                        .frame(width: 38, height: 38)
                        .background(Circle().fill(c.send))
                        .frame(minWidth: 44, minHeight: 44)
                        .contentShape(Rectangle())
                }
                .padding(.bottom, -0.5)
                .disabled(!canSend)
                .opacity(canSend ? 1 : 0.55)
                .accessibilityLabel("Send")
            }
            .padding(.leading, 9).padding(.trailing, 4).padding(.vertical, 5)
            .frame(minHeight: 53)
            .background {
                RoundedRectangle(cornerRadius: 27, style: .continuous).fill(c.composer)
                    .overlay(RoundedRectangle(cornerRadius: 27, style: .continuous).strokeBorder(c.line.opacity(0.06), lineWidth: 1))
                    .overlay(InnerEdge(shape: RoundedRectangle(cornerRadius: 27, style: .continuous), top: 0.13, color: c.line))
                    .shadow(color: c.bg1.opacity(0.88), radius: 18, y: -18)
            }
            .padding(.leading, 13).padding(.trailing, 10)
            .contentColumn()
        }
        .padding(.top, Space.s)
        .padding(.bottom, 14)                 // web .composer: 14 px above the safe area
    }
}

/// The Residence Manager beside their messages: their photo when the console has one; otherwise IRIS's lotus on a dark
/// disc (the mockup), or Wave's desk monogram (Wave has no lotus).
struct BrandAvatar: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        let m = store.manager
        if m.photoUrl != nil || !c.isSignature {
            PersonPhoto(m, size: 36)
        } else {
            Lotus(width: 29, height: 18, color: Theme.iconsFilled ? c.accent : c.iconInk.mix(with: c.accent, by: 0.2), lineWidth: 1)
                .padding(.top, -2)
                .frame(width: 36, height: 36)
                .background(Circle().fill(c.bg0.mix(with: .black, by: 0.2)))
                .overlay(Circle().strokeBorder(c.line.opacity(0.13), lineWidth: 1))
                .accessibilityHidden(true)
        }
    }
}

/// Manager messages: olive bubble with the brand avatar; resident messages: on the right. Time (and ✓✓) inside.
struct Bubble: View {
    enum Delivery { case delivered, sending, failed }
    @Environment(AppStore.self) private var store
    let text: String; let mine: Bool; let ts: Double?
    var state: Delivery = .delivered
    var onRetry: (() -> Void)? = nil
    var body: some View {
        if state == .failed, let onRetry {
            Button { Haptics.tap(); onRetry() } label: { bubble }
                .buttonStyle(PressStyle())
                .accessibilityHint("Not sent. Double-tap to try again.")
        } else {
            bubble
        }
    }

    @ViewBuilder private var bubble: some View {
        let c = store.community
        let shape = UnevenRoundedRectangle(topLeadingRadius: 18, bottomLeadingRadius: mine ? 18 : 5,
                                           bottomTrailingRadius: mine ? 5 : 18, topTrailingRadius: 18, style: .continuous)
        HStack(alignment: .center, spacing: 8) {
            if mine { Spacer(minLength: 56) } else { BrandAvatar() }
            VStack(alignment: .leading, spacing: 3) {
                Text(text)
                    .font(.footnote)
                    .foregroundStyle(c.ink.mix(with: c.ink2, by: 0.15))
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                if state == .failed {
                    HStack(spacing: 5) {
                        Image(systemName: "arrow.clockwise").font(.system(size: 9, weight: .semibold))
                        Text("Not sent · tap to try again")
                    }
                    .font(.caption2)
                    .foregroundStyle(c.inkSoft.mix(with: c.gold, by: 0.3))
                } else if state == .sending {
                    Text("Sending").font(.caption2).foregroundStyle(c.inkFaint)
                } else if let ts {
                    HStack(spacing: 18) {
                        Text(Date(timeIntervalSince1970: ts), style: .time)
                        if mine {
                            Spacer(minLength: 0)
                            Image(systemName: "checkmark").font(.system(size: 9, weight: .medium))
                                .overlay(Image(systemName: "checkmark").font(.system(size: 9, weight: .medium)).offset(x: 4))
                                .foregroundStyle(c.inkSoft.mix(with: c.accent, by: 0.1))
                                .padding(.trailing, 4)
                                .accessibilityLabel("Read")
                        }
                    }
                    .font(.caption2)
                    .foregroundStyle(c.inkFaint.mix(with: c.ink2, by: 0.05))
                }
            }
            .padding(.leading, 15).padding(.trailing, mine ? 19 : 15).padding(.top, 11).padding(.bottom, 9)
            .opacity(state == .sending ? 0.75 : 1)
            .background {
                if mine { shape.fill(c.bubbleMine).opacity(state == .delivered ? 1 : 0.8) }
                else {
                    shape.fill(LinearGradient(stops: [.init(color: c.bubbleThemFrom, location: 0), .init(color: c.bubbleThem, location: 0.45),
                                                      .init(color: c.bubbleThemTo, location: 1)], startPoint: .leading, endPoint: .trailing))
                }
            }
            if !mine { Spacer(minLength: 40) }
        }
        .transition(.move(edge: mine ? .trailing : .leading).combined(with: .opacity))
    }
}

/// "Meera has your request" rows: the chat turns into accountable bookings and requests, each with its live state.
struct SystemRow: View {
    @Environment(AppStore.self) private var store
    let message: ChatMessage
    var body: some View {
        let c = store.community
        let lines = self.lines(c)
        HStack(alignment: .top, spacing: Space.m) {
            LineIcon(systemName: icon, size: 18).padding(.top, 2)
            VStack(alignment: .leading, spacing: 3) {
                // the pill sits on the title line, so the subtitle has the full width
                HStack(alignment: .center, spacing: Space.s) {
                    Text(lines.title).font(.footnote.weight(.medium)).foregroundStyle(c.ink)
                        .lineLimit(1).minimumScaleFactor(0.85)
                        .layoutPriority(1)
                    Spacer(minLength: 0)
                    if let s = status { StatusPill(text: s.0, tone: s.1) }
                }
                if let sub = lines.subtitle {
                    Text(sub).font(.caption).foregroundStyle(c.inkSoft).lineLimit(1).minimumScaleFactor(0.85)
                }
            }
        }
        .padding(Space.m)
        .glass(radius: Radius.s)
        .accessibilityElement(children: .combine)
        .transition(.scale(scale: 0.95).combined(with: .opacity))
    }

    /// Two short lines instead of one long "·"-joined string: "Car wash · Tomorrow 7:00 AM" over
    /// "Valet team · Meera has your request".
    private func lines(_ c: Community) -> (title: String, subtitle: String?) {
        let who = c.manager.short, whoAtStart = c.manager.shortAtStart
        func compact(_ when: String?) -> String? { when.map { $0.replacingOccurrences(of: " · ", with: " ") }.flatMap { $0.isEmpty ? nil : $0 } }
        if let b = booking {
            // "Sky Island · sunrise for two" over "Tomorrow 6:30 AM · Meera confirmed your booking"
            let state: String = switch b.status ?? "confirmed" {
            case "requested": "\(who) is arranging it"
            case "cancelled": "booking cancelled"
            default: "\(who) confirmed your booking"
            }
            let sub = compact(b.when).map { "\($0) · \(state)" } ?? (state.prefix(1).uppercased() + state.dropFirst())
            return (b.title, sub)
        }
        if let t = ticket {
            let title = [t.title, compact(t.when)].compactMap { $0 }.joined(separator: " · ")
            let team = t.person?.name
            let done = message.text.hasPrefix("Done: ")
            let sub = done ? [team, "done"].compactMap { $0 }.joined(separator: " · ")
                           : (team.map { "\($0) · \(who) has your request" } ?? "\(whoAtStart) has your request")
            return (title, sub)
        }
        return (message.systemLine(c), nil)
    }

    private var booking: Booking? { message.bookingId.flatMap { id in store.bookings.first { $0.id == id } } }
    private var ticket: Ticket? { message.ticketID.flatMap { id in store.tickets.first { $0.id == id } } }

    private var icon: String {
        if let b = booking { return b.icon }
        if message.kind == "ticket" || ticket != nil { return "bell" }
        return "checkmark.seal"
    }

    /// The current state of what this row is about (it updates in place as the console moves it on).
    private var status: (String, Color?)? {
        if let b = booking {
            switch b.status ?? "confirmed" {
            case "requested": return ("Requested", nil)
            case "cancelled": return ("Cancelled", StatusTone.bad)
            default: return ("Confirmed", StatusTone.good)
            }
        }
        if let t = ticket {
            switch t.status {
            case "raised": return (t.isRepair ? "Raised" : "Received", nil)
            case "assigned": return (t.isRepair ? "Assigned" : "Confirmed", StatusTone.good)
            case "on_way": return ("On the way", nil)
            case "arrived": return ("Arrived", nil)
            case "done", "rated": return (t.isRepair ? "Fixed" : "Done", StatusTone.good)
            case "cancelled": return ("Cancelled", StatusTone.bad)
            default: return nil
            }
        }
        return nil
    }
}

struct TypingDots: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        HStack(alignment: .center, spacing: 8) {
            BrandAvatar()
            TimelineView(.animation) { t in
                HStack(spacing: 5) {
                    ForEach(0..<3) { i in
                        let phase = (t.date.timeIntervalSinceReferenceDate * 3 + Double(i) * 0.5).truncatingRemainder(dividingBy: 3)
                        Circle().fill(c.inkSoft).frame(width: 6, height: 6).opacity(phase < 1 ? 1 : 0.35)
                    }
                }
                .padding(.horizontal, Space.l).padding(.vertical, 14)
                .background(UnevenRoundedRectangle(topLeadingRadius: 18, bottomLeadingRadius: 5, bottomTrailingRadius: 18,
                                                   topTrailingRadius: 18, style: .continuous).fill(c.bubbleThem))
            }
        }
        .accessibilityLabel("\(c.manager.name) is typing")
    }
}

extension ChatMessage {
    /// System rows name a person, never a request ID: "Request created: Car · 2:00 PM" → "Meera has your request · Car · 2:00 PM".
    func systemLine(_ c: Community) -> String {
        let who = c.manager.shortAtStart
        let map: [(String, String)] = [
            ("Request created: ", "\(who) has your request · "),
            ("Booking confirmed: ", "\(who) confirmed your booking · "),
            ("Booking requested: ", "\(who) is arranging · "),
            ("Booking cancelled: ", "Booking cancelled · "),
            ("Done: ", "Done · "),
        ]
        for (prefix, lead) in map where text.hasPrefix(prefix) { return lead + text.dropFirst(prefix.count) }
        return text
    }
}
