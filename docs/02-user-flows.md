# MAV POC: user flows

One section per SOW moment (3.1 to 3.6). Labels follow the glossary in `01-information-architecture.md`. Console steps are written as **Staff action**. Sample people: resident Ananya Rao, IRIS Tower 2 · Residence 3201; Residence Manager Meera Iyer; technician Ravi Kumar (Electrician).

Shared rules for every flow:

- **Offline.** The Home status pill shows "Offline". Reading cached content still works. Any send (message, request, invite, decision) is kept in an outbox and shown as "Sending…". After 10 seconds without a reply it shows "Not sent. Tap to retry". Nothing is silently dropped. (Today `AppStore.post` ignores errors.)
- **Loading.** First load shows placeholder skeletons for no more than 1 second, then cached data. There is no full-screen spinner after sign-in.
- **Error.** Inline, next to the thing that failed, in plain words, with one action (Retry, or Call the desk).
- **Notifications** open the matching screen (deep links, IA 2.4).

---

## 3.1 First open

**Trigger.** Ananya opens MAV for the first time.
**Preconditions.** Her phone number is linked to IRIS Tower 2 · 3201 in the platform, with family and vehicles. A Residence Manager is assigned. Device has Face ID set up.

### Happy path

| # | Screen | Resident action | System response |
|---|---|---|---|
| 1 | Sign in (IRIS imagery, MAV signature) | Enters phone number | Platform looks up the number. Shows "Welcome to IRIS. We found your home: Tower 2 · Residence 3201." |
| 2 | Verify | Enters the 6-digit code sent by SMS | Code checked. First device only. |
| 3 | Create passkey | Taps "Continue with passkey", Face ID | Passkey created and registered for the account. Later sign-ins skip steps 2 and 3: phone number, then Face ID. |
| 4 | Welcome | None (about 2 s) | "Good evening, Ananya." The greeting follows the time of day. The IRIS world loads: copper and ivory, New York serif, tower imagery, slow spring motion. |
| 5 | Residence Manager introduction | Reads, taps "Take me home" | Meera's photograph, name, "Your Residence Manager", short message. |
| 6 | Home | Scrolls | Today's plans, Notices, Sky Island card with live wind and weather. Notification permission prompt appears here, after the welcome, with one line on why (guest arrivals, technician updates). Live Activities are allowed by default. |

### States

| State | What the resident sees |
|---|---|
| Empty: no plans today | "Nothing planned. Ask Meera for anything." |
| Empty: no notices | Notices section hidden |
| Loading | Sign in: button shows progress. Home: skeleton cards, then content |
| Offline at sign-in | "You're offline. Connect to sign in for the first time." Returning users with a valid session open to cached Home |
| Offline on Home | Pill "Offline". Sky Island shows the last reading with "Updated 14 min ago" |
| Error: number not linked | "This number isn't linked to a Raghava home. Check the number, or call the IRIS desk." with Call |
| Error: wrong or expired code | Inline under the code field, "Send a new code" |
| Error: Face ID cancelled | "Sign-in was cancelled." Button stays. Passcode fallback is offered by iOS |
| Error: weather feed down | Sky Island card shows status from the console, wind and temperature hidden, "Live weather unavailable" |
| Success | Home, signed in. Session kept in Keychain |

### Edge cases

- Number linked to two homes (IRIS and Wave): sign in opens the home marked primary (IRIS in the demo). Both appear under Profile > Your homes.
- Device without biometrics: passkey falls back to device passcode.
- Resident re-installs: phone number, then the existing passkey from iCloud Keychain. No code needed.
- Residence Manager changes later: the introduction is shown again once, for the new person.

### Lock screen, Dynamic Island, notifications

None during sign-in. After it: no notification for the welcome itself.

