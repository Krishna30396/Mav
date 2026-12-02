# MAV UI cleanup log

This pass cleaned up the UI: it made screens responsive and removed slop. Layouts, colours and brand are unchanged. `Home3D`, `FloorPlan` and `HomeModel` were not touched. Networking, Store logic and the console API are also unchanged; the only edits there are user-visible strings.

Build: `xt.sh dev build` produced "Build complete!" after a forced full recompile, with no errors or warnings.

## Shared

| File | Before → after | Reason |
|---|---|---|
| Brand.swift | `greetingTone` ("Your evening at IRIS", "Make waves") → removed | It repeated the greeting and read like marketing |
| Brand.swift | Added `Community.deskTitle` ("Manager" for Signature, "Concierge" for Premium) and `Manager.short` ("Meera" / "the concierge") | One name per concept. Replaces ad-hoc `tier == "Signature"` checks and `name.components(...).first!` (which gave "Ask Wave") |
| Brand.swift | IRIS role "Your Residence Manager" → "Residence Manager". Wave role "Shared concierge desk · 24×7" → "Open 24×7" | The Wave role repeated "Concierge" from the name |
| Brand.swift | The manager intros opened with a hardcoded "Good evening, Ananya. I'm Meera, your Residence Manager…" → now just the actionable line | The greeting was hardcoded and the line repeated the name and role shown above it |
| Brand.swift | Wave home "Tower 3 · 1904" → "Tower 3 · Residence 1904" | Same format as IRIS |
| Brand.swift | Added `Greeting.now` (morning/afternoon/evening) and `String.initials` | Replace the hardcoded "Good evening" and the hardcoded "AR" |
| Store.swift | Added `Ticket.techName` and `Ticket.statusHeadline` | One wording per status, used in the app, notifications and the Live Activity. Before, "assigned" read "on the way" in some places and "is assigned" in others |
| Store.swift | Notifications: "has arrived at your door" → "has arrived". "Fixed. Tap to rate how we did." → "Fixed. Tap to rate." Gate body "…Let in or decline from the lock screen." → guest detail only. "Your technician" → "Technician" | Consistent wording, no narration |
| Store.swift / LiveActivity.swift | Guest end states "Lift is waiting at the lobby" and "…· your floor only", plus "The desk has been told" → "Lift waiting at the lobby" / "Gate informed" in both places | The two places disagreed |
| Store.swift | The fixed Live Activity showed "Fixed" with "{title} · tap to rate" → "Fixed" with "{title}" | Rating happens in the app |

## Screens

