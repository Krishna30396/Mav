# MAV POC: SOW gap audit

Audit date: 2 Dec 2026. Read-only audit of the code against `docs/MAV_SOW_POC.pdf` (30 Nov 2026), moments 3.1 to 3.6 and section 5, "Not included".

**Scope of the audit:**
- the app: `MAV/Sources/MAV/*.swift`, `MAVShared/LiveActivity.swift` and `MAVWidget/MAVWidget.swift`;
- the console: `console/server.py` and `console/console.html`;
- the 3D viewer: `3d/web/viewer.js`, plus the bundled copy in `Resources/Flat3D`, which is identical apart from the optional `baked.js`.

The console API was exercised with curl against a separate, throw-away server instance on port 5799. It was not run against the live instance on 5700, which was already running with clean state and was left untouched.

**Status key:**
- **Done** works end to end in code.
- **Partial** is shown, but simplified, faked or incomplete.
- **Missing** is not there.

> `docs/03-build-plan.md` §1 holds an older gap table. Part of it is now stale: it still describes the procedural `Home3D`, an "Add a photo" label and a "Promises tab". This audit replaces it.

---

## How the system actually works today

- **Transport.** The app polls `GET /api/state?community=…` every 1 s (`Store.swift` `startPolling` / `refresh`). The console polls `GET /api/console` every 1 s.
- **Writes.** The app makes them through `AppStore.post`, which ignores errors.
- **Server state.** It is in memory, in `server.py` `WORLDS`, and resets on restart or with `POST /api/reset`.
- **Server endpoints.** `chat`, `request` (makes a ticket and a booking together), `tickets`, `tickets/<id>`, `guest`, `guest/decision`, `guest/clear`, `notice`, `sky`, `reset` and `save-capture`. curl confirmed:
  - There is **no endpoint** for invites, bookings (on their own), promise queries, photo upload or escalation (`/api/invite`, `/api/booking` and `/api/promise-query` all return 404).
  - Unknown fields such as `"photo"` on `tickets/<id>` are silently dropped.
  - Status changes are not validated. A ticket can go straight to `rated`.
  - A malformed JSON body to `/api/chat` appends an **empty** chat message.
- **Starting the server.** The `.claude/launch.json` entry "mav-console" runs `python mav-ios/console/server.py` on 5700. The server also serves the viewer at `/3d/web/index.html`; both returned 200.
- **Notifications and Live Activities.** Notifications are local (`Notifications.swift`). Live Activities are started and updated **locally by the app** (`AppStore.syncLiveActivities`). A ~30 s background task after locking (`MAVApp.swift`) is the only lock-screen window.

---

## 3.1 First open

| SOW bullet | Status | Evidence | What's needed |
|---|---|---|---|
| Sign-in with phone number and a passkey, using Face ID | **Partial** | `SignInView.authenticate()`: one "Continue with passkey" button runs `LAContext.evaluatePolicy(.deviceOwnerAuthentication)`. With no biometrics it skips straight through | No phone-number field, no lookup and no real passkey (`ASAuthorizationPlatformPublicKeyCredentialProvider`). The button is labelled "passkey", but it is only Face ID. A phone-number step (UI plus the "We found your home" lookup) is cheap; real passkeys need a paid account and an associated domain |
| Account already linked to a sample IRIS home, family and vehicles | **Partial** | Home and name are hard-coded: `Brand.swift` `Community.home`, `Store.swift` `residentName = "Ananya Rao"`. Profile shows "Owner · Tower 2 · Residence 3201" (`SkyAndProfile.swift`) | **No family or vehicle records anywhere**: no model, no screen, nothing on the server |
| IRIS world loads (colours, type, imagery, motion) with a short welcome | **Done** | `Brand.swift` token set; `SignInView` stage 1 shows "Good evening, Ananya" (time-of-day `Greeting`) for 1.8 s; `RaghavaLoader.swift` plays the brand loader on every launch | Note that the Raghava loader needs a swipe or tap ("Scroll to enter") before IRIS appears. Rehearse it |
| Residence Manager introduces themselves: name, **photograph**, short message | **Partial** | `SignInView.managerIntro` shows the name, role and intro text from `Community.Manager` | **No photograph.** `Monogram(initials: "MI")` only. A bundled sample portrait is needed |
| Lands on Home: day's plans, notices, Sky Island live status (wind and weather from a live feed) | **Partial** | `HomeView`: `plansSection` (only when `store.bookings` is non-empty), and a Sky Island card | (a) **Notices are not on Home.** They are decoded and only fired as local notifications (`Store.notifyChanges`). (b) **The Home Sky card shows no wind or weather.** The subtitle is a hard-coded "Open until 11 PM", or the note when closed (`HomeView.skySubtitle`); wind and temperature appear only on the Events tab. (c) **No live feed.** Wind is a console slider (`console.html` `sky()`), and temperature is fixed at 24 °C in `fresh_world` |