```mermaid
sequenceDiagram
    actor R as Resident
    participant App as MAV app
    participant P as Platform (identity)
    R->>App: Open MAV, enter phone number
    App->>P: Look up number
    P-->>App: Linked: IRIS, Tower 2 · 3201
    App->>P: Request SMS code (first device)
    R->>App: Enter code
    App->>P: Verify code
    R->>App: Continue with passkey (Face ID)
    App->>P: Register passkey
    P-->>App: Session, resident, home, family, vehicles, community tokens
    App->>R: Welcome by name, Residence Manager introduction
    App->>P: Load Home: plans, notices, Sky Island status
    P-->>App: Data (weather from live feed)
    App->>R: Home screen
```

---

## 3.2 Ask the Residence Manager

**Trigger.** Ananya wants a car wash tomorrow and a sunrise slot on the Sky Island for two.
**Preconditions.** Signed in. Console open with the Residence Manager inbox.

### Happy path

| # | Screen | Actor | Action | System response |
|---|---|---|---|---|
| 1 | Chat (or Home > "Ask Meera") | Resident | Types "Car wash tomorrow morning, and sunrise on the Sky Island for two on Saturday", sends | Bubble appears at once with "Sent". |
| 2 | Console inbox | System | | Message appears on the console within 1 second. |
| 3 | Console | **Staff action** | Meera replies "Done. Car wash at 8, and I've held sunrise for two." | Reply appears in Chat with a typing indicator first. Notification if the app is in the background. |
| 4 | Console | **Staff action** | Creates a booking (Sky Island, Sat 6:00 AM, 2 guests) and a service request (Car wash, tomorrow 8:00 AM, Car care) from the conversation | Chat shows a booking card ("Sunrise on the Sky Island · Sat 6:00 AM · 2 guests · Confirmed") and a request card ("Car wash · Assigned · Valet team"). |
| 5 | Home | Resident | Opens Home | Both appear in Today's plans or the coming days. The request status shows on its card. |
| 6 | Chat | Resident | Taps the request card | Request detail: status, who, attended-by time. |
| 7 | Chat | System | Staff move the car wash through On the way, Fixed | The request card in the thread updates in place. A notification is sent for each change. |

Alternate entry: Home > Sky Island > choose slot and guests > "Request a booking". This posts a structured message into Chat ("Please book the Sky Island, Sunrise 6:00 AM, Saturday, for 2."). From there it follows steps 2 to 5.

### States

| State | What the resident sees |
|---|---|
| Empty thread | Residence Manager's intro message and three suggestions |
| Sending | Bubble with "Sending…" |
| Waiting for a reply | "Usually replies in 2 min" in the header. Typing dots only when staff are actually typing (today they show as soon as the resident sends) |
| Offline | Message stays in the outbox. "Not sent. Tap to retry" |
| Error: send failed | Same as offline, with Retry |
| Success | Booking and request cards, and Today's plans updated |

### Edge cases

- **Sky Island closed or limited for wind** at the requested time: Staff reply with an alternative. The booking card shows "Not available: high wind forecast" and an offered slot. The Sky Island sheet disables "Request a booking" when the status is closed.
- **Capacity full**: Staff offer the next slot. The booking stays "Requested" until confirmed.
- **Resident cancels**: "Cancel" on booking detail sends a cancellation message. Status becomes Cancelled after staff confirm.
- **Request with no technician yet** (car wash created with only a team name): the Now card must not say "Technician is on the way" while the status is Assigned with no ETA. (Today `NowCard` does this for any `assigned` ticket.)
- **Switching world mid-conversation**: each community has its own thread. On return to IRIS the thread is as left. Notifications from the inactive world still arrive, titled with the community name.
- **Two requests in one message**: staff create two objects. Each gets its own card.

### Lock screen, Dynamic Island, notifications

| Event | Surface | Text |
|---|---|---|
| Staff reply | Notification (thread: chat) | Title "Meera Iyer", body = the message |
| Booking confirmed | Notification | "IRIS · Booking confirmed" / "Sunrise on the Sky Island, Sat 6:00 AM, 2 guests" |
| Request status | Notification | "Car wash" / "The valet team is on the way" |

No Live Activity for chat or bookings in the POC.

