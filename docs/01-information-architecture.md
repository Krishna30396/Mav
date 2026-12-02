# MAV POC: information architecture

Scope: the MAV iPhone app for the Proof of Concept (SOW section 3, moments 3.1 to 3.6). Everything in SOW section 5 is out of scope and does not appear here. The POC Console is shown only where a resident flow waits on it, as a "staff action".

Sources: `MAV_SOW_POC.pdf`, `MAV_DPR.pdf` (sections 4, 5, 10), and the current code in `mav-ios/MAV/Sources`.

---

## 1. App map

### 1.1 Tree

`[tab]` = tab bar item. `>` = pushed screen. `^` = sheet. `^^` = full-screen cover. `~` = state, overlay or system surface.

```
Launch
  ^^ Sign in                                   3.1
       Phone number entry
       Verify (one-time code, first device only)
       Create passkey / Continue with passkey (Face ID)
       ~ error: number not linked to a home
  ^^ Welcome sequence                          3.1
       Welcome by name (community world)
       Residence Manager introduction (photo, name, message)

[tab] Home                                     3.1, 3.2, 3.3, 3.6
  ~ Status pill (Live / Offline)
  ~ Now card (one: guest at gate / technician on the way / fixed, please confirm / Sky Island closure)
  ~ Today's plans (bookings + expected guests)
  ~ Notices (latest 2, "See all")
  ~ Sky Island card (live wind, weather, capacity)   [Wave: Rooftop card]
  ~ Shortcuts: Chat, Invite a guest, Fix something, Promise Ledger
  > Notices list > Notice detail
  ^ Sky Island                                  3.2
       Live status, closure note
       Request a booking (slot, guests) -> posts to Chat
  ^ Invite a guest                              3.3
       Guest name, phone, date and time window, note
       ^ Share invitation link (system share sheet)
  > Guests (upcoming, at the gate, past)        3.3
       > Guest detail (status, link, cancel)
  ^ Profile (from avatar)                       3.6
  ~ Gate banner (in-app version of the guest Live Activity)

[tab] Chat                                     3.2, 3.5
  Residence Manager header (photo, name, reply time)   [Wave: Concierge desk header]
  Thread: messages, booking cards, request cards with live status, promise query cards
  Composer + suggestions
  > Request detail (from a request card)
  > Booking detail (from a booking card)

[tab] My Home                                  3.4
  3D home (RealityKit, furnished / unfurnished toggle)  [Wave: floor plan]
  ~ Hint bar: "Drag to look around. Tap what needs fixing."
  ~ Selection bar: fixture name, room, "Report"
  ^ Report a problem
       What and where (pinned from the model)
       What's wrong (issue list)
       Note, photo (optional) -> camera / photo library
       SLA line
  Requests (open first, then closed)
  > Request detail
       Progress (Raised, Assigned, On the way, Arrived, Fixed, Confirmed)
       Technician (photo, name, role, live ETA)
       SLA due time; escalated state
       Completion photo
       ^ Confirm and rate  (Fixed / Not fixed, 1-5 stars, comment)

[tab] Promises                                 3.5
  Summary (delivered count, scope: your home and tower)
  Sections by category (Architecture, Amenities, Home specification, Services and utilities)
  > Promise detail
       Status, scope, sign-off, date
       Evidence list > ^^ Evidence viewer (photo / certificate PDF)
       ^ Raise a query (question text) -> appears in Chat and on the console

^ Profile                                      3.1, 3.6
  Resident (name, role: Owner, phone)
  Your homes (IRIS, Wave) -> switch world
  Household > Family members, > Vehicles
  Your Residence Manager (photo, name, contact)   [Wave: Concierge desk]
  Notifications and Live Activities (system permission status)
  Demo settings (POC only: console address, reset)  -- hidden behind long-press on version
  Sign out

System surfaces
  ~ Live Activity, lock screen: guest at gate (Let in / Decline); technician on the way (ETA)
  ~ Live Activity, Dynamic Island: compact, minimal, expanded (same two kinds)
  ~ Notifications: chat reply, booking confirmed, request status, notice, promise query answered
```