## 3.2 Ask the Residence Manager

| SOW bullet | Status | Evidence | What's needed |
|---|---|---|---|
| Resident opens chat, asks for a car wash and a sunrise Sky Island booking | **Done** | `ManagerChatView` with suggestion chips ("Car wash tomorrow morning", "Sky Island at sunrise for two"); `AmenityDetailView` "Request booking" posts a chat message (`AppStore.request`) | Sends fail silently (`AppStore.post` uses `try?`). There is no "Sending" or "Not sent" state |
| Message appears instantly on the console; a team member replies | **Done** (demo grade) | `POST /api/chat`, then the console polls every 1 s and renders the inbox (`console.html` `render`). Quick replies plus free text. The reply reaches the app on the next poll, with a local notification | Polling over the LAN. Typing dots show as soon as the resident sends (`AppStore.send` sets `managerTyping = true`), not when staff type |
| Team member turns the request into a booking **and** a service ticket from the console | **Partial** | The console buttons "+ Car wash" and "+ Sky Island · sunrise for two" call `POST /api/request`, which creates **one ticket plus one booking** with a shared id, and a system chat row (`server.py`) | The requests are **canned buttons** (`REQS` in `console.html`), not built from the conversation, with no time or guest fields. A booking has no status (requested / confirmed) and cannot be edited. Both the Sky Island *booking* and the car wash become "tickets" with status `assigned` |
| Resident sees the booking confirmed and the ticket status, in the chat **and** on Home | **Partial** | Chat: `SystemRow` shows "Meera has your request · Car wash · Tomorrow…". Home: the booking shows in "Today's plans", and `NowRow` shows "Request in progress · Valet team is assigned". Events: "Your plans" moves the item from Requested to confirmed | Chat shows only creation, with no status card that updates. **Side effect:** each chat-created ticket starts a *technician* Live Activity ("Meera Iyer is assigned", wrench icon), because `syncLiveActivities` treats any `assigned` ticket as a technician job. The car wash and the Sky Island booking also appear under My Residence > Requests with Raised → Fixed steps and a 5-star prompt |

## 3.3 A guest arrives

| SOW bullet | Status | Evidence | What's needed |
|---|---|---|---|
| Resident invites a guest from the app; the guest receives an invitation link | **Missing** (UI only) | `AccessView` → `InviteGuestSheet` collects a name and a time chip, then **sends a chat message** "Please add a guest pass for …". The "Guest pass requested" row is local `@State`, lost on navigation | Invite object on the server, link generation, a guest-facing web page (could be served by `server.py`), share sheet (`ShareLink`), a guest list, and a gate event bound to the invite |
| Simulated gate event triggered from the console | **Done** | Console "Guest arrives at gate" sends `POST /api/guest` with free-text name and detail | Not tied to any invite. One guest per community (`guest` is a single object) |
| Arrival appears as a Live Activity on the lock screen and in the Dynamic Island | **Partial** | `MAVWidget.swift` (lock screen, expanded / compact / minimal islands, community-branded); started by `AppStore.syncLiveActivities` when a poll sees `status == "waiting"` | **Works only while the app is running**, or for ~30 s after locking (`beginBackgroundTask` in `MAVApp.swift`). With MAV closed, nothing appears. The SOW tagline is "told about a guest without opening the app". Fixing this needs APNs push-to-start (paid account) |
| Resident approves with a tap; the console shows the approval | **Done** | `GuestButtons` uses `Button(intent: GuestDecisionIntent)` to send `POST /api/guest/decision`, which ends the activity. The in-app `GuestBanner` and `AccessView` call `AppStore.decideGuest`. The console shows "✔ let in by resident · lift sent to lobby". Verified with curl: status becomes `approved` | The intent ends the Live Activity **even if the POST failed** (`try?` in `perform`). No retry. No "no response" timeout on the console |

## 3.4 Something needs fixing

