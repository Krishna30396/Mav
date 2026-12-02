# MAV POC: build plan

How to get from the current demo (`mav-ios/`) to the POC that SOW section 7 accepts: "the iPhone app on TestFlight, the console, a live demonstration", with "all six moments run live on the device, with only the building systems simulated" (DPR 10.3).

Files cited are under `mav-ios/MAV/Sources/` unless the path says otherwise.

---

## 1. Gap analysis

Done = meets the SOW bullet as written. Partial = shown, but simplified or faked. Missing = not there.

### 3.1 First open

| SOW bullet | Status | What the code does | What is missing |
|---|---|---|---|
| Sign-in with phone number and a passkey, using Face ID | Partial | `SignInView.swift`: one "Continue with passkey" button that runs `LAContext.evaluatePolicy` (Face ID only). Falls through with no biometrics | No phone-number entry, no lookup, no SMS code, no real passkey (`ASAuthorization` platform credential), no session. Real passkeys need an associated domain (paid account + server) |
| Account already linked to a sample home, family and vehicles | Partial | Home address and name are hard-coded (`Brand.swift` `home`, `Store.swift` `residentName = "Ananya Rao"`) | No family or vehicle records anywhere: no model, no screen. No account returned from a server |
| IRIS world loads: colours, type, imagery, motion, welcome sequence | Done | `Brand.swift` token set, `SignInView.swift` stage 1 welcome (1.8 s), hero imagery in `Resources/` | Greeting is always "Good evening" (`SignInView.swift`, `HomeView.swift`) |
| Residence Manager introduces themselves: name, photograph, short message | Partial | Name and message in `Brand.swift` `Manager`; `SignInView.swift` `managerIntro` | No photograph. `Avatar` shows initials only |
| Home shows the day's plans, notices, and Sky Island live status (wind, weather from a live feed) | Partial | `HomeView.swift`: Today's plans (bookings), Sky Island card. Status comes from the console wind slider (`console.html` `sky()`) | **Notices are not shown on Home.** `ConsoleState.notices` is decoded but only used to post notifications (`Store.swift` `notifyChanges`). **No live weather feed**: values are typed into the console |

### 3.2 Ask the Residence Manager

| SOW bullet | Status | What the code does | What is missing |
|---|---|---|---|
| Resident opens a chat and asks for a car wash and a sunrise Sky Island booking | Done | `ManagerChatView.swift` with suggestions; Sky Island sheet posts a chat message (`SkyAndProfile.swift`) | Sends fail silently (`AppStore.post` ignores errors); no sending or failed state |
| Message appears instantly on the console; a team member replies | Done (demo grade) | `POST /api/chat`, 1 s polling both sides (`Store.swift` `startPolling`, `console.html`) | Polling on a LAN, not real-time delivery. Typing dots show as soon as the resident sends, not when staff type |
| Team member turns the request into a booking and a service ticket | Partial | `POST /api/request` creates a ticket and a booking together, plus a "Request created" system row (`console/server.py`) | Booking has free-text `when`, no status (requested, confirmed). Not separate objects the console can edit |
| Resident sees the booking confirmed and the ticket's status, in chat and on Home | Partial | System row in chat (`SystemRow`), booking in Today's plans, ticket in My Home | Chat shows creation only, not live status. Chat-created tickets start as `assigned` with no ETA, so `NowCard` says "Technician is on the way" for a car wash (`HomeView.swift`) |

### 3.3 A guest arrives

| SOW bullet | Status | What the code does | What is missing |
|---|---|---|---|
| Resident invites a guest from the app; the guest receives an invitation link | **Missing** | Nothing. Guests exist only when the console creates one (`POST /api/guest`) | Invite sheet, guest list, invite object, link generation, guest-facing link page, share sheet |
| Simulated gate event triggered from the console | Done | Console "Guest arrives at gate" | Not tied to an invite. One guest per community (`ConsoleState.guest` is a single optional) |
| Arrival appears as a Live Activity on the lock screen and Dynamic Island | Partial | `MAVWidget.swift`, `LiveActivity.swift`; started locally in `AppStore.syncLiveActivities` | Works only while the app is open or for about 30 s after locking (`MAVApp.swift` background task). Needs APNs push-to-start to work with the app closed |
| Resident approves with a tap; console shows the approval | Done | `GuestDecisionIntent` posts the decision; console shows status | The intent ends the Live Activity even if the request failed (`LiveActivity.swift` `perform`). No retry |