### 1.2 Diagram

```mermaid
flowchart TD
    L[Launch] --> SI["Sign in<br/>phone + passkey"]
    SI --> WS["Welcome sequence<br/>name + Residence Manager intro"]
    WS --> TB{{Tab bar}}

    TB --> H[Home]
    TB --> C[Chat]
    TB --> MH[My Home]
    TB --> P[Promises]

    H --> H1["Now card"]
    H --> H2["Today's plans"]
    H --> H3["Notices"] --> H3a["Notice detail"]
    H --> H4["Sky Island sheet"] -->|request booking| C
    H --> H5["Invite a guest sheet"] --> H5a["Share link"]
    H --> H6["Guests"] --> H6a["Guest detail"]
    H --> PR["Profile sheet"]

    C --> C1["Request detail"]
    C --> C2["Booking detail"]

    MH --> M1["3D home / floor plan"] --> M2["Report a problem sheet"]
    MH --> M3["Requests"] --> C1
    C1 --> C1a["Confirm and rate sheet"]

    P --> P1["Promise detail"] --> P2["Evidence viewer"]
    P1 --> P3["Raise a query sheet"] --> C

    PR --> PR1["Your homes: switch world"] -->|redraws app| H
    PR --> PR2["Family members"]
    PR --> PR3["Vehicles"]
    PR --> PR4["Residence Manager card"]

    LA["Live Activity<br/>lock screen + Dynamic Island"] -.->|tap| H6a
    LA -.->|tap| C1
    NT["Notifications"] -.-> C
    NT -.-> C1
    NT -.-> H3a
```

---

## 2. Navigation model

### 2.1 Tab bar

Four tabs. Each maps to a moment the resident returns to. Profile is not a tab.

| Tab | Label | SF Symbol | Why it is a tab | Moments |
|---|---|---|---|---|
| 1 | Home | `house` | The landing screen. Holds what matters today and the entry to guests and the Sky Island. | 3.1, 3.3, 3.6 |
| 2 | Chat | `bubble.left.and.text.bubble.right` | Talking to a person is the core service model. Requests and bookings made here show their status here. | 3.2 |
| 3 | My Home | `cube.transparent` | The 3D home is where problems are reported, and the requests list lives with it. | 3.4 |
| 4 | Promises | `checkmark.seal` | The Promise Ledger is a Signature differentiator and is Full in both tiers (DPR 5.3). | 3.5 |

Decision: the tab is called **Chat** in both worlds. The current code labels it "Manager" (IRIS) or "Concierge" (Wave) in `MAVApp.swift`. "Manager" is ambiguous (facility manager, property manager) and the label would change with the tier. The screen title carries the person or desk name instead.

Guests is not a tab. It is used a few times a week, and the urgent part (a guest at the gate) reaches the resident through the Live Activity, not through navigation.

### 2.2 What lives in Profile

Profile opens as a sheet from the avatar on the Home hero (as now, `HomeView.swift`). It holds things set once and rarely changed:

- Resident identity (name, role "Owner", phone number on record).
- Your homes: the community switcher (3.6).
- Household: family members and vehicles (3.1 "already linked"). Read-only in the POC. Editing them is delegation, which is out of scope.
- Your Residence Manager card (photo, name, how to reach). Wave: Concierge desk card.
- Notifications and Live Activities permission status, with a link to iOS Settings.
- Demo settings (POC only): console address and connection state. Hidden from the default view so leadership does not see it.
- Sign out.

### 2.3 Modal vs pushed

Rule: a **task** with a clear end (submit, cancel) is a sheet. **Reading deeper** into an object is a push. **Media** is a full-screen cover. **World-level** transitions (sign in, welcome, switching community) replace the root.