| SOW bullet | Status | Evidence | What's needed |
|---|---|---|---|
| Opens a 3D model of the home (one IRIS home type) and taps a light fitting | **Done** | `Flat3D.swift` preloads the bundled three.js viewer in a `WKWebView` (`mav3d://` scheme). `viewer.js` `buildFixtures()` and the raycast in the `pointerup` handler call `select()`, which shows a card with "Report a problem" and posts `{type:'report', fixture}` to native. `Flat3D.userContentController` opens the `ReportSheet`. Fixtures (`plans/iris_t1_flatD_furnish.json`): dining pendant, chandelier, and living, bedroom and kitchen panels | The model is **IRIS Tower 1 Flat D**, but the app says **Tower 2 · Residence 3201** everywhere. Align them. The README still claims "RealityKit… no web views", which is now false |
| Service request created with the exact location and an optional photograph | **Partial** | `ReportSheet` "Send request" calls `AppStore.raiseTicket`, which sends `POST /api/tickets` with the title "Pendant light: not switching on", location "Dining · Tower 2 · Residence 3201", category and note | Location is room text only: no fixture id and no 3D position. **No photo option at all** (no `PhotosPicker` or camera, no `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription`, no upload endpoint) |
| Ticket appears on the console with its SLA; a technician is assigned | **Done** | `server.py` `SLA` table (Electrical 240 min…); `console.html` `ticketHTML` shows "SLA n min left", a technician dropdown (auto-picks by category), an ETA and Assign. curl: assign sets `tech` and `etaTs` | The app's ticket card says "due by <time>", which is correct. Fine |
| Resident sees the technician's name, **photograph** and status, live as a Live Activity | **Partial** | `TicketCard`: technician name, role, five-step bar and ETA countdown. The technician Live Activity shows "Ravi Kumar is on the way", the ETA timer in the island, and updates on each status change (`syncLiveActivities`) | **No technician photograph** (`Monogram`, and only a wrench glyph on the Live Activity). Updates are local, so they stop when the app is suspended |
| Completion with a photograph recorded from the console; the resident confirms and rates | **Partial** | Console "Mark fixed (photo proof)" sets `status: done` and nothing else. The app shows "How did we do?" with 5 stars, which sends `status: rated, rating` (`TicketCard.stars`, `AppStore.rate`). The console shows ★ | **No completion photo**: the button label promises one, but no upload or field exists, and the server drops a `photo` key. **No explicit "Yes, it's fixed" / "Not fixed" confirm step.** Rating is the only action |
| If the SLA lapses, the console shows the automatic escalation | **Partial** | `console.html` `ticketHTML` shows "SLA missed · escalated to MAV & Raghava" when the browser clock passes `createdTs + slaMinutes` | **Display only, computed in the browser.** No escalation record, no time, no notification, and nothing in the app. **Not demonstrable live:** the shortest technician SLA is 240 min, and there is no console control to shorten it or backdate a ticket |

## 3.5 The Promise Ledger