### 3.4 Something needs fixing

| SOW bullet | Status | What the code does | What is missing |
|---|---|---|---|
| 3D model of the home (one IRIS home type); tap a light fitting | Partial | `MyHomeView.swift` `Home3D`: procedural boxes (8 × 6 m room, six fixtures), orbit camera, tap to select | Not the real IRIS home type. The USDZ from the floor plan is being built separately, with a furnished / unfurnished toggle. Needs loading, fixture mapping by entity name, toggle UI |
| Request created with exact location and an optional photograph | Partial | `ReportSheet` sends room + home as text, issue, note | Location has no fixture id or 3D position. **"Add a photo" is a label with no action** (`MyHomeView.swift`). No upload |
| Ticket on console with its SLA; technician assigned | Done | `SLA` table in `server.py`; console countdown and assign control | SLA footer in the app always says "within 4 hours" whatever the category (HVAC is 6 h, Carpentry 12 h) |
| Technician's name, photograph and status, live as a Live Activity | Partial | `TicketCard` name, role, ETA countdown; technician Live Activity | **No technician photograph** (initials). Live Activity updates are local, so they stop when the app is suspended |
| Completion with a photograph recorded from console; resident confirms and rates | Partial | Console "Mark fixed (photo proof)" sets `done`; app shows stars | **No completion photo** (the button label says photo, nothing is uploaded). No confirm step and no "not fixed" path: rating is the only action |
| If the SLA lapses, the console shows the automatic escalation | Partial | `console.html` `ticketHTML` shows "SLA missed · escalated to MAV & Raghava" when the clock passes | **Display only.** No escalation event, record, or notification on the platform. The resident app never shows it |

### 3.5 The Promise Ledger

| SOW bullet | Status | What the code does | What is missing |
|---|---|---|---|
| Commitments for the home and tower, grouped by category | Partial | `PromiseLedgerView.swift`: 6 IRIS and 3 Wave items, filter by scope (All, Your home, Tower, Community) | **No category grouping.** Items are hard-coded in the app, not from the platform. Summary ring is always full |
| Each item delivered, with evidence such as photos or certificates | Partial | `PromiseDetail`: one optional photo, evidence as a sentence, signed by, date | No evidence files (certificates, PDFs), no viewer, no multiple evidence items |
| Resident can raise a query; it appears on the console | Partial | "Raise a query" sends a fixed chat message | No query text, no query object linked to the item, no answered state. The "sent" flag resets when the screen closes |

### 3.6 A different world

| SOW bullet | Status | What the code does | What is missing |
|---|---|---|---|
| From the profile, switch to a sample Wave home | Done | `ProfileView` "Your homes", `AppStore.switchCommunity` | |
| App changes completely: colours, type, imagery, home screen, Premium features | Partial | Wave tokens, forced dark, shared desk, floor plan, Rooftop (`Brand.swift`, `MyHomeView.swift` `uses3D`) | **Type:** Wave uses the system serif, not its brand faces (Oranienbaum or Prata, Poppins). **Home screen:** same layout as IRIS, only recoloured. No per-community card order |
| Switching back returns to IRIS | Done | Same control; `.id(community.id)` redraws | Open Live Activities are not considered on switch |

### Cross-cutting

