# MAV concept round: three minimalist directions

The client rejected the current UI: olive glass, champagne, light serif and lots of layers. It also lags on their Android phone. They want three new minimalist directions for four screens each: **Home, Services, My Home (My Residence) and Concierge**. These are concept mockups to choose from, not production work.

## The client's words (the brief)
- "Really good minimalist designs."
- "Clear bold text where needed."
- "No explanations and too much stuff, because these are high-net-worth individuals."
- "They need clarity and accessibility according to their luxury."
- "Something different than what we are doing."

## Read first
- `skill-frontend-design.md` is Anthropic's frontend-design skill. Follow its process: write a token plan, review it against the brief, then build and critique. Avoid the generated-design tells it lists.
- `skill-minimalist-ui.md` is a community minimalist-ui skill. Take its restraint, its 1px structure and its banned list, but not its literal palette when your direction defines another.

## Hard rules (from the client, non-negotiable)
- **Imagery** comes only from the IRIS brochure: `../../MAV/Sources/MAV/Resources/brochure-*.jpg`, `iris-*.jpg` and `flat3d-poster.png` (the 3D render of the flat). No stock photos, no AI images and no faces of real people. Use monograms for people.
- **Logos:** `iris-logo-white.png` and `iris-logo-copper.png`, which read "IRIS by Raghava". The app mark is `../../brand/mav-mark.png`.
- **Fonts:** only those in `../fonts/` (OFL). Bundle them via @font-face. Nothing may load from the internet; the app runs offline.
- **Copy:** sentence case and no exclamation marks. A named human Residence Manager, not a bot. Calm status: no ticket numbers and no badges. Name things plainly.
- **Performance** (the phone is a Redmi with an Adreno 610):
  - No `backdrop-filter`.
  - No infinite or looping animations.
  - No big blur filters.
  - Static images only. One small, deliberate motion at most, and none needed.
- **Accessibility:**
  - Body text of at least 15px.
  - Contrast of at least 4.5:1 for text and 3:1 for icons and controls.
  - Tap targets of at least 44px.
  - A clear hierarchy that reads at a glance.

## Real content (use it, don't invent other people)
- **Resident:** Ananya Rao (monogram AR). **Home:** IRIS by Raghava, Tower 1 · Flat D, Raidurg, Hyderabad.
- **Residence Manager:** Meera Iyer (MI), on site 8 AM – 10 PM.
- **Live moment:** Rohan Mehta is at the gate now, invited by Ananya. The actions are Decline and Approve, with **Decline on the left and Approve on the right**.
- **Notices:**
  - "Water tank cleaning, Tower 1": the water supply pauses on Thursday from 2 to 3 PM.
  - "Lift servicing on Saturday": Lift 3 is serviced from 10 AM to noon.
- **Sky Island:** open until 11 PM, 24°, wind 9 km/h.
- **Services:** Invite guests, Book amenities, Housekeeping, Maintenance. You may also show: Promise Ledger (the builder's commitments, with evidence) and Profile.
- **My Home:**
  - **Facts:** Area 6,605 sft · Bedrooms 4 · Bathrooms 4 + powder · Balconies 5 + 2 sit-outs.
  - **Systems:** Power (normal), Water (planned pause on Thursday), Air conditioning (normal), Lifts (Lift 3 servicing on Saturday), Security (Gate 2 staffed / a guest waiting).
  - **The 3D:** in the real app it is live and turnable. Mock it with `flat3d-poster.png` in the same spot, with an affordance to walk through it.
  - **Requests:** "Pendant light, dining: Arjun is on the way, with you by 7:20 PM".
- **Concierge:** a chat with Meera.
  - Thread: Meera says "How can we assist you today?"; Ananya says "Please arrange a car for my afternoon meeting."; Meera says "Done. Your car will be at the porch at 2:30 PM."
  - Exactly two quick replies above the composer: "Any updates for me?" and "What's new at IRIS?".
  - The tab bar is hidden on this screen, and a back control is shown.
- **Navigation** on the other three screens: five tabs, Home, Access, Concierge, Events and More. The labels must be clear and the icons understood at once: a chat bubble for Concierge and two people for Access. The active state is clear.

## Deliverable per direction (folder `concepts/<direction>/`)
- Four standalone HTML files at a 393 × 852 CSS px phone viewport: `home.html`, `services.html`, `myhome.html` and `concierge.html`. Include an iOS-style status bar strip at the top (9:41, signal, battery). Share one stylesheet, `style.css`, in the folder.
- `tokens.md` holds the token plan: palette (4–6 named hex values), type roles and scale, layout concept with ASCII wireframes, principles, what you revised after reviewing against the brief and why, and contrast checks.
- `shots/` holds a 393 × 852 PNG screenshot of each screen at 2× (786 × 1704). Use headless Chrome: `"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=393,852 --screenshot=<abs out path> "file:///<abs path to html>"`. Look at your shots and critique and fix before finishing ("remove one accessory").

Keep every direction clearly different from the others and from the current olive / champagne / glass app.
