# MAV POC console API: contract v2

Status: **live** on `console/server.py` (2 Dec 2026). Every endpoint below was exercised with curl and the console clicked through in a browser. v2 is additive: every v1 call the app makes today still works with the same request and response shapes. The only behaviour changes are listed under "Migration from v1" at the end.

Owner of the server side: the console agent. The iPhone side builds against this document. When the two disagree, this document wins; tell the console owner.

---

## 1. Conventions

- **Base URL:** `http://<laptop-LAN-IP>:5700`. This is the app's `consoleURL`. The console shows the address in its header, and `GET /api/health` returns it as `ips`.
- **JSON** everywhere, with camelCase keys. Send `Content-Type: application/json` on POSTs, except for uploads (see §4).
- **Times** are Unix epoch **seconds** as JSON numbers (floats), e.g. `1764694800.5`. Display labels such as `when` and `windowLabel` are pre-formatted by the server in IST (Asia/Kolkata, UTC+5:30).
- **Community:** `iris` or `wave`. GETs take it as `?community=`; POSTs take it as a `"community"` body field. Both default to `iris`.
- **Media URLs** (`photoUrl`, `url`, `thumbUrl`, `pdfUrl`) are **root-relative paths** such as `/media/p-1a2b3c4d.jpg` or `/assets/brochure/iris-tower-lobby.jpg`. Resolve them against `consoleURL`. They are `null` when absent. The server never returns stock or generated faces; a `null` person photo means "show the monogram".
- **Success:** HTTP 200, `{"ok": true, "version": <int>, ...}`. Creating endpoints also return the created object under a named key, e.g. `"ticket": {…}`.
- **Errors:** HTTP 400 (bad body or field), 404 (unknown id or route), 409 (illegal status change) or 413 (upload too large), with `{"ok": false, "error": "<human-readable reason>"}`.
- **Unknown fields** in responses: ignore them. The server will keep adding fields; Swift's `JSONDecoder` already ignores unknown keys.
- **Integer fields stay integers.** `sky.windKmh`, `sky.tempC`, `sky.aqi`, `ticket.slaMinutes` and `ticket.rating` are always JSON integers, as v1 decodes them as `Int`.

## 2. How the app stays live: polling

- The app keeps polling `GET /api/state?community=<id>` every 1 s, as today.
- `version` is a global counter. It increases on **every** change in either world, including a console action, a weather refresh or an SLA escalation.
  - Skip the decode work when `version` is unchanged.
  - When it changes, replace the local copies of every list.
- There is no push channel or WebSocket in the POC. Local notifications and Live Activity updates are driven by the diff between two polls, as today.
  - New fields worth diffing: `tickets[].escalation`, `tickets[].status`, `bookings[].status`, `invites[].status`, `promises[].queryState` and `notices[]`.
- The server records the last poll of `/api/state` from any client, which drives the console's "iPhone live" dot. Keep polling `/api/state` and not the narrower endpoints, or the console will show the phone as disconnected.

## 3. `GET /api/state?community=iris`: the one payload the app needs

Response (abridged values; every key is always present unless marked *optional*):

```json
{
  "version": 42,
  "serverTime": 1764694800.0,
  "community": "iris",

  "chat":      [ChatMessage],
  "tickets":   [Ticket],
  "guest":     Guest | null,
  "sky":       Sky,
  "bookings":  [Booking],
  "notices":   [Notice],

  "invites":   [Invite],
  "plansToday":    [Plan],
  "plansUpcoming": [Plan],
  "promises":  [Promise],
  "promiseCategories": ["Your home", "Tower", "Community"],
  "queries":   [PromiseQuery],
  "people":    { "manager": Person, "technicians": [Person], "estateManager": Person },
  "profile":   Profile,
  "settings":  { "demoSlaMinutes": null }
}
```

The first seven keys are v1 and unchanged in shape. Everything from `invites` down is new.

### 3.1 ChatMessage