| Pattern | Used for |
|---|---|
| Root replacement | Sign in, Welcome sequence, community switch (`.id(store.community.id)` in `MAVApp.swift`) |
| Sheet | Profile, Sky Island, Invite a guest, Share link, Report a problem, Confirm and rate, Raise a query |
| Push | Notices list and detail, Guests and guest detail, Request detail, Booking detail, Promise detail, Family members, Vehicles |
| Full-screen cover | Evidence viewer (photo, certificate), technician and completion photos at full size |
| Overlay | Gate banner (in-app), Now card, status pill |
| System | Live Activities, notifications, share sheet, camera and photo picker, Face ID |

Sheets use `.medium` and `.large` detents when the content is short (Report, Raise a query). Sky Island and Invite a guest use `.large`.

### 2.4 Deep links into the app

Every Live Activity and notification opens a specific screen, not just the app.

| Source | Opens |
|---|---|
| Guest Live Activity, guest notification | Guest detail, with Let in / Decline if still waiting |
| Technician Live Activity, request notifications | Request detail |
| Chat reply, booking confirmed | Chat, scrolled to the message |
| Notice notification | Notice detail |
| Promise query answered | Chat, scrolled to the query card |

---

## 3. Content model

Field names are the API names. "Shown on" lists the screens that display the object.

### Resident
| Field | Type | Notes |
|---|---|---|
| id | string | |
| fullName, firstName | string | "Ananya Rao" in sample data |
| phone | E.164 string | sign-in identifier; linked before handover |
| role | enum: owner | POC has owners only (tenants and delegates are out of scope) |
| passkeys | list | registered credentials, per device |
| homes | [Home.id] | one account, homes in several communities |
| activeHomeId | string | which world is shown |

Shown on: Sign in, Welcome, Home hero, Profile.

### Community
| Field | Type | Notes |
|---|---|---|
| id | `iris` / `wave` | |
| name, fullName, place | string | "IRIS", "IRIS by Raghava", "Raidurgam, Gachibowli" |
| tier | `signature` / `premium` | drives feature flags |
| brand | token set | colours, type, imagery, motion, logo (section 4) |
| features | flags | `namedResidenceManager`, `home3D`, `skyIsland` / `rooftop`, `promiseLedger` |
| skyAmenity | { name, image } | "Sky Island" / "Rooftop" |
| host | ResidenceManager or Desk | |
| homeLayout | ordered card list | which Home cards appear, in what order |

Shown on: every screen (tokens), Profile (Your homes), Sign in.

### Home
| Field | Type | Notes |
|---|---|---|
| id | string | |
| communityId | string | |
| tower, unit | string | "Tower 2", "3201" |
| displayAddress | string | "Tower 2 · Residence 3201" (IRIS), "Tower 3 · 1904" (Wave) |
| homeType | string | the modelled IRIS home type |
| model | { usdzURL, furnishedVariant, fixtures[] } | IRIS only; Wave has a floor-plan image + hotspot list |
| familyMembers | [FamilyMember] | |
| vehicles | [Vehicle] | |

Shown on: Home hero, My Home, Report, Profile.

### Family member
| Field | Type | Notes |
|---|---|---|
| id, name | string | |
| relation | enum: spouse, child, parent, other | |
| phone | string, optional | |
| photo | URL, optional | |

Shown on: Profile > Family members. Read-only.

### Vehicle
| Field | Type | Notes |
|---|---|---|
| id | string | |
| registration | string | "TS 09 EX 4421" style, sample only |
| make, model, colour | string | |
| parkingSlot | string | |

Shown on: Profile > Vehicles. Used as context for a car-wash booking (3.2).

### Residence Manager (IRIS) / Concierge desk (Wave)
| Field | Type | Notes |
|---|---|---|
| id | string | |
| kind | `person` / `desk` | Signature = person, Premium = desk |
| name | string | "Meera Iyer" / "Wave Concierge" |
| photo | URL | person: portrait; desk: community mark |
| role line | string | "Your Residence Manager" / "Concierge desk · 24×7" |
| introMessage | string | shown once in the Welcome sequence, then as the first chat message |
| typicalReplyMinutes | int | header line "Usually replies in 2 min" |

