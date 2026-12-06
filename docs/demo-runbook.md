# MAV POC: demo runbook

A step-by-step script for the six SOW moments (`docs/MAV_SOW_POC.pdf` §3), with what to do on the iPhone and on the laptop console at each step. The API behind it is `docs/api-contract-v2.md`; the console is described in `console/README.md`.

Two people make the demo easiest: one holds the iPhone (the resident), one drives the console (the Residence Manager and the building).

---

## Before the room fills (15 minutes)

### Laptop
1. Join the demo Wi-Fi. Peer-to-peer traffic must be allowed (no client isolation). Internet is needed for the live Sky Island weather.
2. Start the console: `python mav-ios/console/server.py` (or the "mav-console" entry in `.claude/launch.json`).
3. Open `http://localhost:5700` in the browser. The header shows the laptop's address, for example `http://192.168.1.6:5700`.
4. Press **Reset demo**. Both worlds go back to the sample state: two notices each, empty chat, no tickets, invites or queries.
5. In the header, set the SLA selector to **Real SLAs** for now (it stays as you left it; Reset does not change it).
6. Optional: on **Team**, upload real staff photos (Meera, Ravi, Sanjay). Without them the app shows initials. Never use stock or generated faces.

### iPhone
1. Join the same Wi-Fi.
2. Check the sideloaded build is less than 7 days old (free-account signing expires after 7 days; re-run `setup/xt.sh dev run`).
3. Settings → MAV: allow **Notifications**, **Live Activities** and **Local Network**. The first launch asks for Local Network; say Allow.
4. Settings → Face ID & Passcode: Face ID set up (the passkey step uses it).

### The console address
The app tries, in order:
1. the address that answered last time;
2. the address typed in the hidden presenter field;
3. the default, `http://192.168.1.6:5700`.

So if the laptop is on `192.168.1.6`, nothing needs setting. Otherwise:
1. Sign in (or, if already signed in, tap the monogram at the top right of Home to open Profile).
2. **Long-press the large monogram** in Profile. A "Demo console" section appears.
3. Type the address from the console header. `192.168.1.20` is enough: the app adds `http://` and `:5700`.
4. Press **Go** on the keyboard, or **Connect**. The dot turns **Live**, and the line under the field reads "Connected to http://…".

On the console, the "iPhone live" dot lights up when the phone is polling.

### Fresh first open
To show moment 3.1 as a true first open, start from a signed-out phone: Profile → **Sign out**. Signing out also resets the Residence Manager's one-time introduction.

---

## 3.1 First open

**Story:** a resident opens MAV for the first time and is recognised.

| | iPhone | Console |
|---|---|---|
| 1 | Launch MAV. The Raghava loader plays (skyline, RAGHAVA, "If it's rare, it's Raghava"). Swipe or tap "Scroll to enter". | — |
| 2 | **Welcome home.** Type any 10-digit mobile number (the field formats it as `98765 43210`), then **Continue**. | — |
| 3 | **We found your home.** The card shows Tower 1 · Flat D, IRIS by Raghava, Raidurg, and "Owner · Ananya Rao" from the console's sample profile. Tap **Continue with passkey**; Face ID confirms. | — |
| 4 | "Good evening, Ananya." Then IRIS Home appears. | — |
| 5 | After a moment, **Meera Iyer introduces herself**: her photograph (or monogram), "Tower 1 · on site 8 AM – 10 PM" and a short message. Tap **Message Meera** (opens the chat) or **Not now**. It appears once; Sign out resets it. | If a photo was uploaded on **Team**, it shows here. |
| 6 | **Home shows:** the greeting, the one thing that needs attention, Meera, the **Sky Island** card with its live status on the second line ("Open until 11 PM · 22° · wind 7 km/h", from the weather feed), **Today's plans** (or "Nothing planned today"), and **Notices** (water tank cleaning, lift servicing). | **Sky & notices**: the live feed (Open-Meteo, Raidurg). Send a notice to show it arriving: it appears on Home and as a notification. Moving the wind slider overrides the feed; **Back to live feed** undoes it. |
| 7 | Profile (monogram, top right): Tower 1 · Flat D, the masked phone number, **Family** (Rohan, Ira, Kamala) and **Vehicles** (Mercedes-Benz GLE 300d, Hyundai Ioniq 5, with bays). | — |