| Item | Status | Notes |
|---|---|---|
| TestFlight delivery (SOW 5, 7) | **Missing** | Built and side-loaded with xtool on a free Apple ID; installs expire after 7 days (`README.md`). TestFlight needs a paid Apple Developer Program membership and an upload path |
| Real backend, "same architecture as the full platform" (SOW 1, 2) | **Missing** | `console/server.py`: Python stdlib, in-memory, no auth, LAN only, `NSAllowsArbitraryLoads` in `App-Info.plist` |
| Console in TypeScript (SOW 2) | Missing | `console/console.html` is plain HTML + JS against the Python server |
| Push notifications | Partial | Local notifications from polling (`Notifications.swift`). No APNs |
| Offline handling | Partial | "Live / Offline" pill only. No cache, no outbox |
| Accessibility (DPR 6) | Partial | System text styles mostly scale; `displayFont` uses fixed point sizes and will not follow Dynamic Type |
| Tab naming | Partial | Tab label changes between "Manager" and "Concierge" (`MAVApp.swift`); glossary sets "Chat" |

---

## 2. Architecture

### 2.1 Target for the POC (SOW section 2)

```mermaid
flowchart LR
    subgraph Device[iPhone]
        App["MAV app<br/>SwiftUI, RealityKit, ActivityKit"]
        Ext["MAVWidget extension<br/>Live Activities"]
    end
    subgraph Web[Desktop browser]
        Con["POC Console<br/>TypeScript"]
    end
    subgraph AWS["MAV Platform foundations, AWS India (Mumbai)"]
        GW["API gateway<br/>REST + WebSocket"]
        ID["Identity<br/>phone, SMS code, passkeys"]
        CT["Communities and tiers<br/>tokens, flags, home layout"]
        RH["Residents and homes<br/>family, vehicles"]
        TK["Tickets and SLAs<br/>timers, escalation"]
        MS["Messaging<br/>threads, bookings, queries"]
        CN["Content<br/>notices, Promise Ledger, evidence"]
        AC["Access<br/>invites, gate decisions"]
        NT["Notifications<br/>APNs, Live Activity push"]
        DB[(PostgreSQL)]
        OS[(S3: photos, evidence, USDZ)]
        SIM["Building simulator<br/>gate events, weather override"]
    end
    WX["Weather feed"]
    APNs["Apple Push Notification service"]
    Guest["Guest invite page"]

    App <--> GW
    Ext --> GW
    Con <--> GW
    GW --> ID & CT & RH & TK & MS & CN & AC
    TK & MS & AC & CN --> NT
    NT --> APNs --> App
    APNs --> Ext
    SIM --> AC
    WX --> CT
    AC --> Guest
    TK & MS & CN & AC & RH & ID & CT --> DB
    CN & TK --> OS
```

Notes:

- **Scope of the platform.** Only what the six moments use: identity, communities and tiers, residents and homes, tickets and SLAs, messaging, content, access (invites and gate decisions), notifications, and the building simulator. No Kafka, OpenSearch, MAV Edge or KMP in the POC. The service boundaries and the API are the production ones, so later work adds behind them.
- **Real-time.** WebSocket to the app while it is in the foreground. APNs when it is not. Live Activities are started and updated by APNs (push-to-start and update tokens).
- **SLA engine.** A scheduled job on the platform checks `slaDue`. On lapse it records the escalation, notifies the console and the resident, and marks the ticket. The console no longer computes it in the browser.
- **Building simulator.** A module inside the platform with its own API (`POST /sim/gate-event`, `POST /sim/sky-override`). The console calls it. A real gate or BMS integration later replaces the module, not the access service.
- **Weather.** The platform polls a weather feed for each sky amenity's coordinates (Raidurgam for IRIS) and caches it. The console can override the status for a planned closure.
- **Brand.** Tokens and feature flags come from the communities service, with the bundled `Brand.swift` values as the offline fallback. Fonts and imagery stay bundled for the POC.

### 2.2 What we have now

```mermaid
flowchart LR
    App["MAV app<br/>polls every 1 s"] -- "HTTP, LAN" --> Py["console/server.py<br/>Python stdlib, in-memory"]
    HTML["console/console.html"] -- "HTTP, polls" --> Py
    App -. "local notifications,<br/>locally started Live Activities" .-> App
```

The app depends only on `GET /api/state` and five POST endpoints. That shape is the seam for replacement.

### 2.3 Replacement order

Each step keeps the demo working end to end.