Shown on: Welcome, Chat header, Profile, notification titles.

### Chat message
| Field | Type | Notes |
|---|---|---|
| id, ts | | |
| from | `resident` / `host` / `system` | the code uses `manager`; rename to `host` so it is tier-neutral |
| text | string | |
| attachment | optional: Booking.id, Request.id, PromiseQuery.id, photo | renders as a card |
| deliveryState | `sending` / `sent` / `failed` | resident messages only |

Shown on: Chat.

### Booking
| Field | Type | Notes |
|---|---|---|
| id | string | |
| kind | `skyIsland` / `service` | POC: Sky Island and the small service catalogue |
| title | string | "Sunrise on the Sky Island", "Car wash" |
| start, end | datetime | the code stores a free-text `when`; replace with dates |
| place | string | |
| guests | int | Sky Island only |
| status | `requested` / `confirmed` / `cancelled` | |
| requestId | string, optional | linked service request (car wash) |

Shown on: Home > Today's plans, Chat (booking card), Booking detail.

### Request (resident word) / Ticket (staff word)
| Field | Type | Notes |
|---|---|---|
| id | string | shown as "#A1F3" (last 4) |
| title | string | "Pendant light: not switching on" |
| category | Electrical, Plumbing, HVAC, Carpentry, Car care, Concierge | drives SLA |
| source | `chat` / `home3D` / `floorPlan` | |
| location | { room, fixtureId, position3D?, text } | exact point from the model |
| note | string, optional | |
| photos | [URL] | resident photo, optional |
| status | `raised` / `assigned` / `onTheWay` / `arrived` / `fixed` / `confirmed` / `reopened` | |
| technicianId | string, optional | |
| eta | datetime, optional | |
| slaDue | datetime | |
| escalation | { level, at, notified[] }, optional | set by the platform when `slaDue` passes |
| completion | { photo, note, at } | from the console |
| rating | { stars, comment } | from the resident |

Shown on: My Home > Requests, Request detail, Chat (request card), Home > Now card, Live Activity.

### Technician
| Field | Type | Notes |
|---|---|---|
| id, name | string | "Ravi Kumar" |
| role | string | "Electrician" |
| photo | URL | required for 3.4 |

Shown on: Request detail, request card, Live Activity, Now card.

### Guest / Invite
| Field | Type | Notes |
|---|---|---|
| id | string | |
| name, phone | string | |
| window | { from, to } | expected arrival |
| note | string, optional | |
| inviteLink | URL | sent by the resident through the share sheet |
| origin | `invited` / `walkIn` | walk-in = gate event without a prior invite |
| status | `invited` / `atGate` / `approved` / `declined` / `expired` / `cancelled` | the code has `waiting` / `approved` / `declined` |
| gateEvent | { gate, at, photo? } | from the building simulator |
| decidedBy, decidedAt | | resident or desk |

Shown on: Home > Today's plans, Guests, Guest detail, Gate banner, Live Activity.

### Notice
| Field | Type | Notes |
|---|---|---|
| id, title, body | string | |
| scope | `community` / `tower` | |
| priority | `normal` / `important` | important ones can post a notification |
| publishedAt, expiresAt | datetime | |

Shown on: Home > Notices, Notices list, Notice detail.

### Promise item
| Field | Type | Notes |
|---|---|---|
| id, title, detail | string | |
| category | Architecture, Amenities, Home specification, Services and utilities | grouping in the list (3.5) |
| scope | `home` / `tower` / `community` | filter |
| status | `delivered` (POC sample data is all delivered; `inProgress` exists in the model) | |
| evidence | [Evidence] | |
| signedOffBy, signedOffAt | string, date | |
| queries | [PromiseQuery] | |