```json
{ "id": "m-1a2b3c4d", "from": "resident", "text": "Car wash tomorrow morning", "ts": 1764694800.0,
  "kind": "text", "ticketID": null, "bookingId": null, "promiseId": null, "queryId": null }
```
- `from` is `resident`, `manager` or `system`.
- `kind` is one of:
  - `text`;
  - `booking`, a booking confirmation or change, with `bookingId`;
  - `ticket`, a service-request confirmation or update, with `ticketID`. Note the capital `ID`, kept from v1;
  - `promise`, the Residence Manager's answer to a Promise Ledger query, with `promiseId` and `queryId`.
- Booking and ticket confirmations arrive as `from: "system"` rows. Their text is ready to show. Service-request rows keep the v1 prefix `Request created: `, so the v1 `systemLine` still reads well.
- Promise answers arrive as `from: "manager"` rows, so they look and notify like a normal reply.

### 3.2 Ticket

```json
{
  "id": "T-1a2b3c4d",
  "kind": "repair",
  "title": "Pendant light: not switching on",
  "location": "Dining · Tower 1 · Flat D",
  "fixture": { "id": "pendant", "label": "Pendant light", "room": "Dining" },
  "category": "Electrical",
  "status": "assigned",
  "statusLabel": "Assigned",
  "source": "3d",
  "note": "Flickers, then goes off",
  "photoUrl": "/media/p-9f8e7d6c.jpg",

  "tech": "Ravi Kumar", "techRole": "Electrician",
  "technician": { "id": "ravi", "name": "Ravi Kumar", "role": "Electrician", "photoUrl": null, "initials": "RK" },
  "etaTs": 1764695520.0,

  "createdTs": 1764694800.0,
  "slaMinutes": 240,
  "slaDueTs": 1764709200.0,
  "slaState": "ok",
  "escalated": false,
  "escalation": null,
  "escalatedTo": null,

  "timeline": [
    { "status": "raised",   "label": "Request raised",                  "ts": 1764694800.0, "by": "Ananya Rao" },
    { "status": "assigned", "label": "Assigned to Ravi Kumar",          "ts": 1764694860.0, "by": "Console" }
  ],
  "completion":   null,
  "confirmation": null,
  "rating": null,
  "ratingComment": null,
  "reopenCount": 0,
  "scheduledTs": null,
  "when": null,
  "messageId": null
}
```

**`kind`**
- `repair`: a technician job. Only `repair` tickets should get the technician Live Activity, the Raised → Fixed steps, the confirm step and the star rating.
- `service`: a concierge job such as a car wash. Show it as a plan or request row, not as a repair.
- When `kind` is omitted, the server infers it. Source `3d`, or category Electrical, Plumbing, HVAC or Carpentry, gives `repair`. Anything else gives `service`.

**`status`**, one of `raised`, `assigned`, `on_way`, `arrived`, `done`, `rated`, `cancelled`. The v1 values are unchanged, and `cancelled` is new. Allowed changes:

| from | to |
|---|---|
| raised | assigned (needs a technician), cancelled |
| assigned | on_way, arrived, done, raised, cancelled |
| on_way | arrived, done, cancelled |
| arrived | done, cancelled |
| done | rated (needs `rating` 1–5); `assigned` via "not fixed" (§6.6) |
| rated | none |

Anything else returns **409**. Re-sending the current status is a no-op 200.

**SLA and escalation**
- `slaDueTs` is the source of truth. `slaMinutes` is kept, as an integer, so v1's `createdTs + slaMinutes*60` still works to within a minute.
- `slaState` is `ok`, `due_soon` (under 25 % of the SLA left), `lapsed` (past due and still open), `met` (marked fixed before due), `missed` (marked fixed after due) or `null` (cancelled).
- A **scheduled service** (with `scheduledTs`) is due SLA minutes after its slot, not after it was booked: a car wash for 7:00 AM tomorrow is due at 9:00 AM tomorrow.
- When an open ticket (raised, assigned, on_way or arrived) passes `slaDueTs`, a server job escalates it within 5 s and sets:
  ```json
  "escalated": true,
  "escalatedTo": "Sanjay Menon · Estate Manager",
  "escalation": { "level": 1, "ts": 1764709203.0, "reason": "SLA lapsed",
                  "to": { "id": "sanjay", "name": "Sanjay Menon", "role": "Estate Manager", "photoUrl": null, "initials": "SM" } }
  ```
  It also adds a timeline row with `status: "escalated"`.