| File | Before → after | Reason |
|---|---|---|
| MAVApp.swift | Tab labels "Manager/Concierge" (inline tier check) → `deskTitle`. "My Home" → "My home" | One source for the name, and sentence case |
| HomeView.swift | Hero used a fixed 300 pt image, `.padding(.top, 60/66)` and a fixed-size text overlay → content-sized hero (`minHeight` with `@ScaledMetric`, plus the real `safeAreaInsets.top` from a GeometryReader). Controls now sit in an overlay below the inset, and the text block reserves room under them | Works on SE through Pro Max and Dynamic Island devices. Large text grows the hero instead of clipping |
| HomeView.swift | Hardcoded "AR" profile button at 38 pt → `residentName.initials` at 44 pt (scaled) | Removes fake data and meets the tap-target minimum |
| HomeView.swift | Hero eyebrow `greetingTone` → removed. "Good evening" → `Greeting.now` | Double label, and the greeting was always "evening" |
| HomeView.swift | Footer "MAV · IRIS by Raghava" → removed | Slop |
| HomeView.swift | Empty state "Nothing planned. Ask Meera for anything." → "Nothing planned" | Narration |
| HomeView.swift | Plan cards: fixed width 190 with `lineLimit(1)` → `@ScaledMetric` width with `lineLimit(2)` | No truncation at large text |
| HomeView.swift | Sky card: fixed 150 pt image with overlay text → content-sized, `minHeight` scaled, image as background. `ViewThatFits` stacks the stats under the name when the row doesn't fit | Stops clipping at large text |
| HomeView.swift | Home tiles had subtitles ("Your Residence Manager", "Live capacity", "Tap it on your 3D home", "What Raghava committed") → removed. "Ask Meera"/"Concierge" → "Ask {short}". "Promise Ledger" → "Promises" | Double labels and narration. One name per concept |
| HomeView.swift | Tiles: fixed `minHeight: 150` and 40 pt icon → scaled metrics. The grid drops to 1 column at accessibility sizes | Responsive |
| HomeView.swift | NowCard: guest row with a no-op "Respond" → removed (GuestBanner already handles it). Sky row "See" did nothing and had the sub "Announced in advance" → "View" opens the Sky sheet, no sub. Done row sub "How did we do?" → removed (the "Rate" button says it). Tech row uses `statusHeadline`. Line limits 1 → 2–3 | Dead buttons, double labels, truncation |
| HomeView.swift | SkyPill "Windy · limited" → "Limited" | The note beside it already explains the cause |
| HomeView.swift | Live/Offline dot: offline was `warn` → `bad`. Literal paddings (10/6/8/4/5) → `Space.*` | Same status colour as Profile, and spacing tokens |
| HomeView.swift | GuestBanner: 40 pt icon and 10 pt button padding → 44 pt icon and 44 pt minimum button height | Tap targets |
| ManagerChatView.swift | Fake "WhatsApp" / "Call" menu → removed. The navigation title repeated the name shown in the header → nav bar hidden, so the header shows the name once | Dead controls and a double label |
| ManagerChatView.swift | "· usually replies in 2 min" → removed. The always-green dot → tied to `store.connected` | Fake status |
| ManagerChatView.swift | Suggestion "Sunrise Sky Island for two on Saturday" (shown in Wave too) → "{skyName} at sunrise for two" | Wrong community name in Wave |
| ManagerChatView.swift | Send button 40 → 44 pt. Chips and text field get a 44 pt minimum height. Literal paddings/radii (14/10/12/8/18/20) → `Space.*` / `Radius.m` | Tap targets and tokens |
| MyHomeView.swift (header strip) | Model container `height: 360` → `containerRelativeFrame` = min(360, 55% of the screen). Prompt "Drag to look around. Tap what needs fixing." → "Tap what needs fixing". `lineLimit(1)` → 2. "Report" button gets a 44 pt minimum height, `Space.*` padding and `fixedSize` | Fits the SE, less narration, tap targets |
| MyHomeView.swift | Section "Your requests" → "Requests". Title "My Home" → "My home" | One word for requests, sentence case |
| MyHomeView.swift (ReportSheet) | Title "Report" plus a "What" row → the title is the fixture name, "What" row removed. Footer "The exact spot is pinned…" → removed. "Anything else (optional)" → "Note (optional)". "Add a photo" (dead) → removed. "Raise request" → "Send request". SLA footer ("…within 4 hours…escalates automatically", hardcoded) → removed | Double label, narration, dead UI, and a hardcoded SLA that could contradict the ticket |
| MyHomeView.swift (TicketCard) | "SLA: attended by {time} · escalates if missed" → "Due by {time}" (clock label). " Thanks, rated" → "Rated" (with an a11y label). Stars: tiny buttons → 44 × 44 with a11y labels, and `ViewThatFits` stacks them under "How did we do?" when they don't fit. The ETA column had a fixed width of 80 → `fixedSize`. Tech avatar `prefix(1)` → `initials`. "Technician" role fallback → shown only when the role exists. The "Fixed" step label uses `StatusTone.good` | Narration, tap targets, clipping, status colour |
| PromiseLedgerView.swift | Summary ring always at 100% plus the description "Every commitment for…" → ring and description removed. The count line "N of N delivered" stays | Fake ring and narration |
| PromiseLedgerView.swift | Title "Promise Ledger" → "Promises" (matches tab and tile). Footer "Sample commitments for the demo…" → removed | One name and no narration |
| PromiseLedgerView.swift | The segmented picker truncates at accessibility sizes → menu picker at those sizes | Responsive |
| PromiseLedgerView.swift | Rows had a green check plus "Delivered {date}" → the check (a11y "Delivered") plus "{scope} · {date}" | Double label |
| PromiseLedgerView.swift | Detail: "Raise a query" → "Ask about this". "Query sent to Meera Iyer" → "Sent to {short}". Detail rows: fixed 110 pt key width → `minWidth`, stacked at accessibility sizes. The button gets a 44 pt minimum | One wording for "sent", no clipping |
| PromiseLedgerView.swift (data) | "02 Nov 2026" / "05 Nov 2026" → "2 Nov 2026" / "5 Nov 2026". Wave scope "Clubhouse" → "Community" (no filter matched it). "Privacy as promised: four residences on each of 45 floors." → "On each of the 45 floors." | Consistent dates, working filter, no restated title |
| SignInView.swift | ZStack with `Spacer` (content clipped at large text on SE) → GeometryReader + ScrollView with `minHeight` = screen height and bottom alignment. The background image moved to `.background` | Scrolls instead of clipping. The scaledToFill image no longer widens the layout |
| SignInView.swift | "Welcome home." → "Welcome home". The subtitle repeated `fullName` under the logo → home + place. "No passwords. Your phone number was linked…" → removed. "MAV" wordmark footer → removed | Double label and narration |
| SignInView.swift | Welcome "Good evening,\n{name}." plus `greetingTone` → "{Greeting.now},\n{name}" | Real greeting and no tone line |
| SignInView.swift | Logo `height: 44` → `@ScaledMetric`. Buttons: `padding(.vertical, 16)` → 44 pt minimum + `Space.s`. "Sign-in was cancelled." → "Sign-in cancelled" | Responsive and consistent |
| SkyAndProfile.swift (Sky) | The 4-stat HStack squashed at large text → `ViewThatFits`: one row, else a 2 × 2 grid. Labels "km/h wind", "now", "of 60" → value with unit, plus "Wind", "Temp", "AQI", "People" | Responsive and consistent label pattern |
| SkyAndProfile.swift (Sky) | Section "Reserve" → "Time". Footer "Confirmed by your Residence Manager. Closures…" → removed. "Sent to Meera" via `components(...).first!` → `manager.short`. The booking message sent ", Saturday" although no day was shown → removed. Slot rows get a 44 pt minimum and the selected trait | Narration, a hidden fake day, a crash-prone force unwrap |
| SkyAndProfile.swift (Profile) | Hardcoded "AR" → initials at a scaled size. "Owner · one MAV account" → "Owner". Home rows: "{home} · {tier}" → "{home}", radius 10 → `Radius.s`. "Connected to console" / "Not connected" → "Live" / "Offline" (matches Home) | Fake data, slop, one name per concept |
| SkyAndProfile.swift (Profile) | Demo console footer → removed (URL field and status kept). Sign-out footer "MAV · no advertising, no data selling, hosted in India." → removed | Narration |
| MAVWidget.swift | Lock screen: "· MAV" → removed. Headline/detail get `lineLimit(2)` + `minimumScaleFactor(0.8)`. The view is capped at `.xxLarge` Dynamic Type (Live Activities have a fixed height). Timers get `minimumScaleFactor` | No clipping at large text, no double brand |
| MAVWidget.swift | Compact trailing "On way" → "On the way" / "Arrived" / "Fixed" from the status. Dynamic Island headline and detail get scale/line limits | Same words as the in-app steps |

## Left as is, on purpose

- `FloorPlan`'s fixture dots are 26 pt, below the 44 pt minimum. That struct is out of scope because it is being replaced.
- The widget target can't see `Space` / `Radius` (they live in the app target), so it still uses literal 16 / 10 / 6 / 12.
- Demo console placeholder URL, demo sign-in fallback, and code comments: not user-visible, or needed to run the demo.
