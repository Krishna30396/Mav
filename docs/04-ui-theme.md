# MAV resident app: "Forest night" UI theme (Dec 2026)

This document is the single source for how every screen in `MAV/Sources/MAV` looks. It is taken from the two
reference mockups the client approved (home screen + six-screen board: Home, Guest Arrival, My Residence,
Services, Amenities, Concierge). Code lives in `Theme.swift` (tokens + components); screens only use those.

## 1. Mood
Deep forest green at night, warm ivory type, a single champagne accent, frosted-glass cards with hairline
borders, a high-contrast light serif for anything emotional (greetings, names, titles), a quiet sans for
everything functional. Photography is evening/dusk and always fades into the green. Always dark mode.

## 2. Colour tokens (IRIS)
| Token | Hex | Use |
|---|---|---|
| `bgTop` | `#1F2A20` | top of the screen gradient |
| `bgBottom` | `#0C110C` | bottom of the screen gradient |
| `glass` | white 5.5 % + faint top sheen over a light `.ultraThinMaterial` frost (cards over photos read frosted, as in the mockups) | cards, rows, tab bar |
| `glassStrong` | white 10 % | pressed / selected surfaces, chat bubbles from the resident |
| `hairline` | white 11 % | 1 px card borders, dividers (dividers 8 %) |
| `ink` | `#EDE7DA` | primary text, icons |
| `inkSoft` | `#A9AA97` | secondary text, overlines, inactive tab items |
| `inkFaint` | `#939584` | timestamps, placeholders (≥ 4.5:1 on the green) |
| `accent` (champagne) | `#D8C4A0` | primary buttons (filled), selected tab, selected segment, links |
| `onAccent` | `#1C2219` | text/icons on champagne |
| `gold` | `#C9A665` | status dots "Available", "Approval pending", timeline current step |
| `good` | `#7BC47F` | "All systems normal", delivered |
| `warn` | `#E0B35A` | limited / caution |
| `bad` | `#E5806E` | closed / offline |

Wave keeps the same structure with its own brand (teal-navy `#163039`→`#0A171C`, gold `#C49846`).

## 3. Type
**Three tiers only** (`TypeScale` in Theme.swift):
1. **Display** — light serif, the one big statement per screen: hero 42 (greeting), screen title 30.
2. **Heading** — light serif 19: names and card titles ("Meera Iyer", "Sky Island", collection names).
3. **Text** — sans: body 15 (.subheadline), meta 12 (.caption, `inkSoft`), overline 11 caps (.caption2).
- **Display serif** (`Typeface.display` / `.display(size)`): **Cormorant Garamond Light** (SIL OFL, `Resources/Fonts/`, registered at launch; static Light instance subset to Latin, 250 KB), set ×1.12 for its small x-height. Falls back to New York Light. The 3D viewer uses the same file via `@font-face`.
  All Display/Heading sizes are drawn ×1.12 (Cormorant optical scale), so Heading 19 renders 21.3 pt.
- **Sans** (SF Pro): nav title 17 regular centered; body 15; secondary 13; caption 11–12.
- **Overline**: `.caption2` (11 pt) medium, UPPERCASE, tracking 1.8, `inkSoft` — one modifier, `overlineStyle()`.
- All sizes scale with Dynamic Type (`relativeTo:`).

## 4. Shape and spacing
- Card radius 22 (continuous), small radius 14, buttons are capsules, icon buttons are circles.
- Screen side padding 20; space between sections 28; inside cards 16–18.
- Minimum tap target 44 × 44 (app and the 3D viewer web controls); primary buttons 52 high.
- Content is capped at 560 pt wide and centred (large phones in landscape, iPad).