- App: show "Escalated to Sanjay Menon · Estate Manager" on the ticket card, and post a local notification when `escalation` first appears.

**`completion`**, set when the console records the fix:
```json
{ "photoUrl": "/media/p-77aa88bb.jpg", "note": "Driver replaced", "ts": 1764697000.0, "by": "Ravi Kumar" }
```
`photoUrl` can be `null` if staff marked it fixed without a photo.

**`confirmation`**, set by the resident (§6.6):
```json
{ "fixed": true, "ts": 1764697100.0, "note": null }
```

**`timeline[].status`** can also be `escalated`, `confirmed`, `reopened` or `photo`. Show the label as given.

### 3.3 Guest: the current gate event (v1 object, extended)

```json
{ "id": "G-1a2b3c4d", "name": "Arjun Mehta", "detail": "Invited by Ananya · Gate 2 · pass verified",
  "status": "waiting", "ts": 1764694800.0,
  "inviteId": "I-5e6f7a8b", "host": "Ananya Rao", "windowLabel": "Today · 7:00 – 9:00 PM",
  "decidedTs": null }
```
- `status` is `waiting`, `approved` or `declined`.
- There is one current gate event per community, as in v1. The Live Activity `refID` stays `guest.id`.
- `inviteId` is `null` for a walk-in.

### 3.4 Invite

```json
{
  "id": "I-5e6f7a8b",
  "name": "Arjun Mehta",
  "host": "Ananya Rao",
  "hostHome": "Tower 1 · Flat D",
  "windowStartTs": 1764684000.0, "windowEndTs": 1764691200.0,
  "windowLabel": "Today · 7:00 – 9:00 PM",
  "note": null,
  "code": "7K4Q2M", "codeDisplay": "7K4 Q2M",
  "status": "invited",
  "createdTs": 1764680000.0, "arrivedTs": null, "decidedTs": null, "gateEventId": null,
  "link": "/invite/I-5e6f7a8b",
  "url": "http://192.168.1.6:5700/invite/I-5e6f7a8b"
}
```
- `status` is one of:
  - `invited`;
  - `arrived`, at the gate and waiting for the resident;
  - `approved`;
  - `declined`;
  - `cancelled`;
  - `expired`, past the window without arriving. This one is computed.
- **`url` is the shareable link.** Put it in a `ShareLink` (Messages or WhatsApp). It uses the LAN address the phone used to reach the server, so it opens on any phone on the same Wi-Fi.
- The page at `url` is a guest-facing IRIS-styled pass with the guest's name, host, time window, address, a QR code and the pass code.

### 3.5 Booking (v1 object, extended)

```json
{ "id": "B-1a2b3c4d", "title": "Sky Island · sunrise for two", "when": "Tomorrow · 6:00 AM",
  "place": "Sky Island · East deck", "icon": "sun.horizon",
  "status": "confirmed", "startTs": 1764727800.0, "guests": 2, "note": null,
  "createdTs": 1764694800.0, "source": "chat", "messageId": "m-…" }
```
- `status` is `requested`, `confirmed` or `cancelled`.
- `when` is a ready-made label: "Today · 7:00 AM", "Tomorrow · 6:00 AM" or "Sat 6 Dec · 6:00 AM".
- `icon` is an SF Symbol name.
- **Bookings are not tickets.** Keep them out of Requests and ratings.

### 3.6 Plan: the day's plans on Home

```json
{ "id": "B-1a2b3c4d", "type": "booking", "title": "Sky Island · sunrise for two",
  "timeLabel": "6:00 AM", "startTs": 1764727800.0, "place": "Sky Island · East deck",
  "icon": "sun.horizon", "status": "confirmed" }
```
- `type` is `booking`, `visit` (an invite whose window starts today) or `service` (a service ticket with `scheduledTs`).
- `plansToday` covers today in IST, sorted by time. `plansUpcoming` covers the next 7 days, excluding today.
- Cancelled, declined and expired items are left out.

### 3.7 Notice