**Evidence**: { id, kind: `photo` / `certificate` / `report`, title, fileURL, thumbnailURL, issuedBy, date }.

**PromiseQuery**: { id, promiseId, text, status: `open` / `answered`, answer, ts }.

Shown on: Promises, Promise detail, Evidence viewer, Chat (query card).

### Sky Island status (IRIS) / Rooftop status (Wave)
| Field | Type | Notes |
|---|---|---|
| status | `open` / `limited` / `closed` | the code uses `caution`; label it "Limited" |
| windKmh, tempC, condition | number, string | from the live weather feed |
| aqi | int | |
| capacityNow, capacityMax | int | |
| note | string | "Closed for high wind. We'll reopen as soon as it's safe." |
| source | `live` / `override` | override = console sets status for a closure |
| updatedAt | datetime | shown as "Updated 2 min ago" |
| upcomingClosures | [{ from, to, reason }] | "announced in advance" |

Shown on: Home > Sky Island card, Sky Island sheet, Now card (closure).

---

## 4. IRIS and Wave

### 4.1 Brand tokens

From `Brand.swift` and `research/wave-brand.md`.

| Token | IRIS (Signature) | Wave (Premium) |
|---|---|---|
| Appearance | Light and dark, follows system | Always dark (`forcedScheme: .dark`) |
| Accent | Copper `#8E5226` light / `#D79F47` dark | Gold `#C49846` |
| Accent soft | `#F4E6D3` / `#3A2A17` | `#24485A` |
| Background | Ivory `#F7F4EF` / `#0E0D0B` | Deep teal `#0F242C` |
| Surface | `#FFFFFF` / `#1A1815` | Teal-navy `#193540` |
| Ink / ink soft | `#1C1A17` / `#6B6258` (light) | `#F3EDE4` / `#A9B9BD` |
| Display type | New York (system serif) | Brand: Oranienbaum or Prata, uppercase. Code today: system serif (gap) |
| Body type | SF Pro | Brand: Poppins. Code today: SF Pro (gap) |
| Logo | `iris-logo-white`, `iris-logo-copper` | `wave-logo-gold` |
| Imagery | Towers at the lake, Sky Island water garden, lobby | Towers at dusk, rooftop crown, clubhouse |
| Motion | Slow spring (response 0.5, damping 0.86) | `.snappy` |
| Greeting tone | "Your evening at IRIS" | "Make waves" |

Shared across both (core tokens, `Brand.swift`): spacing scale, corner radii, status colours (good, warn, bad), SF Symbols, haptics.

### 4.2 Tier features

From DPR 4.2 and 5.3, limited to what the six moments touch.

| Feature | IRIS (Signature) | Wave (Premium) | In code today |
|---|---|---|---|
| Who the resident talks to | Named Residence Manager, with photo | Shared Concierge desk, 24×7 | Yes, text and initials only |
| Welcome sequence | Welcome by name, Residence Manager introduction | Welcome by name, desk introduction | Yes |
| Fix something | 3D model of the home (RealityKit) | Floor plan with hotspots | Yes (procedural 3D, drawn plan) |
| Sky amenity | Sky Island (DPR: IRIS only) | Rooftop | Yes |
| Promise Ledger | Full | Full | Yes, with different items |
| Home screen | Today's plans, notices, Sky Island, Residence Manager first | Self-service first: Fix something and Book above Chat; Rooftop | Same layout for both (gap) |
| Visible accountability | Technician, ETA, SLA, escalation | Same | Partial |
| Guest arrival Live Activity | Yes | Yes | Yes |

The Wave Rooftop is the Premium equivalent of the Sky Island named in the DPR. The SOW excludes "amenities other than the Sky Island". The Rooftop is shown as a status card that books through the concierge, with no separate booking engine. This needs Raghava's agreement (see `03-build-plan.md`, open questions).

### 4.3 What does not change between worlds

Tab structure, screen structure, object model, Live Activity layout (the accent colour and community name change), notification grammar, accessibility behaviour. A new community is a new token set, content and feature flags, not new screens (DPR 7.1).