| # | Replace | With | Why this order |
|---|---|---|---|
| 1 | Ad hoc JSON shape in `Store.swift` and `server.py` | A versioned API contract (OpenAPI for REST, a schema for WebSocket events) covering every object in IA section 3 | Lets the app, console and platform be built in parallel |
| 2 | `AppStore` doing networking, polling and Live Activities in one class | `APIClient`, `RealtimeClient`, `Outbox`, `LiveActivityCoordinator`, per-domain stores; on-device cache | Needed before real-time and offline work. Can be done against the Python server |
| 3 | Python server state | Platform services on AWS Mumbai with PostgreSQL and S3, seeded with the sample content | Real backend is a SOW requirement and blocks photos and evidence |
| 4 | `console.html` | TypeScript console against the same API | SOW component. Gains booking, query, photo and escalation views |
| 5 | Face ID gate | Phone number + SMS code + passkeys | Needs the domain from step 3 and the paid account |
| 6 | 1 s polling, local notifications | WebSocket + APNs | Needs the paid account |
| 7 | Locally started Live Activities | Push-to-start and push updates | Needs step 6 |
| 8 | Console wind slider | Live weather feed + console override | Independent; any time after step 3 |
| 9 | Procedural `Home3D` | IRIS USDZ with furnished / unfurnished variants | When the model is delivered |
| 10 | xtool side-load | TestFlight build pipeline | Needs the paid account; finish before rehearsal |

---

## 3. Task list

Milestones run mostly in order. M1 and M2 can start at once. M5 depends on the USDZ and M6 on Raghava's ledger content.

### External dependencies

| Dependency | Needed for | Owner | Needed by |
|---|---|---|---|
| Paid Apple Developer Program account (organisation) | TestFlight, associated domains (real passkeys), APNs, push-started Live Activities, App Groups on a stable team | MAV | Start of M2 |
| A domain for the platform (for example `api.mav.world`) with `apple-app-site-association` | Passkeys, invitation links | MAV | M2 |
| SMS provider with Indian DLT registration (sender ID and template) | SMS code at first sign-in | MAV | M2 |
| AWS account, Mumbai region | Platform | MAV | M1 |
| Weather feed account (or a keyless feed) | Sky Island live status | MAV | M2 |
| IRIS home type USDZ, furnished and unfurnished, with named fixture nodes | 3.4 | 3D work (separate) | M5 |
| Promise Ledger list and evidence from the brochure | 3.5 | Raghava | M6 |
| Brand material, Residence Manager and technician photographs (sample people), Wave font licences | 3.1, 3.4, 3.6 | Raghava / MAV | M2, M7 |
| A Mac or a macOS CI runner, if xtool cannot upload to App Store Connect | TestFlight | MAV | M8 |

### M0. Groundwork (2 to 3 days)

- Write the API contract from IA section 3 (objects, endpoints, events).
- Split `AppStore` into client, realtime, outbox, Live Activity coordinator and per-domain stores. Add an on-device cache.
- Add outbox states to every send ("Sending", "Not sent. Tap to retry").
- Rename the tab to Chat; apply the glossary to all strings.
- Make `displayFont` scale with Dynamic Type.

**Accept when:** the current demo runs unchanged against `server.py`; every send shows a failure state when the server is down; no UI string conflicts with the glossary.

### M1. Platform foundations and console (1.5 to 2 weeks)

- Services from 2.1 on AWS Mumbai, PostgreSQL, S3; infrastructure as code.
- Seed data: Ananya, IRIS 3201 and Wave 1904 homes, family, vehicles, Meera, Wave desk, technicians with photos, notices, service catalogue (car wash, Sky Island), sample ledger.
- WebSocket events for chat, tickets, bookings, guests, notices, sky status.
- SLA job with escalation records.
- Building simulator API (gate event, sky override).
- TypeScript console: inbox (chat + queries), create booking and request from a conversation, ticket board with SLA and escalation, assign technician, status steps, completion photo upload, guest simulator, notices, sky override, world switch.

**Accept when:** every console action the six moments need works against the platform, and the console shows an automatic escalation for a ticket left past its SLA (SOW 3.4, last bullet).