```json
{ "id": "N-1a2b3c4d", "title": "Water supply: Tower 1", "body": "Brief interruption 2–3 PM on Thursday for tank cleaning.",
  "ts": 1764694800.0, "dateLabel": "2 Dec", "sample": true }
```
- Newest first.
- Two clearly sample notices per community are seeded at start and on reset.
- `sample: true` marks seeded content.

### 3.8 Sky: the Sky Island live status (v1 object, extended)

```json
{
  "status": "open", "windKmh": 11, "tempC": 23, "aqi": 62,
  "note": "Clear, 23°. All decks open.",
  "capacityNow": 18, "capacityMax": 60,

  "conditions": "Clear", "weatherCode": 0, "gustKmh": 19, "humidity": 58, "isDay": true,
  "sunriseTs": 1764727620.0, "sunriseLabel": "6:27 AM", "sunsetLabel": "5:41 PM",
  "openUntil": "11 PM",
  "mode": "live",
  "source": "live",
  "updatedTs": 1764694700.0,
  "feed": { "provider": "Open-Meteo", "ok": true, "fetchedTs": 1764694700.0, "error": null,
            "lat": 17.418, "lon": 78.338 }
}
```
- **`mode`**
  - `live`: wind, temperature, AQI and conditions come from Open-Meteo for IRIS Raidurg (17.418 N, 78.338 E). Wave uses Kollur (approx. 17.436 N, 78.226 E). The feed is fetched every 10 min.
  - `manual`: the console has overridden wind, status or note.
- **`source`**
  - `live`: the feed answered in the last 15 min.
  - `cached`: the last good value, with the feed failing.
  - `console`: manual mode, or no feed value yet.
- **Status:** `open`, `caution` (wind over 25 km/h) or `closed` (wind over 40 km/h). It is derived from the wind in live mode.
- **App:** show `windKmh`, `tempC` and `conditions` on the Home Sky card, with "Updated h:mm" from `updatedTs` if you like.

### 3.9 Person

```json
{ "id": "meera", "name": "Meera Iyer", "role": "Residence Manager", "kind": "manager",
  "initials": "MI", "photoUrl": null, "message": "Anything for your home, the Sky Island or your guests, ask me here." }
```
- `photoUrl` stays `null` until the client uploads a real photo on the console (Team tab). **Fall back to the monogram from `initials`.**
- `people.manager` is per community:
  - `meera` for IRIS;
  - `wave-desk` for Wave.
- `people.technicians` lists the field team:
  - `ravi`, Electrician;
  - `suresh`, Plumber;
  - `imran`, HVAC technician;
  - `joseph`, Carpenter;
  - `valet`, Car care.
- `people.estateManager` is `sanjay`, the escalation target.
- Every ticket's `technician` and `escalation.to` carry the current `photoUrl`, so an upload shows up on existing tickets too.

### 3.10 Profile: the resident, home, family and vehicles

```json
{
  "sample": true,
  "resident": { "name": "Ananya Rao", "firstName": "Ananya", "role": "Owner", "phoneMasked": "+91 98••• ••210", "initials": "AR" },
  "home": { "community": "iris", "label": "Tower 1 · Flat D", "tower": "Tower 1", "unit": "Flat D", "code": "T1-D",
            "type": null, "address": "IRIS by Raghava, Raidurg, Hyderabad", "modelled": true },
  "family": [ { "id": "f1", "name": "Rohan Rao", "relation": "Spouse", "initials": "RR", "photoUrl": null } ],
  "vehicles": [ { "id": "v1", "make": "Mercedes-Benz", "model": "GLE 300d", "colour": "Obsidian black",
                  "plate": "TS 07 •• 4821", "parking": "Basement B2 · Bay 14" } ]
}
```
- **Home naming, decided:**
  - **The IRIS home is "Tower 1 · Flat D" (code `T1-D`)**, because that is the flat the 3D model is built from (`3d/plans/iris_t1_flatD_furnish.json`).
  - The app must replace "Tower 2 · Residence 3201" everywhere: `Brand.swift` `Community.home`, the Profile line, the ledger scope "Tower 2", and "rooms of 3201" in the ledger copy. Use `profile.home.label` from the server, or hard-code the same string.
  - The Wave home stays **"Tower 3 · Residence 1904"** (no 3D model).