---

## 5. Naming and glossary

One label per concept. The UI never uses the "Not this" words. Staff-facing words (console) may differ; they are listed so the API and the console map cleanly.

| Concept | Resident label (UI) | Not this | Staff / API term | Notes |
|---|---|---|---|---|
| The person a Signature family talks to | **Residence Manager** | Concierge, Manager, RM, Butler | `host` (kind `person`) | Use the first name in buttons: "Ask Meera" |
| The team a Premium family talks to | **Concierge desk** | Residence Manager, Helpdesk, Support | `host` (kind `desk`) | Short form "Concierge" in buttons |
| The chat tab and screen | **Chat** (tab); screen title = host name | Manager, Messages, Inbox | Inbox (console) | |
| Something the resident needs done | **Request** | Ticket, Complaint, Issue, Job | Ticket (console), Job (technician) | "Your requests", "Raise request" |
| Reporting a fault | **Report a problem** | Raise a complaint, Log a ticket | | Sheet title |
| A reserved time | **Booking** | Reservation, Slot, Appointment | Booking | "Request a booking" before it is confirmed |
| The day's bookings and guests | **Today's plans** | Schedule, Agenda | | Home section |
| The time by which a request must be attended | **Attended by** + time | SLA, deadline, TAT | SLA | Resident sees "Attended by 4:30 PM". "SLA" never appears in the resident UI |
| A missed SLA | **Escalated** | Overdue, Breached, Late | Escalation | "Escalated to MAV and Raghava leadership" |
| Person who fixes it | **Technician** | Engineer, Handyman, Staff | Technician | Show role under the name: "Electrician" |
| Technician states | Assigned, On the way, Arrived, Fixed | In progress, En route, Resolved, Closed | `assigned`, `onTheWay`, `arrived`, `fixed` | |
| Resident accepts the fix | **Confirm** | Close, Accept, Sign off | `confirmed` | "Fixed? Confirm and rate" |
| Someone visiting | **Guest** | Visitor, Invitee | Visitor (gate) | |
| Sending a guest the details | **Invite** / **invitation link** | Pass, Gate pass, QR | Invite | Wallet passes are full programme |
| Guest decisions | **Let in** / **Decline** | Approve, Allow, Deny, Reject | `approved`, `declined` | Matches the current Live Activity buttons |
| Announcements | **Notices** | Announcements, Circulars, Updates | Notice | |
| Brochure commitments | **Promise Ledger** (screen), **Promises** (tab), **promise** (item) | Commitments, Checklist, Deliverables | Ledger item | |
| Proof for a promise | **Evidence** | Proof, Documents, Attachments | Evidence | |
| Signing a promise as done | **Signed off by** | Approved by, Verified by | Sign-off | |
| Status of a promise | **Delivered** | Complete, Done, Fulfilled | `delivered` | |
| Asking about a promise | **Raise a query** | Dispute, Question, Challenge | Query | |
| IRIS landscaped level | **Sky Island** | Sky deck, Terrace, Sky garden | | Proper noun |
| Wave rooftop | **Rooftop** | Sky Island, Terrace | | |
| Sky amenity states | Open, Limited, Closed | Caution, Windy, Shut | `open`, `limited`, `closed` | The code shows "Windy · limited"; use "Limited" + reason |
| The resident's flat | **Home** ("My Home" tab, "your home") | Apartment, Flat, Unit | Unit | "Residence 3201" in IRIS addresses |
| The community | Community name: **IRIS**, **Wave** | Project, Property, Society | Community | Never "society" |
| Switching community | **Your homes** | Switch account, Properties | | Profile section |
| Household records | **Family members**, **Vehicles** | Members, Dependants, Cars | | |
| Signing in | **Continue with passkey** | Log in, Password | Passkey | No "password" anywhere |
| The app | **MAV** | | | Quiet signature, small caps |