### M2. Moment 3.1 First open (1 week)

Depends on: paid account, domain, SMS provider, weather feed.

- Phone number entry, lookup, SMS code on first device, passkey registration and sign-in (`ASAuthorizationPlatformPublicKeyCredentialProvider`), session in Keychain.
- Account payload: resident, homes, family, vehicles, host, community tokens and flags.
- Welcome sequence by time of day; Residence Manager photograph.
- Home: Notices section and list; Sky Island card from the live feed with "Updated" time.
- Profile: Family members and Vehicles (read-only).

**Accept when:** on a fresh install, Ananya signs in with her phone number and Face ID, with no password. She sees her home, family and vehicles, the IRIS welcome, Meera's photograph and message, and a Home with today's plans, notices and live Sky Island wind and weather.

### M3. Moment 3.2 Ask the Residence Manager (4 to 5 days)

- Chat over WebSocket; typing indicator from staff typing events.
- Booking and request cards in the thread with live status; booking detail.
- Today's plans from bookings with real dates.
- Fix the Now card for requests without a technician or ETA.
- APNs notifications for replies, confirmations and status changes.

**Accept when:** a message from the phone appears on the console in under 1 second. The staff reply appears on the phone. Staff create a Sky Island booking and a car-wash request from the console. Both appear as cards in Chat and on Home, and the request's status updates in both places.

### M4. Moment 3.3 A guest arrives (1 week)

Depends on: APNs and push-to-start (paid account).

- Invite sheet, Guests list and detail, invite object.
- Invitation link page (static web page served by the platform) and share sheet.
- Gate event bound to an invite; walk-in path; several guests.
- Push-to-start guest Live Activity; decision intent that waits for the platform and shows failure.
- Fallback notification with actions when Live Activities are off.

**Accept when:** Ananya invites a guest and the guest receives a link. With MAV closed and the phone locked, a console gate event puts the guest on the lock screen and Dynamic Island. "Let in" works without opening the app, and the console shows "Let in by resident".

### M5. Moment 3.4 Something needs fixing (1.5 weeks)

Depends on: IRIS USDZ (see section 4, risk 1). Work on the request pipeline can start with the procedural model.

- Load the USDZ with RealityKit. Map named fixture entities to the fixture catalogue. Furnished / unfurnished toggle. Collision shapes for tappable fixtures only.
- Request with fixture id and 3D position; photo from camera or library; upload to S3.
- Request detail: technician photo, live ETA, attended-by time, escalated state, completion photo.
- Confirm and rate sheet with "Not fixed" (reopen).
- Push-updated technician Live Activity.
- Category-correct SLA line in the Report sheet.

**Accept when:** Ananya taps the light fitting on the IRIS home model and raises a request with its location and a photo. The console shows it with its SLA. After assignment the phone shows the technician's name, photo and status as a Live Activity. Staff record completion with a photo. Ananya confirms and rates. A second ticket left past its SLA shows the automatic escalation on the console.

### M6. Moment 3.5 The Promise Ledger (4 to 5 days)

Depends on: Raghava's ledger list and evidence.

- Ledger from the content service; grouped by category, filter by scope; correct summary count.
- Evidence list and full-screen viewer (photos, PDF via PDFKit).
- Raise a query with text; query object; query card in Chat; answered state.
- Console: queries tagged with the promise, answer action.

**Accept when:** the list for Ananya's home and tower is grouped by category. Each item shows Delivered with at least one evidence file that opens. A query raised on any item appears on the console, linked to that item.

### M7. Moment 3.6 A different world (3 to 4 days)

- Bundle Wave fonts (licences checked) and apply them through tokens.
- Per-community Home layout from the communities service (card list and order).
- Wave desk mark in place of a portrait; Rooftop card per the agreed scope.
- Switch with open Live Activities: tapping one switches world first.

**Accept when:** from Profile the account switches to Wave, and colours, type, imagery, Home layout and Premium features (desk, floor plan, Rooftop) all change. Switching back restores IRIS as it was left.