- `home.type` is `null` for IRIS (the flat type is not confirmed) and `"3 BHK · 1,660 sq ft"` for Wave.
- Every name, phone number and plate here is **sample data**, not a real person. Plates and phone numbers are partly masked on purpose.

### 3.11 Promise and PromiseQuery: the Promise Ledger

```json
{
  "id": "p4", "category": "Your home", "categoryLabel": "Tower 1 · Flat D",
  "title": "Air-conditioning in every room",
  "detail": "Units commissioned and tested in all rooms of Flat D.",
  "status": "delivered", "deliveredOn": "21 Nov 2026", "signedOffBy": "MEP Lead",
  "evidenceSummary": "Commissioning certificate, owner-signed",
  "heroAsset": "brochure-residence-bedroom", "heroUrl": "/assets/brochure/brochure-residence-bedroom.jpg",
  "evidence": [
    { "id": "p4-e1", "type": "certificate", "title": "Commissioning certificate: air-conditioning",
      "url": "/assets/certificates/iris-p4-ac-commissioning.png", "pdfUrl": "/assets/certificates/iris-p4-ac-commissioning.pdf",
      "asset": null, "sample": true },
    { "id": "p4-e2", "type": "photo", "title": "Bedroom, as handed over",
      "url": "/assets/brochure/brochure-residence-bedroom.jpg", "pdfUrl": null,
      "asset": "brochure-residence-bedroom", "sample": true }
  ],
  "queryState": null,
  "openQueries": 0
}
```
- **`category`** groups the list, in the order of `promiseCategories`: `Your home`, `Tower` and `Community`.
- **`categoryLabel`** is the subtitle to show under each group heading, e.g. "Tower 1 · Flat D", "Tower 1" or "IRIS".
- **Evidence:**
  - Photos are brochure images. When `asset` is set, the same image is bundled in the app as `Resources/<asset>.jpg`; use the bundle copy and fall back to `url`.
  - Certificates are clearly marked SAMPLE documents, as a PNG (`url`) and a PDF (`pdfUrl`).
- **`queryState`** is:
  - `null`: no query yet;
  - `open`: at least one query is unanswered;
  - `answered`: every query has been answered.

PromiseQuery:
```json
{ "id": "Q-1a2b3c4d", "promiseId": "p4", "promiseTitle": "Air-conditioning in every room",
  "text": "Is the study unit on the same warranty?", "from": "resident",
  "status": "open", "ts": 1764694800.0, "answer": null, "answeredTs": null, "answeredBy": null }
```
- `status` is `open` or `answered`.
- When answered, the answer also arrives in chat as a `from: "manager"`, `kind: "promise"` message.

---

## 4. Uploads: `POST /api/photos`

Use it for the resident's ticket photo, or for any image you want to reference later by `photoUrl`. Three accepted request forms:

1. **multipart/form-data**, with one file field (any name; `file` preferred). Optional text fields are `kind` (`ticket`, `completion`, `person` or `other`) and `community`.
2. **JSON:**
   ```json
   { "data": "<base64 or data:image/jpeg;base64,…>", "filename": "issue.jpg", "kind": "ticket" }
   ```
3. **A raw body**, with `Content-Type: image/jpeg` (or png, heic, webp).

- **Limits:** up to 15 MB. Accepted types are JPEG, PNG, HEIC, WebP and GIF, checked by their magic bytes.
- **Send JPEG from the app:** `UIImage.jpegData(compressionQuality: 0.8)`, long edge ≤ 2048 px. The console's browser cannot show HEIC.

Response:
```json
{ "ok": true, "version": 43,
  "photo": { "id": "p-1a2b3c4d", "url": "/media/p-1a2b3c4d.jpg",
             "absoluteUrl": "http://192.168.1.6:5700/media/p-1a2b3c4d.jpg",
             "mime": "image/jpeg", "bytes": 482113 } }
```
- Files are stored under `console/data/media/` and served at `GET /media/<file>`.
- They survive restarts and reset.

## 5. GET endpoints

