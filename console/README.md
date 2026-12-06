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
   - **Assign**, then **On the way** and **Arrived**, then **Mark fixed with photo…**.
   - The resident then confirms (or reopens) and rates.
   - For the escalation, either:
     - set **SLA: Demo · 2 min** in the header before the resident reports; or
     - press **Expire now** on a ticket.

     The server escalates it to the Estate Manager within 5 s.
5. **Promise Ledger**
   - Queries arrive under **Promise Ledger**, linked to their item.
   - Answer there: the answer also reaches the resident's chat.
6. **A different world:** switch IRIS / Wave in the header. Each community has its own state.
