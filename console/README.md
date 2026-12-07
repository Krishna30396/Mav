# MAV POC console and server

The console plays the Residence Manager and the operations team, and simulates the gate and the Sky Island weather station. The API the iPhone app uses is in `../docs/api-contract-v2.md`.

## Run

```
python mav-ios/console/server.py        # or the "mav-console" entry in .claude/launch.json
```

- Console: http://localhost:5700
- Health: http://localhost:5700/api/health
- Phone: in the app, long-press the Profile monogram, then set the Demo console to the `http://<LAN-IP>:5700` address shown in the console header (it is also printed at start).

Requirements:
- Python 3.10 or newer, standard library only.
- The laptop and the iPhone on the same Wi-Fi, with peer-to-peer traffic allowed (no client isolation).
- Internet on the laptop for the live Sky Island weather from Open-Meteo, which is free and needs no key. Without it the last value is kept, and the console's wind slider still works.

## State

- The worlds are held in memory: chat, tickets, bookings, invites, queries and notices. **Reset demo** re-seeds them, and so does a restart.
- Uploaded photos are stored in `data/media/`.
- People photos are recorded in `data/people.json`.
- Both survive a reset and a restart. `data/` is git-ignored, because it may hold real staff photos.
- The sample certificates are in `assets/certificates/`. To regenerate them, run `python tools/make_certificates.py`, which needs Pillow.

## The six moments from the console side

1. **First open**
   - **Sky & notices** shows the live Sky Island status. Moving the slider overrides it; **Back to live feed** undoes that.
   - Send notices from the same tab.
   - Add real staff photos on **Team**. Until one is added, the app shows initials.
2. **Ask the Residence Manager**
   - Reply in the inbox.
   - On the resident's message, **→ Booking** or **→ Service request** opens a prefilled form; the presets are Sky Island sunrise and Car wash.
   - Each one posts a confirmation into the chat.
3. **A guest arrives**
   - Invites the resident sends appear under **Guests**.
   - **Simulate arrival** raises the gate event with the guest's name.
   - The resident's approval or decline shows at the top of the tab.
   - **Open guest pass** shows the page the guest received.
4. **Something needs fixing**
   - A tapped fixture arrives with its id, room and photo.
   - Pick it in the queue, **Assign** a technician, then **On the way**, **Arrived**, **Done** (or **Done, with a photo**).
   - The resident then confirms (or reopens) and rates.
   - For the escalation, either:
     - set **Response time: Demo · 3 min** in the header before the resident reports; or
     - press **Miss the response time now** on a ticket.

     The server escalates it to the Residence Manager within 2 s; press it again for the Head of Facilities.
5. **Promise Ledger**
   - Queries arrive under **Promise Ledger**, linked to their item.
   - Answer there: the answer also reaches the resident's chat.
6. **A different world:** switch IRIS / Wave in the header. Each community has its own state.

## Phase 3: requests, response times, guests (API for the app)

All bodies are JSON. Every write answers `{ok, version, …}`; errors are `{ok:false, error}` with 400/404/409.

**Ticket fields** (in `/api/state`, `/api/tickets`, `/api/updates`): `id, kind (repair|service), title, location, category,
status (raised|assigned|on_way|arrived|done|rated|cancelled), statusLabel (Received|Assigned|On the way|Arrived|Done|Cancelled),
stage (received|assigned|on_way|arrived|done), stages[{id,label,reached}], room{id,name}, surface, point{x,y,z}, fixture,
resident{name,home}, note, photoUrl, technician{id,name,role,trade,phone,initials,photoUrl}, etaTs, createdTs,
slaMinutes, slaDueTs, slaBasis (category|demo), slaState (ok|due_soon|lapsed|met|missed), slaSecondsLeft, respondedTs,
escalated, escalationLevel (0|1|2), escalation{level,ts,reason,to{person},next{ts,to}|null}, escalatedTo, escalations[],
timeline[{status,label,ts,by}], completion, confirmation, rating, messageId`.

The response time is met when someone has **arrived** (or it is done). Electrical and Plumbing 120 min, other repairs
240 min. Lapsed and still waiting: level 1 to the Residence Manager (Wave: the concierge desk). Still waiting after a
further window (the response time again, at most 60 min): level 2 to the Head of Facilities. Each step is a timeline event.

| Method | Path | Body / query | Answer |
|---|---|---|---|
| POST | `/api/tickets` | `{community, kind:"repair", source:"3d", title, category, room:{id,name}, surface, point:{x,y,z}, note?, photoUrl? or photo (base64), slaMinutes? (0.5–1440, demo)}` | `{ticket}` |
| GET | `/api/tickets?community=iris[&status=open]` | | `{tickets, serverTime}` |
| GET | `/api/tickets/{id}` | | `{ticket}` |
| POST | `/api/tickets/{id}/assign` | `{techId, etaMinutes?}` | `{ticket}` |
| POST | `/api/tickets/{id}/advance` | `{}` next step | `{ticket}` |
| POST | `/api/tickets/{id}/status` | `{status}` | `{ticket}` |
| POST | `/api/tickets/{id}/sla` | `{minutes}` or `{expireNow:true}` | `{ticket}` |
| GET | `/api/technicians` | | `{technicians, slaMinutes}` |
| GET | `/api/updates?community=iris&since={version}&wait=25` | long-poll | `{version, changed, serverTime, tickets, guest, chat (last 30)}` |
| GET | `/api/stream?community=iris` | Server-Sent Events | `event: update` with the `/api/updates` body; `: ping` every 15 s |
| POST | `/api/guest/decision` | `{id: guestId, decision: "approved"|"declined"}` | `{guest}` (404 if unknown) |
| GET | `/api/guest?community=iris` | | `{guest, gateLog}` |
| POST | `/api/chat/{messageId}/request` | `{}` (optional `title, category, techId`) | `{ticket, message}`; a second call returns the same ticket with `existing:true` |

Polling: call `/api/updates` with the last `version` you saw; it returns at once if anything changed, otherwise after
`wait` seconds with `changed:false`. Then call again with the new `version`.

The technician roster is `data/technicians.json` (git-ignored with the rest of `data/`); without it the server uses
its built-in five technicians.
