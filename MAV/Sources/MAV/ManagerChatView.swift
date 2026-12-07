import SwiftUI
import PhotosUI

/// Concierge (mockup: "Concierge" chat). A person replies live from the console;
/// requests become tickets the resident can see in the thread. Sizes follow preview/app.html (#concierge).
struct ManagerChatView: View {
    @Environment(AppStore.self) private var store
    @State private var draft = ""
    @State private var callRequested = false
    @State private var showManager = false
    @State private var showAttach = false
    @State private var showPicker = false
    @State private var showReport = false
    @State private var pick: PhotosPickerItem?
    @State private var sendingPhoto = false
    @FocusState private var focused: Bool

    var c: Community { store.community }

    // one useful nudge: an update on the open request, or a general "any updates"
    private var suggestions: [String] {
        let ticket = store.tickets.first(where: \.isOpen)
        let first = ticket.map { t in
            t.title.contains(":") ? "Update on my \((t.title.split(separator: ":").first.map(String.init) ?? t.title).lowercased()) request"
                                  : "Update on my latest request"
        }
        return [first ?? "Any updates for me?"]
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                header
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 16) {
                            ConciergeIntroCard()
                            Bubble(text: store.manager.message ?? c.manager.intro, mine: false, ts: nil)
                            ForEach(Array(store.chat.enumerated()), id: \.element.id) { i, m in
                                if m.from == "system" {
                                    SystemRow(message: m)
                                } else {
                                    // the mark once per run of her manager's replies (the intro bubble above counts)
                                    let prev = i == 0 ? "manager" : store.chat[i - 1].from
                                    Bubble(text: m.text, mine: m.from == "resident", ts: m.ts,
                                           showMark: !(prev != "resident" && prev != "system"))
                                }
                            }
                            // what hasn't reached the console yet: sending, or not sent with a retry
                            ForEach(store.outbox) { o in
                                Bubble(text: o.text, mine: true, ts: o.ts, state: o.failed ? .failed : .sending) {
                                    Task { await store.retry(o.id) }
                                }
                            }
                            if sendingPhoto { Bubble(text: "A photo", mine: true, ts: nil, state: .sending) }
                            if let note = deliveryNote {
                                Text(note).font(.caption2).foregroundStyle(c.inkSoft)
                                    .frame(maxWidth: .infinity, alignment: .trailing)
                                    .padding(.top, -8).padding(.trailing, 4)
                                    .transition(.opacity)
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
            .sheet(isPresented: $showManager) { ManagerSheet(callRequested: callRequested, onCall: requestCall).themedSheet(c) }
            .confirmationDialog("Add to your message", isPresented: $showAttach, titleVisibility: .visible) {
                Button("Add a photo") { showPicker = true }
                Button("Report something in your home") { showReport = true }
            }
            .photosPicker(isPresented: $showPicker, selection: $pick, matching: .images, photoLibrary: .shared())
            .onChange(of: pick) { _, item in if let item { Task { await sendPhoto(item) } } }
            .sheet(isPresented: $showReport) {
                NavigationStack { MyResidenceView() }.themedSheet(c)
            }
        }
    }