### M8. TestFlight, hardening, rehearsal (1 week)

Depends on: paid account; upload path.

- TestFlight pipeline: signing, App Group, push entitlement, associated domains; upload from xtool output, or a macOS CI runner if needed.
- Remove `NSAllowsArbitraryLoads`; HTTPS only. Hide demo settings.
- VoiceOver labels on all custom controls; Dynamic Type check at the largest sizes.
- Demo reset on the console; run sheet for the six moments; two full rehearsals on the demo iPhone and network (including mobile data).

**Accept when:** leadership installs MAV from TestFlight and all six moments run live on the device, with only building systems simulated (DPR 10.3).

---

## 4. Risks

| # | Risk | Effect | Mitigation |
|---|---|---|---|
| 1 | USDZ arrives late or without named fixture nodes | 3.4 cannot use the real home | Agree a node-naming convention now (`fixture_pendant_dining`). Keep the procedural model as fallback. Budget a day to map fixtures by hand |
| 2 | USDZ is too heavy (polygons, textures) | Slow load, dropped frames, large app | Set a budget (for example under 30 MB, under 300k triangles, baked lighting). Load from S3 with a bundled low-detail copy |
| 3 | Paid Apple account delayed | No TestFlight, passkeys, APNs or push Live Activities: moments 3.1, 3.3 and 3.4 fall back to the current workarounds | Enrol at once. D-U-N-S number for an organisation can take days to weeks |
| 4 | xtool cannot upload to App Store Connect or sign for distribution | No TestFlight from Windows | Test an upload in week 1. Fall back to a macOS CI runner |
| 5 | Indian SMS rules (DLT templates) delay the code | First sign-in blocked | Register the template early. For the demo device, pre-register the passkey so the code step is not on stage |
| 6 | Venue network blocks WebSockets or APNs | Live moments stall | Test on mobile data. Keep a hotspot. The platform is on AWS, not the laptop, so the console and phone need only internet |
| 7 | Live Activity push budget or throttling | Late updates on the lock screen | Use `relevance-score` and send only status changes and ETA changes, not every second |
| 8 | Weather feed down during the demo | Sky Island shows no live data | Cache the last reading; console override |
| 9 | Brochure content needs legal review before it appears as "delivered" | 3.5 content late | Agree the list early; use clearly marked sample items until signed |

---

## 5. Open questions for Raghava

1. **Promise Ledger categories.** We propose Architecture, Amenities, Home specification, Services and utilities. What grouping does the brochure use?
2. **Evidence.** Which certificates and photographs can be shown for sample items (occupancy certificate, commissioning sheets, fire NOC)? Can real documents be used with personal data removed, or must all be sample?
3. **Wave Rooftop.** The SOW excludes amenities other than the Sky Island. Is a read-only Rooftop card, booked through the concierge, acceptable as Wave's Premium equivalent? Or should Wave show no sky amenity?
4. **Wave Premium features.** Beyond the shared desk and the floor plan, which Premium features should the demo show (for example quicker self-service booking)?
5. **Residence Manager.** Real MAV Estate Management staff name and photograph, or a sample person? The same question applies to technicians.
6. **IRIS home type.** Which home type and which floor-plan revision is modelled? Is the furnished variant Raghava's show-flat interior, or a neutral one?
7. **Weather feed.** Is there a weather station on the Sky Island we should read later? If not, is a public feed for Raidurgam acceptable for the POC?
8. **SLA values.** Confirm attended-by times per category (current sample: Electrical and Plumbing 4 h, HVAC 6 h, Carpentry 12 h, Concierge 1 h).
9. **Escalation.** Who is notified at each level ("MAV and Raghava leadership")? Should the resident see that leadership was told?
10. **Invitation link.** Is a plain web page with an invite code enough for the POC (Wallet passes are full programme)? Should the gate step on the console show the guest's photo?
11. **Wave fonts.** Are Oranienbaum, Prata and Poppins the faces Raghava wants in the app, or do they have licensed brand faces?
12. **Demo device and accounts.** Whose Apple ID and iPhone run the demo, and who installs from TestFlight?