What to say: no password, the home is already linked, the person who looks after the family introduces herself, and the Sky Island status is live weather.

Real passkeys need a paid Apple developer account and an associated domain. Until then, Face ID through the system prompt stands in for the passkey ceremony.

---

## 3.2 Ask the Residence Manager

**Story:** the resident asks in plain words and a person responds.

| | iPhone | Console |
|---|---|---|
| 1 | **Concierge** tab. Tap the chip "Car wash tomorrow morning" and **Send**. The chip leaves; the others stay. Tap "Sky Island at sunrise for two" and **Send**. (Each chip disappears only once its exact text has been sent.) | Each message appears in the **Residence Manager inbox** within a second. |
| 2 | — | Reply in plain words, for example "Of course, Ananya. I'll arrange both now." |
| 3 | Meera's reply arrives in the thread, with a notification banner. | On the resident's message, press **→ Booking** (preset: Sky Island sunrise) and **Create booking · confirm in chat**. |
| 4 | A two-line row appears in the chat: "Sky Island · sunrise for two" over "Tomorrow 6:30 AM · Meera confirmed your booking", with a **Confirmed** pill. The preset uses the next sunrise, rounded to 5 minutes, so the time varies with the date. | Press **→ Service request** (preset: Car wash, Valet team) and **Create request · confirm in chat**. |
| 5 | A second row: "Car wash · Tomorrow 7:00 AM" over "Valet team · Meera has your request", with a **Confirmed** pill. The pills update in place as the console moves things on (Done, Cancelled). | Optional: **Mark done** on the car wash; the row's pill turns **Done** and "Done · Car wash" posts. |
| 6 | **Home → Coming up** (or Today's plans, when it is today): the sunrise booking and the car wash, each with its state. | — |

Notes:
- A car wash is a **service** request. It never starts the technician Live Activity, never shows Raised → Fixed steps and is never rated. Only repairs do.
- **If a message can't be sent** (Wi-Fi drops, the console is closed), it stays in the thread, slightly faded, with "Not sent · tap to try again". Tap it to resend. Nothing disappears silently.

---

## 3.3 A guest arrives

**Story:** the resident is told about a guest without opening the app.

| | iPhone | Console |
|---|---|---|
| 1 | **Access** tab → **Invite a guest**. Type "Arjun Mehta", choose **Next 3 hours** (or This evening / Tomorrow morning / Tomorrow evening), then **Create the pass**. | — |
| 2 | **Arjun is invited.** The pass shows the name, "Guest of Ananya Rao", the time window, IRIS by Raghava · Tower 1 · Flat D, the pass code and its QR. Tap **Share the invitation**: the share sheet offers Messages, WhatsApp and so on, with the link. | **Guests** shows the invite. **Open guest pass** shows the page the guest receives (any phone on the Wi-Fi can open the link). |
| 3 | Close the pass. Access now lists **Your guests**: Arjun, the window, **Invited**. Tap a guest to see the pass again, or cancel the invitation. | — |
| 4 | **Lock the phone** (side button). | Within about 30 seconds of locking, press **Simulate arrival** on Arjun's invite. |
| 5 | The lock screen shows the **Live Activity**: Arjun's monogram, "Arjun Mehta is at the gate", "Invited by Ananya · Gate 2 · pass … verified", with **Decline** and **Let in**. (In the app, Access shows the time and "Gate 2".) On a Dynamic Island iPhone, it also appears in the island (long-press to expand). | — |
| 6 | Tap **Let in** on the lock screen. | The guest card shows "Let in by the resident · lift sent to the lobby" straight away; the invite reads approved. |
| 7 | The activity changes to "Guest let in · Lift waiting at the lobby" and leaves the lock screen after a few seconds. In the app, Access shows "Your guest is on the way" and the list shows **Let in**. | — |

Notes:
- The decision is checked: the Live Activity closes only once the console has recorded it. If the console can't be reached, the activity stays, its line reads "Not sent yet. Tap again to retry", and the buttons remain. In the app, a calm "Not sent yet" line appears under Approve and Decline.
- Lock-screen limit: without a paid account there is no push, so the gate event reaches the lock screen only while MAV is open or **within about 30 seconds of locking**. Fire **Simulate arrival** right after the phone is locked. If MAV was swiped away, nothing appears.
- In-app alternative: leave MAV open on any tab. A banner appears at the top with **Let in** and **Decline**.

---

## 3.4 Something needs fixing

**Story:** the resident points at the problem and follows it to completion.

### Set up the 2-minute SLA (to show the escalation)
Choose one, **before** the resident reports:
- In the console header, set the SLA selector to **Demo · 2 min**. Every new ticket is then due 2 minutes after it is raised.
- Or, on any open ticket, press **Due in 2 min** or **Expire now**.

The server escalates a lapsed open ticket to **Sanjay Menon · Estate Manager** within 5 seconds. Set the selector back to **Real SLAs** afterwards.

### The flow

| | iPhone | Console |
|---|---|---|
| 1 | **Home → Your Residence → Explore** (My Residence). Tap the 3D model (or the cube button). The evening 3D home of Tower 1 · Flat D opens. | — |
| 2 | Tap a light fitting: the **dining pendant**, the **living ceiling light**, the **master bedroom light**, the **kitchen light** or the **drawing room chandelier**. It glows, and a card shows its name and room. Tap **Report a problem**. | — |
| 3 | **Report an issue** (Pendant light · Dining · Tower 1 · Flat D). Choose "Not switching on", add a note if you like, then **Add a photo** (Photos picker) and choose one. **Send request**. | — |
| 4 | The 3D home closes and the new request card appears on My Residence: the title, the location, your photo, "Meera has your request · due by …". | The ticket appears with the fixture (pendant · Dining), the resident's photo and its SLA countdown. |
| 5 | — | Pick **Ravi Kumar** (auto-picked for Electrical), set an ETA, **Assign**. |
| 6 | The card shows Ravi's photo (or monogram), "Electrician" and the ETA countdown. **Lock the phone within 30 s**: the technician **Live Activity** shows "Ravi Kumar is assigned", the pendant and the room, and "by 7:20 PM" (the ETA as a time, not a countdown). The card reads "Ravi will be with you by 7:20 PM". | **On the way**, then **Arrived**. |
| 7 | The Live Activity and the card follow: "Ravi Kumar is on the way", "Ravi Kumar has arrived". | **Mark fixed with photo…**, choose the completion photo and add a note. |
| 8 | The activity says "Fixed · please confirm in MAV". The card shows the completion photo, "Fixed by Ravi Kumar at …" and the note, then **Is it working now?** with **Yes, it's fixed** and **Not fixed**. | — |
| 9 | Optional: **Not fixed** reopens it with Ravi; the console sees "Reopened: not fixed" at once and the old ETA is cleared. | Press **Mark fixed with photo…** again (optionally re-assign with a new ETA first). The phone asks "Is it working now?" again. |
| 10 | **Yes, it's fixed**, then **How was Ravi's visit?** with five thin stars. Tap four: they fill with champagne. | The ticket shows the confirmation and ★★★★. |

### The escalation (2-minute SLA)
| | iPhone | Console |
|---|---|---|
| 1 | With **Demo · 2 min** set, report another fitting (for example the living ceiling light) and leave it. | Assign it, or leave it raised. |
| 2 | After 2 minutes, a notification arrives: "Escalated to Sanjay Menon · Estate Manager". The card shows Sanjay's monogram and "Sanjay Menon, Estate Manager, is looking after this", with "Escalated · it was due by …". Home's top row reads "Escalated to Sanjay Menon". | The ticket shows the escalation, with its time, in the timeline. |

The card's **Timeline** link shows every step with its time (raised, photo added, assigned, escalated, reopened, confirmed, rated).

---

## 3.5 The Promise Ledger

**Story:** the resident sees that what was promised was delivered.

| | iPhone | Console |
|---|---|---|
| 1 | **My Residence → Promise Ledger** (or **More → Your home → Promise Ledger**). "6 of 6 promises delivered." Items are grouped: **Your home** (Tower 1 · Flat D), **Tower** (Tower 1), **Community** (IRIS by Raghava). | — |
| 2 | Open "Air-conditioning in every room". It shows Delivered, the date, who signed it off, and the **Evidence**: a sample commissioning certificate and a photograph. | — |
| 3 | Tap the certificate. It opens full screen (pinch to zoom). Tap **Open the PDF** to see it in Quick Look. Close, then tap the photograph. | — |
| 4 | **Raise a query**: "Is the study unit on the same warranty?" → **Send to Meera**. The item now shows **Query open**, and the query appears under "Your queries". | The query appears under **Promise Ledger**, linked to the item. |
| 5 | — | Type an answer and press **Send answer**. |
| 6 | The answer appears under the query ("Meera Iyer: …"), the pill turns **Answered**, and the answer also arrives in the chat as a message from Meera, with a notification. | — |

The certificates are clearly marked SAMPLE.

---

## 3.6 A different world

**Story:** the same app becomes a different community.

| | iPhone | Console |
|---|---|---|
| 1 | Home → tap the monogram (top right) → Profile → **Your homes** → **Wave by Raghava** (Tower 3 · Residence 1904 · Premium). | Switch the console header to **Wave** to drive that world. |
| 2 | The app redraws as Wave: navy and gold, Wave's gold wordmark, a full-width blue-hour render of the towers and the 19th-floor Sky Bridge, and a centred **uppercase Didone greeting** (Bodoni Moda, Wave's type) over clean sans headings. | — |
| 3 | The first time, the **Wave Concierge** desk introduces itself (once). | — |
| 4 | **Wave Home is a different composition:** an at-a-glance row (Rooftop with live temperature and wind, the 24×7 Concierge desk, the residence: 3 BHK · 1,660 ft²), the day as an itinerary with times on the left, **Premium at Wave** (Rooftop pool and café, Sky Bridge, Golf Simulator, Clubhouse Lounge, Podium Gardens), and Wave's notices. My Residence shows the floor plan rather than the 3D home. The chat, tickets and plans are Wave's own. | Send a chat reply or a notice in the Wave world to show it is live. |
| 5 | Profile → **Your homes** → **IRIS by Raghava**. IRIS returns: olive night, Cormorant greeting, the Sky Island, Meera. | Switch the console header back to **IRIS**. |

---

## After the demo
- Console: **Reset demo**, and set the SLA selector back to **Real SLAs**.
- Uploaded photos stay in `console/data/media/` (git-ignored). Delete them by hand if they were real.

## If something goes wrong
| What you see | What to do |
|---|---|
| Profile → Demo console says **Offline** | Same Wi-Fi? Laptop address changed? Type the address from the console header and press Connect. The app keeps trying the saved address and the default. |
| A message in the chat says "Not sent · tap to try again" | Tap it once the dot is Live again. |
| No Live Activity on the lock screen | Fire the console event within 30 s of locking, with MAV opened first. Check Settings → MAV → Live Activities. |
| The Sky Island card has no live dot | The laptop has no internet. The last value stays; the slider on **Sky & notices** still works. |
| The 3D home shows "Preparing your home" for long | It builds once per launch in the background; open My Residence a few seconds after sign-in. |
| The guest's Live Activity keeps its buttons after a tap | The decision did not reach the console. Check the connection and tap again. |