    /// Her residence manager in the header: the IRIS mark, name and hours (tap for the details), and a call button.
    private var header: some View {
        let m = store.manager
        return HStack(spacing: 4) {
            HomeBackButton()
            Button { Haptics.tap(); showManager = true } label: {
                HStack(spacing: 10) {
                    BrandAvatar(size: 32)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(m.name).font(.callout.weight(.medium)).foregroundStyle(c.ink).lineLimit(1)
                        Text("\(c.isSignature ? "Residence Manager" : c.manager.role) · \(hours)").font(.caption2).foregroundStyle(c.inkSoft).lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel("\(m.name), Residence Manager. Details")
            Button { requestCall() } label: {
                Image(systemName: "phone").font(.system(size: 18, weight: .light)).foregroundStyle(c.ink)
                    .frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .accessibilityLabel(callRequested ? "Call requested" : "Call \(m.firstName)")
        }
        .frame(minHeight: 44)
        .padding(.leading, Layout.side - 13).padding(.trailing, Layout.side - 10)
    }

    /// "on site 8 AM – 10 PM"
    private var hours: String { c.manager.presence.components(separatedBy: " · ").last ?? c.manager.presence }

    private func requestCall() {
        Haptics.tap()
        guard !callRequested else { return }
        callRequested = true
        Task { await store.send("Could you give me a call when you're free?") }
    }

    /// Under her last message, once it has reached the console: delivered and when it will be seen, then seen
    /// while they reply. Nothing once they have answered.
    private var deliveryNote: String? {
        guard store.outbox.isEmpty, !sendingPhoto, let last = store.chat.last(where: { $0.from != "system" }), last.from == "resident" else { return nil }
        let m = c.manager
        if store.managerTyping { return "Seen · \(m.shortAtStart) is replying" }
        return "Delivered · " + ConciergeHours.whenSeen(m)
    }

    private func sendPhoto(_ item: PhotosPickerItem) async {
        pick = nil
        guard let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data),
              let jpeg = img.jpegData(compressionQuality: 0.8) else { return }
        sendingPhoto = true
        let url = await store.uploadPhoto(jpeg, kind: "chat")
        sendingPhoto = false
        if let url { await store.send("Photo: \(url)") }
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
            if draft.isEmpty {
                HStack(spacing: 8) {
                    quick("photo", "Add a photo") { showPicker = true }
                    quick("exclamationmark.bubble", "Report something") { showReport = true }
                }
                .padding(.horizontal, 22)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            if !remaining.isEmpty {
                // plain text links in soft, separated by " · " (no pills); a tap sends it, as if typed and sent
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Array(remaining.enumerated()), id: \.element) { i, s in
                            if i > 0 { Text("·").font(.footnote).foregroundStyle(c.inkFaint).accessibilityHidden(true) }
                            Button { Haptics.tap(); Task { await store.send(s) } } label: {
                                Text(s).font(.footnote).foregroundStyle(c.inkSoft).frame(minHeight: 44).contentShape(Rectangle())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    .padding(.horizontal, 22)
                }
            }
            // the mockup's composer: a capsule holding an attach button, the field and the champagne send button
            HStack(alignment: .bottom, spacing: 8) {
                Button { Haptics.tap(); focused = false; showAttach = true } label: {
                    Image(systemName: "plus")
                        .font(.system(size: 18, weight: .light))
                        .foregroundStyle(c.iconInk.mix(with: c.ink, by: 0.2))
                        .frame(width: 38, height: 38)
                        .background(Circle().fill(c.bg1.mix(with: c.glass, by: 0.15)))
                }
                .padding(.bottom, 2.5)
                .accessibilityLabel("Add")
                TextField("Message", text: $draft, prompt: Text("Message \(c.manager.short)").foregroundStyle(c.inkFaint), axis: .vertical)
                    .lineLimit(1...4)
                    .focused($focused)
                    .font(.body)
                    .foregroundStyle(c.ink)
                    .padding(.leading, 16).padding(.trailing, 40).padding(.vertical, 11)
                    .frame(minHeight: 43)
                    .overlay(alignment: .bottomTrailing) {
                        Button { Haptics.tap(); showPicker = true } label: {
                            Image(systemName: "camera").font(.system(size: 16, weight: .light)).foregroundStyle(c.inkSoft)
                                .frame(width: 40, height: 43).contentShape(Rectangle())
                        }
                        .accessibilityLabel("Photo")
                    }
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

extension ManagerChatView {
    /// A quiet pill above the composer: an icon and two or three words.
    fileprivate func quick(_ icon: String, _ label: String, _ action: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); focused = false; action() } label: {
            HStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: 13, weight: .regular))
                Text(label).font(.footnote)
            }
            .foregroundStyle(c.ink2)
            .padding(.horizontal, 13).frame(height: 34)
            .background(Capsule().fill(c.field))
            .overlay(Capsule().strokeBorder(c.line.opacity(0.08), lineWidth: 1))
            .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

/// Whether the concierge is on now, and when a message sent now will be seen.
enum ConciergeHours {
    static func isOpen(_ m: Community.Manager, at date: Date = .now) -> Bool {
        guard let from = m.openFrom, let to = m.openTo else { return true }
        let h = Calendar.current.component(.hour, from: date)
        return h >= from && h < to
    }
    static func clock(_ h: Int) -> String { h == 0 ? "12 AM" : h < 12 ? "\(h) AM" : h == 12 ? "12 PM" : "\(h - 12) PM" }
    /// "Meera usually replies in about 5 min" / "Meera will see it at 8 AM"
    static func whenSeen(_ m: Community.Manager) -> String {
        if isOpen(m) { return "\(m.shortAtStart) usually replies in about \(m.replyMinutes) min" }
        return "\(m.shortAtStart) will see it at \(clock(m.openFrom ?? 8))"
    }
}

/// The top of the thread: who you are talking to, centred: their photo, name and role, whether they are on now and
/// how soon they reply, and their hours. A person, not a system.
struct ConciergeIntroCard: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        let c = store.community
        let m = store.manager
        let open = ConciergeHours.isOpen(c.manager)
        VStack(spacing: 6) {
            Group {
                if m.photoUrl != nil { PersonPhoto(m, size: 72) } else { BrandAvatar(size: 72) }
            }
            .padding(.bottom, 6)
            Text(m.name).heading(relativeTo: .headline).foregroundStyle(c.ink)
            Text(c.isSignature ? "Your Residence Manager" : c.manager.role).font(.caption).foregroundStyle(c.inkSoft)
            HStack(spacing: 6) {
                Circle().fill(open ? StatusTone.good : c.inkFaint).frame(width: 7, height: 7)
                Text(open ? "Available now · replies in about \(c.manager.replyMinutes) min"
                          : "Away now · back at \(ConciergeHours.clock(c.manager.openFrom ?? 8))")
            }
            .font(.caption).foregroundStyle(c.ink2)
            .padding(.top, 4)
            Text(c.manager.presence).font(.caption2).foregroundStyle(c.inkFaint)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 18)
        .accessibilityElement(children: .combine)
    }
}

/// The Residence Manager beside their messages: their photo when the console has one; otherwise the MAV mark on a
/// dark disc, or Wave's desk monogram.
struct BrandAvatar: View {
    @Environment(AppStore.self) private var store
    var size: CGFloat = 36
    var body: some View {
        let c = store.community
        let m = store.manager
        if m.photoUrl != nil {
            PersonPhoto(m, size: size)
        } else {
            // MAV's own mark, champagne on a dark disc (the app is MAV; IRIS is the community)
            MAVWordmark(width: size * 0.6)
                .frame(width: size, height: size)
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
    var showMark = true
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
            if !mine, c.isSignature {
                if showMark { BrandAvatar() } else { Color.clear.frame(width: 36, height: 1) }
            }
            VStack(alignment: .leading, spacing: 3) {
                if text.hasPrefix("Photo: "), let url = store.mediaURL(String(text.dropFirst(7))) {
                    AsyncImage(url: url) { img in img.resizable().scaledToFill() } placeholder: { c.field }
                        .frame(width: 200, height: 150)
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .padding(.leading, -8).padding(.top, -4)
                        .accessibilityLabel("Photo")
                } else {
                Text(text)
                    .font(.footnote)
                    .foregroundStyle(c.ink.mix(with: c.ink2, by: 0.15))
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                }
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
            // at most 78% of the thread's width, hers against the right edge
            .containerRelativeFrame(.horizontal, alignment: mine ? .trailing : .leading) { w, _ in w * 0.78 }
            .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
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
        VStack(spacing: 7) {
            Text(line(c))
                .font(.system(size: 12)).foregroundStyle(c.inkSoft)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            // a request's progress: received → confirmed → on the way → arrived → done
            if let t = ticket, t.status != "cancelled" {
                let steps = ["raised", "assigned", "on_way", "arrived", "done"]
                let at = (t.status == "rated" ? 4 : steps.firstIndex(of: t.status) ?? 0)
                HStack(spacing: 4) {
                    ForEach(0..<steps.count, id: \.self) { i in
                        Capsule().fill(i <= at ? c.accent : c.line.opacity(0.14)).frame(width: 30, height: 3)
                    }
                }
                .animation(.easeOut(duration: 0.3), value: at)
                .accessibilityLabel("Step \(at + 1) of \(steps.count)")
            }
        }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 6)
            .contentTransition(.opacity)
            .transition(.opacity)
    }

    /// "Request sent · Kitchen tap · Received", "Booking · Sky Island sunrise · Confirmed"; it updates in place.
    private func line(_ c: Community) -> String {
        if let t = ticket { return "Request sent · \(t.subject) · \(t.liveLabel)" }
        if let b = booking { return "Booking · \(b.title) · \(status?.0 ?? "Confirmed")" }
        return message.systemLine(c)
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
            if c.isSignature { BrandAvatar() }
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

/// Her residence manager's details (Wave: the concierge desk): where, when and what for, and a call. Opened from the
/// Concierge header and from the line under Home's residence card.
struct ManagerSheet: View {
    @Environment(AppStore.self) private var store
    let callRequested: Bool
    let onCall: () -> Void

    var body: some View {
        let c = store.community
        let m = store.manager
        let hours = c.manager.presence.components(separatedBy: " · ").last ?? c.manager.presence
        VStack(alignment: .leading, spacing: Space.l) {
            HStack(spacing: 14) {
                BrandAvatar(size: 52)
                VStack(alignment: .leading, spacing: 3) {
                    Text(m.name).heading(relativeTo: .title2).foregroundStyle(c.ink)
                    Text(c.isSignature ? "Residence Manager" : c.manager.role).font(.subheadline).foregroundStyle(c.inkSoft)
                }
            }
            // key and value on the page, values right-aligned, a hairline under each
            VStack(spacing: 0) {
                fact("Where", c.manager.presence.components(separatedBy: " · ").first ?? "", c)
                fact("Hours", hours.replacingOccurrences(of: "on site ", with: ""), c)
                fact("For", "Your home, the \(c.skyName) and your guests", c)
            }
            Button(callRequested ? "\(c.manager.shortAtStart) will call you shortly" : "Ask \(c.manager.short) to call") { onCall() }
                .buttonStyle(.primary).disabled(callRequested)
        }
        .padding(.horizontal, 22).padding(.vertical, Layout.side + 4)       // every left edge at 22
        .presentationDetents([.height(360)])
    }

    private func fact(_ k: String, _ v: String, _ c: Community) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(k).font(.subheadline).foregroundStyle(c.inkSoft)
            Spacer(minLength: 12)
            Text(v).font(.subheadline).foregroundStyle(c.ink).multilineTextAlignment(.trailing)
        }
        .padding(.vertical, 12)
        .overlay(alignment: .bottom) { Rectangle().fill(c.line.opacity(0.09)).frame(height: 1) }
    }
}