| Endpoint | Returns |
|---|---|
| `GET /api/health` | `{ok, version, uptimeS, serverTime, port, ips, dataDir, weather: {iris: feed, wave: feed}}` |
| `GET /api/state?community=` | §3 (the app's poll) |
| `GET /api/console` | `{version, worlds: {iris: <state>, wave: <state>}, ips, port, phone, people, settings}`, for the console page |
| `GET /api/people` | `{people: [Person]}`, all of them |
| `GET /api/profile?community=` | `{profile: Profile}` |
| `GET /api/notices?community=` | `{notices: [Notice]}` |
| `GET /api/invites?community=` | `{invites: [Invite]}` |
| `GET /api/invites/<id>` | `{invite: Invite}`. Public: the guest page uses it |
| `GET /api/promises?community=` | `{promises: [Promise], promiseCategories, queries: [PromiseQuery]}` |
| `GET /api/sky?community=` | `{sky: Sky}` |
| `GET /invite/<id>` | The guest pass page (HTML) |
| `GET /invite/<id>/qr.svg` | The invite QR as SVG (encodes `url`) |
| `GET /media/<file>` | Uploaded photos |
| `GET /assets/brochure/<name>.jpg` | Brochure images from `MAV/Sources/MAV/Resources` |
| `GET /assets/certificates/<file>` | Sample certificates (PNG and PDF) |
| `GET /3d/...` | The 3D viewer (unchanged) |

## 6. POST endpoints by moment

All bodies are JSON unless noted. `community` defaults to `iris`.

### 6.1 Chat (3.2)
- **`POST /api/chat`** (v1), body `{"community", "from": "resident"|"manager", "text"}`.
  - `text` is trimmed. Empty text, or a body that isn't valid JSON, returns **400** and creates nothing.
  - Max 2000 characters.
  - Returns `{ok, version, message}`.

### 6.2 Bookings vs service tickets (3.2): console actions; the app only reads them
- **`POST /api/bookings`**, body:
  ```json
  {"community", "title", "place", "startTs", "when"?, "guests"?, "icon"?, "note"?, "status"?: "confirmed", "messageId"?}
  ```
  - `when` overrides the label if you send no `startTs`.
  - Creates a Booking and posts a system chat row: "Booking confirmed: Sky Island · sunrise for two · Tomorrow · 6:00 AM". When `status` is `requested`, the row reads "Booking requested: …".
  - Returns `{booking}`.
- **`POST /api/bookings/<id>`**, body `{"status"?, "startTs"?, "when"?, "place"?, "title"?, "guests"?}`. A status change posts "Booking confirmed: …" or "Booking cancelled: …" into chat.
- **Service ticket:** `POST /api/tickets` with `"kind": "service"`. See §6.4. When `source` is `chat` or the kind is `service`, it posts "Request created: Car wash · Tomorrow · 7:00 AM · Valet team" into chat. Marking a service ticket `done` posts "Done: Car wash".
- **`POST /api/request`** (v1, **deprecated**) still creates a ticket and a booking with the same id, as before. The ticket now gets `kind: "service"`. The console no longer uses it.

### 6.3 Guests and invites (3.3)
- **`POST /api/invites`** (app), body:
  ```json
  {"community", "name", "startTs", "endTs", "host"?, "note"?, "windowLabel"?}
  ```
  - With no `startTs`/`endTs` the window is now to +3 h. You can also send `startInMinutes` and `durationMinutes`.
  - `host` defaults to the resident's name.
  - Returns `{invite}`, with the shareable `url`.
- **`POST /api/invites/<id>/cancel`** (app): sets the status to `cancelled`.
- **`POST /api/invites/<id>/arrive`** (console, "Simulate arrival"): creates the gate event. `guest` is set with `inviteId` and the guest's name, the status is `waiting`, and the invite becomes `arrived`.
- **`POST /api/guest`** (v1, the console's walk-in), body `{"community", "name", "detail"?, "inviteId"?}`. With `inviteId` it behaves exactly like `/arrive`.
- **`POST /api/guest/decision`** (v1, app and Live Activity intent), body `{"id": "<guest.id>", "decision": "approved"|"declined"}`.
  - `inviteId` is also accepted in place of `id`.
  - It updates the gate event **and** the invite, and stamps `decidedTs`. The console shows "Let in by resident" or "Declined by resident".
  - Returns 404 if the id is unknown. **Check the response before ending the Live Activity.**
- **`POST /api/guest/clear`** (v1, console): clears the current gate event.

### 6.4 Fixing flow (3.4)
- **`POST /api/tickets`** (app, from the 3D tap), body:
  ```json
  { "community": "iris", "kind": "repair", "source": "3d",
    "title": "Pendant light: not switching on", "category": "Electrical",
    "fixture": { "id": "pendant", "label": "Pendant light", "room": "Dining" },
    "location": "Dining · Tower 1 · Flat D",
    "note": "Flickers, then goes off",
    "photoUrl": "/media/p-…jpg" }
  ```
  - `fixture.label` may be sent as `fixture.name`, which is what the viewer posts today. Pass the viewer's fixture through unchanged: ids are `pendant` (Dining), `ceiling` (Living), `mbed_light` (Master bedroom), `kitchen_light` (Kitchen) and `drawing_light` (Drawing chandelier).
  - Instead of `photoUrl` you can inline the image as `"photo": "<base64 or data URL>"`. The server stores it and sets `photoUrl`.
  - `location` defaults to `"<room> · Tower 1 · Flat D"` when you send a fixture.
  - The SLA is set from the category: Electrical and Plumbing 240 min, HVAC 360, Carpentry 720, Car care 120, Concierge 60, Amenity 30. When the console's **demo SLA** is on, it is used instead, e.g. 2 min.
  - For a service ticket (console), add `"kind": "service"`, `"scheduledTs"` or `"when"`, and optionally `"techId": "valet"` (starts as `assigned`) and `"messageId"`.
  - Returns `{ticket}`.
- **`POST /api/tickets/<id>/photo`** (app): attach or replace the resident's photo later. Multipart, or JSON `{"data": "<base64>"}`, or JSON `{"photoUrl": "/media/…"}`.
- **`POST /api/tickets/<id>/assign`** (console), body `{"techId": "ravi", "etaMinutes": 12}`. `tech` and `techRole` strings are also accepted.
- **`POST /api/tickets/<id>`** (v1 patch), body `{"status"?, "tech"?, "techRole"?, "techId"?, "etaMinutes"?, "rating"?}`. Status changes are checked against the table in §3.2. v1's `{"status": "rated", "rating": 4}` still works.
- **`POST /api/tickets/<id>/complete`** (console, "Mark fixed with photo"):
  - Multipart with a file plus an optional `note` field, or JSON `{"photoUrl"?, "photo"?: "<base64>", "note"?}`.
  - Sets `status: done` and `completion`.
- **`POST /api/tickets/<id>/confirm`** (app), body `{"fixed": true|false, "note"?}`. Only valid when the status is `done`.
  - `true` sets `confirmation`. Then show the stars.
  - `false` reopens the ticket: status `assigned` with the same technician, `reopenCount + 1`, and a timeline row "Reopened: not fixed". The console sees it straight away.
- **`POST /api/tickets/<id>/rate`** (app), body `{"rating": 1..5, "comment"?}`.
  - Only valid when the status is `done`.
  - Sets `status: rated`.
  - Also sets `confirmation.fixed = true` if the resident skipped the confirm step.
- **`POST /api/tickets/<id>/sla`** (console demo control), body `{"minutes": 2}` (due 2 min from now) or `{"expireNow": true}`.
- **`POST /api/sla-demo`** (console), body `{"minutes": 2}` or `{"minutes": null}`. Sets the SLA for every **new** ticket; `null` restores the real SLAs.

### 6.5 Promise Ledger (3.5)
- **`POST /api/promises/<id>/query`** (app), body `{"community", "text"}`. Alias: `POST /api/promise-query` with `{"community", "promiseId", "text"}`.
  - `text` is required; send at most 1000 characters.
  - Returns `{query}`. The item's `queryState` becomes `open`.
- **`POST /api/queries/<id>/answer`** (console), body `{"answer": "…"}`. This sets `answered`, and posts the answer into chat as the manager.

### 6.6 Home data (3.1)
- **`POST /api/notices`** (console), body `{"community", "title", "body"}`. The v1 alias `/api/notice` still works.
- **`POST /api/notices/<id>/delete`** (console).
- **`POST /api/sky`** (v1, console), body `{"community", "windKmh"?, "status"?, "note"?, "capacityNow"?, "tempC"?, "aqi"?}`.
  - Sending `windKmh`, `status` or `note` switches to `mode: "manual"`.
  - **`{"community", "mode": "live"}`** returns to the live feed.
  - `capacityNow` alone does not change the mode.
- **`POST /api/sky/refresh`** (console): fetches the live feed now.

### 6.7 People photos (3.1, 3.4)
- **`POST /api/people/<id>/photo`** (console): multipart, raw or JSON base64. Sets `photoUrl`, which is persisted in `console/data/people.json`.
- **`POST /api/people/<id>`**, body `{"photoUrl": null}`: removes the photo.

### 6.8 Ops
- **`POST /api/reset`** (v1) re-seeds both worlds: chat, tickets, bookings, invites, queries and notices back to the samples. It keeps uploaded media and people photos.

---

## 7. What the app has to do (checklist for the iPhone agent)

1. **Decode the new keys.** Every one is optional on the Swift side, so an older server still decodes.
2. **Home:**
   - Notices section from `notices`.
   - Day's plans from `plansToday`, with `plansUpcoming` as a fallback "Coming up".
   - Sky card with `windKmh`, `tempC` and `conditions` (live).
3. **Profile:**
   - Family and vehicles from `profile`.
   - Home label from `profile.home.label`, "Tower 1 · Flat D".
4. **Residence Manager intro and chat avatar:** `people.manager.photoUrl`, falling back to the monogram.
5. **Invite:**
   - `POST /api/invites`, then a `ShareLink(url)`.
   - A guest list on Access from `invites`, with status pills.
   - Decide with `POST /api/guest/decision` and **check the HTTP status**.
6. **Report from 3D:**
   - Send `fixture` and `kind: "repair"`.
   - Optional photo: PhotosPicker or camera, then `/api/photos`, then `photoUrl`. You can also inline it as `photo`.
   - Add `NSCameraUsageDescription` and `NSPhotoLibraryUsageDescription`.
7. **Ticket card (repair only):**
   - Technician photo from `technician.photoUrl`.
   - Timeline.
   - Completion photo.
   - "Yes, it's fixed / Not fixed" via `/confirm`, then stars via `/rate`.
   - "Escalated to …" from `escalatedTo`.
8. **Live Activities:** start the technician activity **only for `kind == "repair"`**.
9. **Bookings:** `status` and `when` from the server. Keep bookings out of Requests and ratings.
10. **Promise Ledger:**
    - Rename the screen to "Promise Ledger".
    - Group the list by `category` in `promiseCategories` order.
    - Evidence viewer: photos and certificate PNG, with the PDF via QuickLook if you like.
    - Free-text query via `/api/promises/<id>/query`.
    - Show "Query open" or "Answered" from `queryState`, with the answer from `queries`.

## 8. Migration from v1 (the only behaviour changes)

| v1 behaviour | v2 behaviour |
|---|---|
| Malformed JSON body appended an empty chat message | 400, nothing created |
| `POST /api/chat` with empty text created a message | 400 |
| Any status could be set on a ticket | Checked against the transition table; illegal changes return 409 |
| `/api/request` tickets had no kind | `kind: "service"` |
| `/api/guest/decision` with an unknown id returned 200 | 404 |
| Notices started empty | Two sample notices per community (`sample: true`) |
| Sky wind and temperature were static until the console moved the slider | Live from Open-Meteo (`mode: "live"`); moving the slider switches to `manual` |

## 9. Running it

See also `console/README.md`.

```
python mav-ios/console/server.py          # or the "mav-console" entry in .claude/launch.json
# console:   http://localhost:5700
# health:    http://localhost:5700/api/health
# app:       Profile → long-press the monogram → Demo console → http://<LAN-IP>:5700 (printed at start)
```
- Standard library only; Python 3.10 or newer.
- Weather needs internet on the laptop. Without it the Sky card keeps the last value, and the console slider works as before.
- The laptop and the phone must be on the same Wi-Fi, with no client isolation.
- To regenerate the sample certificates (needs Pillow): `python mav-ios/console/tools/make_certificates.py`.
