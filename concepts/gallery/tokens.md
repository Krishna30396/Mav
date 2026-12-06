# Direction B: Gallery

A private gallery. The brochure photograph is the art, hung once per screen as a framed plate. Everything else is the wall label beside it: left-aligned, large and plain.

## Palette

Six values. The interface itself has no hue. All colour on screen comes from the photographs.

| Name | Hex | Used for |
|---|---|---|
| Wall | `#18191B` | Every background, the tab bar, text on ivory |
| Raised | `#232527` | Ananya's own message, the composer field |
| Rule | `#34373A` | Hairlines between label rows (decorative, never the only cue) |
| Edge | `#7A7E7F` | Outlines of controls: Decline, quick replies, composer, monogram ring |
| Mineral | `#A3A6A4` | Secondary text, resting tab icons, chevrons |
| Ivory | `#F0ECE5` | Text, the matte around each plate, the one filled action per screen |

Ivory does three jobs on purpose: it is the text, the matte and the filled button. Approve reads as cut from the same board as the frame above it.

## Type

Two families, bundled from `../fonts/` via `@font-face`. Nothing loads from the network.

| Role | Face | Size / line | Notes |
|---|---|---|---|
| Display, one line per screen | Gloock Regular | 34 / 37 | Balanced wrap, at most two lines |
| Row title in Services | Instrument Sans Bold | 20 / 25 | |
| Fact value | Instrument Sans Bold | 20 / 24 | |
| Row title, button, name | Instrument Sans Bold | 17 / 22 | |
| Body, message, composer | Instrument Sans Regular | 17 / 24 | |
| Systems pair | Instrument Sans Regular, Bold when there is news | 16 / 22 | |
| Note (secondary) | Instrument Sans Regular | 15 / 21 | The floor for text |
| Tab label | Instrument Sans Regular, Bold when active | 12 / 14 | Navigation label, paired with a 24px icon |

No all-caps, no tracked eyebrow labels, no monospace, no italics.

## Layout concept

Each screen is one plate, one display line, then labels. Everything sits on a 20px gutter and is left-aligned. The plate has a 12px ivory matte, a 2px corner and a 1px cut line where the matte meets the print. Controls share the same 2px corner. Nothing is centred except button text and tab items.

```
HOME                        SERVICES                    MY HOME                     CONCIERGE
+-------------------------+ +-------------------------+ +-------------------------+ +-------------------------+
| 9:41              ...   | | 9:41              ...   | | 9:41              ...   | | 9:41              ...   |
| +---------------------+ | | +---------------------+ | | < Home                  | | <  (MI) Meera Iyer      |
| | IRIS                | | | |                     | | | +---------------------+ | |         On site until.. |
| |        towers       | | | |   copper ceiling    | | | |     3D of the flat  | | | +---------------------+ |
| |        at dusk      | | | |                     | | | |                     | | | |       lounge        | |
| |                     | | | +---------------------+ | | +-------------+       | | | +---------------------+ |
| +---------------------+ | | Services                | | | Walk through|-------+ | | How can we              |
| Rohan Mehta             | | [pl] Invite guests      | | Tower 1, Flat D         | | assist you today?       |
| is at the gate          | |      Rohan is at gate   | | 6,605 sft    4          | |      +----------------+ |
| Your guest, just now    | | ----------------------- | | Area         Bedrooms   | |      | Please arrange |
| [ Decline ] [ APPROVE ] | | [pl] Book amenities     | | 4 + powder   5 + 2 ..   | |      +----------------+ |
| ----------------------- | | ----------------------- | | Bathrooms    Balconies  | | Done. Your car will be  |
| Meera Iyer            > | | [pl] Housekeeping       | | ----------------------- | | at the porch at 2:30 PM |
| Your home             > | | ----------------------- | | Water    Planned pause  | |                         |
| Sky Island            > | | [pl] Maintenance        | | Lifts    Lift 3 ...     | | [Any updates] [What's ] |
|                         | |      Arjun by 7:20 PM   | | Security Gate 2 ...     | | [ Message Meera   ] [^] |
| Home Acc Conc Evt More  | | Home Acc Conc Evt More  | | Power    Normal         | |                         |
+-------------------------+ +-------------------------+ | Home Acc Conc Evt More  | +-------------------------+
                                                        +-------------------------+
```