```mermaid
sequenceDiagram
    actor R as Resident
    participant App as MAV app
    participant P as Platform (messaging, tickets)
    participant C as POC Console
    actor S as Staff (Meera)
    R->>App: Send "car wash + sunrise for two"
    App->>P: Message
    P-->>C: New message (live)
    S->>C: Reply
    C->>P: Message
    P-->>App: Reply (WebSocket / push)
    App->>R: Reply bubble, notification if backgrounded
    S->>C: Create booking + service request
    C->>P: Booking, Ticket
    P-->>App: Booking card, request card
    App->>R: Chat cards, Today's plans on Home
    S->>C: Update request status
    P-->>App: Status change
    App->>R: Card updates, notification
```

---

## 3.3 A guest arrives

**Trigger.** Ananya expects her friend Arjun this evening.
**Preconditions.** Signed in. Notifications and Live Activities allowed. Console open with the building simulator.

### Happy path

| # | Screen | Actor | Action | System response |
|---|---|---|---|---|
| 1 | Home > Invite a guest | Resident | Enters name "Arjun Mehta", phone, today 7 to 9 PM, optional note | Invite created. Status Invited. |
| 2 | Share sheet | Resident | Sends the invitation link by Messages or WhatsApp | The link opens a web page for Arjun: host name, IRIS address, time window, gate directions, invite code. |
| 3 | Home | System | | Today's plans shows "Arjun Mehta · expected 7 to 9 PM". |
| 4 | Console simulator | **Staff action** | "Guest arrives at gate" for this invite (Gate 2) | Platform sets status At the gate. Push starts a Live Activity on the phone, even when MAV is closed. |
| 5 | Lock screen / Dynamic Island | Resident | Sees "Arjun Mehta is at Gate 2 · Invited for 7 to 9 PM". Taps **Let in** without unlocking the app | Decision sent. Live Activity changes to "Arjun let in · Lift is waiting at the lobby, your floor only" and ends after 8 seconds. |
| 6 | Console | System | | Shows "Let in by resident, 7:12 PM". |
| 7 | Guests | Resident | Opens later | Arjun under Past, "Let in 7:12 PM". |

If the app is open, the Gate banner appears at the top of any screen with the same two buttons.

### States

| State | What the resident sees |
|---|---|
| Empty | Guests: "No guests expected. Invite someone and we'll tell the gate." |
| Loading | Invite button shows progress. Link created before the share sheet opens |
| Offline when inviting | "You're offline. We'll create the invite when you reconnect." Share waits for the link |
| Offline when deciding | The Live Activity keeps its buttons and shows "Couldn't reach MAV. Try again, or the desk will call you." It does not end until the platform confirms. (Today the intent ends the activity even if the request failed.) |
| Error: link creation failed | Inline Retry on the invite sheet |
| Success | Live Activity confirms. Guest moved to Past |

### Edge cases

- **Guest declined.** Resident taps Decline. The Live Activity shows "Arjun declined · The desk has been told" and ends. The console shows "Declined by resident". The guest is not let in. Guest detail shows Declined.
- **Walk-in, no invite.** Gate event for someone not invited. The Live Activity says "Rahul at Gate 2 · Not on your guest list" and adds the gate photo if the simulator sends one. Same two buttons.
- **No response.** After 5 minutes the console shows "No response" and the desk can call. The Live Activity goes stale at 10 minutes and shows "The desk is handling this".
- **Decided elsewhere.** The desk lets the guest in after calling the resident. The Live Activity updates to "Let in by the desk" and ends.
- **Two guests at once.** Each has its own Live Activity. (Today the model holds one guest per community.)
- **Arrives outside the window.** Treated as an invited guest with the line "Expected 7 to 9 PM, arrived 6:40 PM".
- **Invite cancelled.** Resident cancels in Guest detail. The link page shows "This invitation was cancelled". A later gate event is treated as a walk-in.
- **Switching world with a guest waiting.** The Live Activity shows the community name ("IRIS · MAV") and stays. Deciding works from either world.
- **Live Activities turned off.** A time-sensitive notification with Let in / Decline actions is sent instead.

### Lock screen, Dynamic Island, notifications