| SOW bullet | Status | Evidence | What's needed |
|---|---|---|---|
| A list of commitments for the home and tower, **grouped by category** | **Partial** | `PromiseLedgerView`, `Ledger.items(for:)`: 6 IRIS and 3 Wave items with a scope filter (All / Your home / Tower / Community). **Titled "Home Passport"**, reached only from My Residence > "Home Passport" or More > "Home Passport" | **No category grouping** (scope is not category). Rename it to **Promise Ledger**: "Home Passport" is an excluded item in SOW §5. Give it a prominent entry point (the README run sheet still says "Promises tab", which doesn't exist). Items are hard-coded in the app |
| Each item shows status delivered, with supporting evidence (photos or certificates) | **Partial** | `PromiseRow` / `PromiseDetail`: "Delivered" pill, scope, signed-off-by, date, an optional hero photo for 4 of 9 items, and `evidence` as a **sentence** ("Commissioning sheet, owner-signed") | No evidence items: no certificate images or PDFs, no viewer, no list. A sample certificate and photo per item, with a full-screen viewer, is the minimum |
| Resident can raise a query on any item; the query appears on the console | **Partial** | "Ask about this" sends the fixed chat text "I have a question about the promise: <title>." It does appear in the console inbox | No query text from the resident, no query object, no tag or link to the item on the console, no answered state. The "Sent" flag is `@State` and resets when the screen closes |

## 3.6 A different world

| SOW bullet | Status | Evidence | What's needed |
|---|---|---|---|
| From the profile, the account switches to a sample Wave home | **Done** | Home avatar opens `ProfileView`; "Your homes" calls `AppStore.switchCommunity(.wave)` (0.6 s fade); `.id(community.id)` in `RootView` redraws everything; chat and tickets are per-world on the server | None |
| App changes completely: Wave colours, type, imagery and home screen, with Premium-tier features | **Partial** | Wave colour tokens, gold logo, Wave imagery, "Rooftop" instead of Sky Island, "Wave Concierge" desk, a floor plan with hotspots instead of 3D (`MyResidenceView` `c.isSignature`), Wave ledger items, `.snappy` motion | **Type is identical** (Bodoni Moda / EB Garamond for both, `Theme.swift` `Typeface`). **The home screen layout is identical** (same `HomeView`, recoloured). The Wave floor plan is a generic box drawn in `FloorPlan` `Canvas`, not Wave's plan. The Wave concierge avatar is the IRIS lotus glyph (`BrandAvatar`). "Premium features" currently read as *fewer* features. Decide what Premium visibly adds |
| Switching back returns to IRIS | **Done** | Same control, `switchCommunity(.iris)` | Open Live Activities are not reconciled on switch (minor) |

---

## Contradicts the SOW, or out of scope and may distract in the demo

1. **"Home Passport"** is the screen title and tile label for the Promise Ledger (`PromiseLedgerView`, `MyResidenceView.actions`, `ServicesView.home`). Home Passport is explicitly **Not included** (§5). Rename it.
2. **The Events tab is a full amenities catalogue** (`Amenities.swift` `Catalogue`). It has seven IRIS collections: Wellness, Leisure, Work, Celebrations, Stilt level and so on, with spa, gym, theatre, banquet, tennis and bookable slots. The tab also has "This week at IRIS" community events, and Wave has golf, lounge and podium. §5 excludes "amenities other than the Sky Island" and "community features". One of the five tabs is out of scope.
3. **The Services tab:**
   - It has a "Spa & Wellness" banner, Housekeeping and "Book Amenities" (out of scope).
   - "Maintenance" duplicates My Residence.
   - "Get Help (Concierge)" duplicates the Concierge tab.
4. **The README claims "SwiftUI, RealityKit… There are no web views".** The 3D home is now three.js in a `WKWebView`. That doesn't contradict the SOW text ("a 3D model of the resident's own home"), but it contradicts our own claims of "native engineering". Correct the claim before anyone asks.
5. **The README run sheet is stale.** It refers to the "Manager tab", "Promises tab", "My Home" and "Avatar → Profile → Demo console", but the console field is now hidden behind a **long-press on the profile monogram** (`SkyAndProfile.swift`).
6. **Naming drift.** The tab is "Concierge", but the SOW says "Residence Manager", and the console inbox says "Residence Manager inbox".
7. **Address mismatch.** The 3D model is Tower 1 Flat D; the app shows Tower 2 · 3201.
8. **Off-SOW components.** The SOW names a TypeScript console on AWS India; the POC has a Python stdlib server on the LAN and a plain HTML console. This is contractual rather than demo-visible, but leadership may ask.

## Demo risks

- **Lock-screen moments need the app alive.** Guest arrival and technician updates appear on the lock screen only if MAV is open, or was locked within ~30 s. Fire the gate event right after locking. With the app killed, nothing happens.
- **Everything needs the console open on the same Wi-Fi.** The app's default console is `http://192.168.2.178:5700` (`Store.defaultConsole` and `ConsoleConfig`), but the running server reports `192.168.1.6`. Set it through the hidden long-press field before the demo. The venue Wi-Fi must allow peer-to-peer traffic (client isolation would break the demo). `NSAllowsArbitraryLoads` is on.
- **There is no failure feedback.** If a POST fails, the message or request silently disappears. The guest Live Activity ends as if approved even if the decision never reached the console.
- **Missing photographs:**
  - the Residence Manager (initials "MI");
  - the technician (initials);
  - the completion photo (button says "photo proof", nothing uploads);
  - the resident's issue photo (no picker).
- **SLA escalation can't be shown in a demo slot** (240-minute minimum, no override).
- **Live Activity side effects.** Chat-created car wash and Sky Island tickets start wrench "technician" Live Activities and show a "How did we do?" star prompt.
- **Hard-coded data:**
  - the resident and home are hard-coded;
  - the ledger lives in the app;
  - the console's canned requests are fixed ("Basement B2 · Bay 14", "Sat · 6:00 AM");
  - temperature is fixed at 24 °C, and the AQI is never changed by the console;
  - the Home Sky subtitle "Open until 11 PM" is hard-coded.
- **Console Reset** wipes both worlds. **A server restart** loses all state, which is fine, but there is no seed data: chat, plans and notices start empty.
- **Sideloading.** The app is a free-account xtool sideload that expires after 7 days. Re-sign within a week of the demo.
- **Not yet checked on a device.** Per `HANDOFF.md`, no screen has been verified on a phone (no SwiftUI preview on Windows), including 3D performance with ~30 real-time lights.

---

## Prioritised build list (by demo impact)

| # | Item | Moments | Size |
|---|---|---|---|
| 1 | **Guest invite with a link.** Server invite object (`POST /api/invite`), an `/invite/<id>` guest web page served by `server.py`, `ShareLink` in `InviteGuestSheet`, a guest list on Access, and the console's gate event picking an invite. Today the bullet is missing | 3.3 | M |
| 2 | **Photos for people and work.** Bundle sample portraits for Meera and each technician (Avatar with photo, fall back to monogram); add a technician photo to the Live Activity (an asset in the widget bundle, keyed by name) | 3.1, 3.4 | S |
| 3 | **Completion photo plus confirm.** Console "Mark fixed" with a photo (file upload to `server.py`, stored and served); show it on `TicketCard`; add a "Yes, it's fixed / Not fixed" step before the stars (reopen path) | 3.4 | M |
| 4 | **Resident's optional photo on the request.** `PhotosPicker` and camera in `ReportSheet`, an upload endpoint, a thumbnail on the console ticket; send the fixture id and 3D position in the request; add camera and photo usage strings | 3.4 | M |
| 5 | **Demonstrable SLA escalation.** Compute escalation on the server (flag plus time), add a console "demo SLA" control (for example 2 min) or a "backdate" button, show "Escalated" in the app with a notification | 3.4 | S |
| 6 | **Promise Ledger as specified.** Rename from Home Passport, group by category, give each item 1 to 3 evidence files (certificate image or PDF, photos) with a full-screen viewer (QuickLook / PDFKit), a query sheet with free text, a query object tagged to the item on the console, an answered state | 3.5 | M |
| 7 | **Home: notices plus live Sky Island status.** A Notices section on `HomeView`; wind and temperature on the Home Sky card; `server.py` polls a keyless weather feed (for example Open-Meteo for Raidurgam / Kollur), with the console slider as an override and an "Updated" time | 3.1 | S–M |
| 8 | **Booking vs ticket.** Console creates a booking (with status) and a ticket separately, from fields rather than canned buttons; chat booking and request cards update in place; start technician Live Activities only for technician categories; keep bookings out of Requests and ratings | 3.2 | M |
| 9 | **Strip or hide out-of-scope surfaces for the demo.** Reduce Events to the Sky Island (or hide the tab); remove the Spa banner, Housekeeping and Book Amenities from Services; fix naming (Residence Manager); align the address to the modelled flat | all | S |
| 10 | **Wave feels like a different world.** Wave typefaces in tokens, a distinct Home layout and card order, the Wave desk mark, Wave's real floor plan, and clear Premium features | 3.6 | M |
| 11 | **First-open fidelity.** Phone-number entry with the "We found your home" lookup before Face ID; Family and Vehicles in Profile (sample records) | 3.1 | S |
| 12 | **Robust sends.** Outbox and "Not sent · Retry" for chat, request and decision; the Live Activity intent keeps its buttons if the POST fails; ignore empty chat bodies on the server | 3.2, 3.3 | S–M |
| 13 | **Demo ops.** Refresh the README run sheet; make the console URL easy to set (QR code on the console, or Bonjour discovery); add a seed endpoint; add a console "no response in 5 min" state | all | S |
| 14 | **Lock screen with the app closed.** APNs push-to-start and update for the guest and technician Live Activities (needs a paid Apple account, APNs keys and a reachable server) | 3.3, 3.4 | L |
| 15 | **Contractual platform items.** TestFlight, AWS India backend, TypeScript console, real passkeys. Not demo-visible, but SOW §2 and §7 deliverables | all | L |