- **Home.** Plate: the towers at dusk, with the IRIS mark in the sky. Label: the live moment as the display line, Decline left (outlined), Approve right (filled). Three rows follow: Meera, your home, Sky Island. Each carries one fact.
- **Services** (the More tab). Plate: the copper ceiling of the tower lobby. Four large rows, each with a small plate. A row shows a second line only when something is happening.
- **My Home.** Plate: `flat3d-poster.png`, shown whole on a dark ground. "Walk through" is a notch that grows out of the matte's lower left corner. Facts are a two-by-two of value over name. Systems are name left, state right.
- **Concierge.** No tab bar. Back, Meera's monogram and hours. Meera's greeting is the display line. Her messages are plain text on the wall, Ananya's sit in a raised block on the right. Two quick replies, then the composer.

## Principles

1. **One plate per screen.** The photograph is framed and given margin. Text is never set over it.
2. **Colour belongs to the photographs.** The interface is graphite, ivory and one grey.
3. **A label speaks only when there is news.** A service row has a second line only while something is live. A system state is bold only when it is not normal.
4. **One filled thing per screen.** Approve on Home, Walk through on My Home, Send on Concierge.
5. **One serif line per screen.** Everything else is Instrument Sans.
6. **Nothing moves.** No animation, no blur, no translucency. Flat fills and 1px lines only.

## Review against the brief, and what changed

| First plan | Problem | Revised to |
|---|---|---|
| A header on Home with the IRIS logo and the resident's monogram | A header above the art is "too much stuff", and the brief says each screen opens with the plate | Cut. The IRIS mark sits inside the plate, in the sky |
| A matte in a lighter graphite with a hairline | Reads as a generic dark card, close to any dark app | A real ivory matte. It is the single bold element of the direction |
| An accent colour for live states | The direction rules out an acid accent, and a second hue would compete with the photographs | No accent. Live states are carried by position and weight |
| Entrance canopy as the Home plate | Busy at 329px wide, with small figures | Towers at dusk: calm sky, room for the mark. The canopy became the Invite guests thumbnail |
| The request ("Pendant light, dining") as a block on My Home | Pushed systems under the tab bar | Shown once, as the status line of Maintenance in Services |
| Meera's greeting as a chat bubble | The screen would have no display line, and bubbles on both sides add boxes | The greeting is the display line. Only Ananya's message has a container |
| Three-dot icon for More | Reads as an overflow menu | Three lines, same stroke as the other icons |

## Cut in the critique pass

- The address line under "Tower 1, Flat D". The resident knows where they live.
- Promise Ledger and Profile rows on Services. Four rows read at a glance, six did not.
- Chevrons on the Services rows. The thumbnail already says the row opens.
- The rule under the last row of every list, which doubled the tab bar's top line.
- The second clause of the Maintenance status, so it holds one line.
- Timestamps and delivery marks in the Concierge thread.
- "Residence Manager" in the Concierge header, which wrapped to two lines. It stays on Home.

## Contrast checks (WCAG 2.1)

| Pair | Ratio | Need |
|---|---|---|
| Ivory `#F0ECE5` on Wall `#18191B` | 14.94 | 4.5 |
| Mineral `#A3A6A4` on Wall | 7.16 | 4.5 |
| Ivory on Raised `#232527` | 13.06 | 4.5 |
| Mineral on Raised (composer placeholder) | 6.26 | 4.5 |
| Wall on Ivory (Approve, Walk through, Send) | 14.94 | 4.5 |
| Edge `#7A7E7F` on Wall (control outlines) | 4.29 | 3 |
| Edge on Raised (composer outline) | 3.75 | 3 |
| Resting tab icon, Mineral on Wall | 7.16 | 3 |
| Rule `#34373A` on Wall | 1.47 | none, decorative |

## Accessibility and performance notes

- Smallest text is 15px. The only smaller text is the 12px tab label, which is a navigation label under a 24px icon.
- Tap targets: buttons 54px, rows 68px or taller, tabs 52px, quick replies 44px, back 44px, send 48px, Walk through 46px.
- The active tab is marked three ways: ivory instead of grey, bold label, and a 2px bar on the tab bar's top edge.
- A 2px ivory focus ring is defined for keyboard use.
- No `backdrop-filter`, no blur, no gradients, no shadows, no animation. Images are static.
- For the mockup the plates point at the full-size brochure files. In the app each plate should ship at twice its display size (about 660px wide).
- The small figures in the lobby and entrance renders are part of the brochure artwork. The crops used avoid them where possible.