| Surface | Content |
|---|---|
| Lock screen Live Activity | Community name + MAV, guest icon, "Arjun Mehta is at Gate 2", detail line, Decline / Let in buttons. Accent = community accent |
| Dynamic Island, compact | Leading: person icon. Trailing: "Gate" |
| Dynamic Island, expanded | Name, detail, Decline / Let in |
| Dynamic Island, minimal | Person icon |
| After decision | "Arjun let in" or "Arjun declined", ends in 8 s |
| Notification | Only if Live Activities are off (fallback with actions) |

```mermaid
sequenceDiagram
    actor R as Resident
    participant App as MAV app
    participant P as Platform (access, notifications)
    participant Sim as Building simulator
    participant C as POC Console
    actor G as Guest
    R->>App: Invite Arjun, 7 to 9 PM
    App->>P: Create invite
    P-->>App: Invitation link
    R->>G: Share link (Messages / WhatsApp)
    C->>Sim: Staff action: guest arrives at Gate 2
    Sim->>P: Gate event (invite id)
    P-->>App: APNs push-to-start Live Activity
    App->>R: Lock screen + Dynamic Island: Let in / Decline
    alt Let in
        R->>P: Let in (Live Activity intent)
        P-->>C: Let in by resident
        P-->>App: Push update: let in, then end
    else Decline
        R->>P: Decline
        P-->>C: Declined by resident
        P-->>App: Push update: declined, then end
    else No response in 5 min
        P-->>C: No response, desk calls
    end
```

---

## 3.4 Something needs fixing

**Trigger.** The dining pendant light does not switch on.
**Preconditions.** Signed in to IRIS. The 3D model of the home type is loaded. Console open.

### Happy path

| # | Screen | Actor | Action | System response |
|---|---|---|---|---|
| 1 | My Home | Resident | Orbits the 3D home (furnished view), taps the pendant light | Fixture highlights in the accent colour. Selection bar: "Pendant light · Dining", "Report". |
| 2 | Report a problem | Resident | Picks "Not switching on", adds a photo (optional), taps "Raise request" | Request created with fixture id, room and 3D position. Sheet closes. Requests list shows it as Raised. Line: "Attended by 4:30 PM". |
| 3 | Console | System | | Ticket appears with location, photo and SLA countdown. |
| 4 | Console | **Staff action** | Assigns Ravi Kumar, ETA 12 min | Request: Assigned. Technician photo, name, role, live ETA countdown. Live Activity starts. |
| 5 | Console | **Staff action** | On the way, then Arrived | Request detail and Live Activity update live. Notification on Arrived. |
| 6 | Console | **Staff action** | Marks fixed with a completion photo and note | Request: Fixed. Completion photo shown. Live Activity ends with "Fixed · tap to confirm". Now card on Home: "Fixed: Pendant light. Confirm and rate". |
| 7 | Confirm and rate | Resident | Taps "Yes, it's fixed", 5 stars, optional comment | Request: Confirmed. The console shows the confirmation and rating. |

Wave: the same flow on the floor plan. The resident taps a hotspot instead of a 3D fixture.

### States

| State | What the resident sees |
|---|---|
| Empty | No requests section. Hint bar: "Drag to look around. Tap what needs fixing." |
| Loading model | Placeholder plan outline with "Loading your home". If the model fails, offer the floor plan |
| Offline | Model works (bundled). "Raise request" queues in the outbox, marked "Waiting to send" |
| Error: photo upload failed | Request is still raised. The photo shows "Not uploaded · Retry" |
| Success | Request detail with full history |

### Edge cases