## 5. Components (all in `Theme.swift`)
- `ScreenBackground` — the green gradient (+ optional photo at the top that fades into it).
- `GlassCard` / `.glassCard()` — glass fill + hairline + radius 22.
- `TopBar` — back chevron (or IRIS logo on Home), centred sans title, one trailing icon.
- `Overline` — section label; optional trailing action ("Explore ↗").
- `PrimaryButton` (champagne capsule, `onAccent` text) and `SecondaryButton` (hairline capsule, ivory text).
- `CircleIconButton` — 44 pt hairline circle (call, message, close, more).
- `Monogram` — person avatar: deep green disc, champagne serif initials, thin champagne ring.
  (No stock portraits: only brochure imagery is used, so people are shown as monograms.)
- `PhotoCard` — brochure photo, dark bottom gradient, serif title, caption, chevron.
- `StatusPill` (champagne fill, dark text: "Pending") and `StatusDot` (dot + text: "Available").
- `PillSegment` — capsule segmented control (selected = champagne fill).
- `TimelineStep` — vertical line with a gold filled dot (current) or hollow ring (next).
- `FloatingTabBar` — glass capsule, 5 items (Home, Access, Concierge, Events, More); selected item
  champagne icon + label with a short underline.

## 6. Imagery (brochure only)
All photos come from the IRIS brochure / website set in `iris-raghava-poc/assets/iris` (copied into
`Resources/`), the floor plan from `research/plans/iris`, the 3D still from our own model. IRIS logo = the
official white wordmark PNG. Wave uses its own brand images.

## 7. Screens
| Tab / screen | Mockup it follows |
|---|---|
| Sign in | Home mood: dusk towers fading into green, logo, serif "Welcome home", champagne button |
| Home | Home: logo + bell + avatar, 3-line serif greeting, status line, guest row, manager row, "Your residence" (My residence ↗ + Sky Island card), plans |
| Access | Guest Arrival: serif headline, guest card, timeline, Approve (filled) / Decline (outline), invite a guest |
| Concierge | Concierge chat |
| Events | see §9 |
| More | Services grid + Spa & Wellness banner + My Residence, Promises, Profile |
| My Residence | My Residence: 3D still with 2D / 3D toggle, room row "All systems normal", Report issue / Home passport / Requests |
| Sheets (report, booking, profile, promise detail) | same tokens: green background, glass rows, champagne primary button |

Deliberate differences from the mockup:
- On Guest Arrival the mockup fills "Decline"; we fill **Approve** (the expected action should be the prominent one).
- People are monograms, not photos (no brochure portraits exist).
- Hero photos are graded towards dusk (saturation 0.6, brightness −0.14) under a stronger scrim, because several
  brochure shots are daylight.
- The 3D stills are transparent PNGs with a feathered edge, so the flat floats on the glow with no frame.
- The tab bar's text is capped at xxxLarge with the large-content viewer, like the system tab bar.

## 8. Responsiveness rules
- Every screen scrolls; nothing is fixed-height except images, which use aspect ratios.
- Rows that can get long use `ViewThatFits` (side by side → stacked).
- Grids use adaptive columns (3 across on phones, more on wide screens, 1–2 at accessibility text sizes).
- Tested sizes: iPhone SE (375 × 667), iPhone 16 (393 × 852), iPhone 16 Pro Max (440 × 956), landscape, and
  Dynamic Type up to AX3.


## 9. Events (amenities for residents)
Tab "Events" = what's booked + what's on + every space, grouped by the brochure's pillars:
- **Your plans** (empty state: "Nothing booked yet") · **This week at IRIS** (curated evenings, Join) ·
  **Collections**: Sky Island, Wellness, Leisure, Work, Celebrations, Stilt level · **Host privately** (concierge).
- A collection groups its spaces by how you get them: **Reserve privately** (concierge arranges, catering/décor/staff),
  **Book a slot** (shared), **Open to residents** (no booking).
- A space: photo, about, Hours / Up to / Access, then day + time + guests and "Reserve privately" or "Request booking",
  plus "Ask the concierge". Every pushed screen has the back chevron, and swipe-back works.