- **SLA lapses.** No staff action until the attended-by time passes. The platform escalates on its own. The console shows "Escalated to MAV and Raghava leadership" with the time. The resident's request shows "Escalated · MAV and Raghava leadership have been told" and a notification is sent. The status stays as it was. Escalation is a flag, not a status.
- **Not fixed.** At step 7 the resident taps "Not fixed". Status Reopened, with a note box. The ticket returns to the console at the top of the queue. The SLA restarts from the reopen time.
- **ETA passes without arrival.** The countdown shows "Running late". It does not go negative. Staff can set a new ETA.
- **Technician reassigned.** New photo and name. Notification "Suresh will attend instead".
- **Duplicate.** An open request already exists for the same fixture. The Report sheet shows "You already reported this at 2:10 PM" with "View request" and "Report anyway".
- **Fixture not in the model.** "Something else" in the selection bar opens the Report sheet with a room picker and a free-text item.
- **Switching world mid-request.** IRIS requests are not shown in Wave. The technician Live Activity stays on the lock screen, branded IRIS. Opening it switches back to IRIS and to Request detail.
- **Resident never confirms.** After 48 hours the request auto-confirms without a rating. The console shows "Auto-confirmed".

### Lock screen, Dynamic Island, notifications

| Event | Surface | Content |
|---|---|---|
| Assigned | Live Activity starts (push) | "Ravi Kumar is on the way", "Pendant light · Dining", ETA countdown, technician photo |
| On the way | Live Activity update | Same, ETA refreshed |
| Arrived | Live Activity update + notification | "Ravi Kumar has arrived", ETA hidden |
| Fixed | Live Activity ends after 20 s + notification | "Fixed · tap to confirm and rate" |
| Escalated | Notification | "Pendant light: escalated. MAV and Raghava leadership have been told." |
| Dynamic Island compact | Wrench icon, ETA countdown | |

```mermaid
stateDiagram-v2
    [*] --> Raised: resident taps fixture, raises request
    Raised --> Assigned: staff action, technician + ETA
    Assigned --> OnTheWay: staff action
    OnTheWay --> Arrived: staff action
    Assigned --> Arrived: staff action
    Arrived --> Fixed: staff action, completion photo
    Fixed --> Confirmed: resident confirms and rates
    Fixed --> Reopened: resident says not fixed
    Reopened --> Assigned: staff action
    Fixed --> Confirmed: no answer in 48 h
    Confirmed --> [*]
    note right of Raised
        Escalated flag is set by the platform
        if attended-by time passes before Arrived.
        It can be set in Raised, Assigned or On the way.
    end note
```

---

## 3.5 The Promise Ledger

**Trigger.** Ananya wants to see what Raghava promised for her home and tower.
**Preconditions.** Signed in. Ledger items with evidence are loaded for Tower 2 · 3201.

### Happy path

| # | Screen | Actor | Action | System response |
|---|---|---|---|---|
| 1 | Promises | Resident | Opens the tab | Summary: "18 of 18 delivered" for your home and Tower 2. Items grouped by category. Scope filter: All, Your home, Tower, Community. |
| 2 | Promises | Resident | Taps "Air-conditioning in every room" (Home specification) | Promise detail: Delivered, scope, detail, signed off by MEP Lead on 21 Nov 2026, evidence list. |
| 3 | Promise detail | Resident | Taps "Commissioning sheet (PDF)" | Evidence viewer, full screen, pinch to zoom, share. |
| 4 | Promise detail | Resident | Taps "Raise a query", writes "The study unit is noisy. Was it tested?", sends | A query card appears in Chat, linked to the promise. Promise detail shows "Query open · sent 3:05 PM". |
| 5 | Console | **Staff action** | Query appears in the inbox, tagged with the promise. Staff answer | Answer appears in Chat under the query card. Promise detail shows "Answered". Notification. |

### States

| State | What the resident sees |
|---|---|
| Empty | "Your Promise Ledger will appear here once Raghava signs it off." (Not expected in the demo) |
| Loading | Skeleton rows. Evidence thumbnails load lazily |
| Offline | Cached list and detail. Evidence files that were not opened before show "Available when online". Query queues in the outbox |
| Error: evidence file fails | "Couldn't open this file. Retry" in the viewer |
| Success | Query sent and visible in Chat |

### Edge cases

- **Item not yet delivered.** The model allows "In progress" with an expected date. The demo data is all Delivered, as the SOW describes.
- **Query already open.** The button reads "View your query" and opens Chat at the card. A second query is allowed.
- **Several evidence files.** Listed in order: certificate, photos, reports.
- **Wave.** Same screen, Wave items and tokens. Tower filter uses Wave tower numbers.
- **Query sent, then world switched.** The query belongs to the IRIS thread. The answer notification says "IRIS · Query answered".

### Lock screen, Dynamic Island, notifications

| Event | Surface | Content |
|---|---|---|
| Query answered | Notification | "IRIS · Query answered" / "Air-conditioning in every room: …" |

No Live Activity.

```mermaid
flowchart TD
    A[Promises tab] --> B{Filter scope}
    B --> C[Grouped by category]
    C --> D[Promise detail]
    D --> E[Evidence viewer]
    D --> F[Raise a query sheet]
    F -->|send| G[Query card in Chat]
    G --> H[Console inbox, tagged with promise]
    H -->|Staff action: answer| I[Answer in Chat + notification]
    I --> J[Promise detail: Answered]
    F -->|offline| K[Outbox: Not sent, Retry]
```

---

## 3.6 A different world

**Trigger.** During the demo the presenter switches to the sample Wave home.
**Preconditions.** The account has homes in IRIS and Wave.

### Happy path

| # | Screen | Resident action | System response |
|---|---|---|---|
| 1 | Home | Taps the avatar | Profile sheet |
| 2 | Profile > Your homes | Taps "Wave by Raghava · Tower 3 · 1904 · Premium" | Sheet closes. Cross-fade (0.6 s) to a short Wave welcome: Wave logo, "Make waves". |
| 3 | Home (Wave) | Looks around | Always dark. Gold on teal-navy. Wave display and body type. Wave towers imagery. Home order: Fix something and Book first, Rooftop card, Concierge desk. Tab bar keeps the same four tabs. |
| 4 | Chat (Wave) | Opens | Title "Wave Concierge", desk mark instead of a portrait, "Concierge desk · 24×7". Separate thread. |
| 5 | My Home (Wave) | Opens | Floor plan with hotspots instead of the 3D model. |
| 6 | Promises (Wave) | Opens | Wave items: Sky Bridge on the 19th floor, Rooftop pool and café, carpet area. |
| 7 | Profile > Your homes | Taps "IRIS by Raghava" | Returns to IRIS: copper and ivory, Meera, 3D home, Sky Island. State is as left. |

### States

| State | What the resident sees |
|---|---|
| Loading the other world | Brand assets and tokens are bundled, so the switch is instant. Data loads behind the welcome (no more than 1 s) |
| Offline | Switch still works. Cached data for that world, "Offline" pill |
| Error: no data for that world | Home with empty states and "Couldn't load Wave. Retry" |
| Success | The whole app is redrawn in the other world |

### Edge cases

- **Open Live Activity from the other world** (guest or technician): it stays on the lock screen with its own community name and accent. Tapping it switches to that world first, then opens the screen.
- **Unsent messages in the outbox**: they belong to the world they were written in and send in the background.
- **Notifications from the inactive world**: delivered, titled with the community name. Not replayed on switch. (Today `primed = false` prevents the replay.)
- **System dark mode in IRIS**: IRIS follows the system. Wave is always dark. Switching while the system is light changes the appearance. This is intended.
- **Mid-sheet switch**: not possible, because the switch lives in the Profile sheet, which closes first.

### Lock screen, Dynamic Island, notifications

No new surfaces. Existing Live Activities keep their own branding (`accentHex`, `community` in `MAVActivityAttributes`).

```mermaid
sequenceDiagram
    actor R as Resident
    participant App as MAV app
    participant P as Platform (communities, tiers)
    R->>App: Profile > Your homes > Wave
    App->>App: Close sheet, cross-fade, apply Wave tokens
    App->>P: Load Wave home: layout, features, content
    P-->>App: Premium flags (desk, floor plan, rooftop), Wave data
    App->>R: Wave Home, Chat (desk), floor plan, Wave ledger
    R->>App: Profile > Your homes > IRIS
    App->>App: Apply IRIS tokens, restore IRIS state
    App->>R: IRIS Home as left
```
