# Direction A — Porcelain

Light, typographic, quiet precision. The reference is a private bank's statement page: plain words flush left, the one figure that matters flush right, a hairline between entries, and a single coloured mark where the resident must act.

Subject: a residence app for the owners at IRIS by Raghava. Audience: high-net-worth residents who want the answer, not the interface. Job of every screen: say what matters now in one bold line, then get out of the way.

## Palette (6)

| Name | Hex | Used for |
|---|---|---|
| Porcelain | `#F4F4F1` | The canvas. Cool near-white, not cream. |
| Ink | `#17181A` | Text, the Decline outline, monogram rings, the active tab. |
| Slate | `#5C5E62` | Secondary text, inactive tabs, outlines of quiet controls. |
| Hairline | `#D9D9D4` | Row rules only. Never the only mark of a control. |
| Copper | `#9E5B2D` | The one primary action and the one live dot per screen. |
| Night | `#0F1910` | The frame behind the 3D render (the render's own background colour). |

Copper is sampled from `iris-logo-copper.png` (`#B76F3B`) and deepened in the same hue until white text on it passes 4.5:1. The logo itself keeps its original copper.

## Type

One family: **Instrument Sans**, Regular (400) and Bold (700), bundled from `../fonts/`. No italics, no all caps, no letterspaced labels.

| Role | Size / line | Weight | Tracking | Where |
|---|---|---|---|---|
| Statement | 32 / 1.1 (30 beside the back control) | Bold | −0.022em | One per screen |
| Menu | 24 / 1.15 | Bold | −0.015em | The four services |
| Fact figure | 26 / 1.1 | Bold, tabular | −0.015em | 6,605 · 4 · 4 · 5 |
| Row figure | 22 | Bold, tabular | −0.01em | 7:20 PM, 24°, 2–3 PM |
| Row title | 17 / 1.3 | Bold | 0 | Rows, buttons, chat header name |
| Body | 17 / 1.3 | Regular | 0 | Messages, system names, composer |
| Secondary | 15 | Regular, slate | 0 | Second lines, quick replies, system states |
| Caption | 14 | Regular, slate | 0 | Fact units, chat header role (two places only) |
| Tab label | 12 | Regular, bold when active | 0 | Tab bar |

## Layout concept

One 24px gutter, everything flush left. Each screen is a statement followed by a ledger: text on the left edge, the figure (a time, a temperature, a person) on the right edge, hairlines between.

Shape rule: **round means touchable or a person; straight means information.** Buttons, the composer, quick replies and the 3D frame have a 10px radius; monograms are circles; rows, facts and messages have no boxes at all.

```
HOME                      SERVICES                  MY HOME                   CONCIERGE
┌───────────────────┐     ┌───────────────────┐     ┌───────────────────┐     ┌───────────────────┐
│ 9:41          ▂▄█ │     │ 9:41          ▂▄█ │     │ 9:41          ▂▄█ │     │ 9:41          ▂▄█ │
│ IRIS         (AR) │     │                   │     │ ‹ Tower 1, Flat D │     │ ‹ Meera Iyer (MI) │
│                   │     │ Services          │     │ ┌───────────────┐ │     │───────────────────│
│ ● Gate 2, now     │     │───────────────────│     │ │   3D render   │ │     │ How can we assist │
│ Rohan Mehta       │     │ Invite guests   › │     │ │[Walk through] │ │     │       Please      │
│ is at the gate    │     │ ● Rohan is at…    │     │ └───────────────┘ │     │      arrange a car│
│ Invited by you    │     │───────────────────│     │ 6,605  4   4   5  │     │                   │
│ [Decline][Approve]│     │ Book amenities  › │     │ sft   bed bath bal│     │ Done. Your car    │
│───────────────────│     │───────────────────│     │───────────────────│     │ will be at the    │
│ Meera Iyer   (MI) │     │ Housekeeping    › │     │ Pendant…  7:20 PM │     │ porch at 2:30 PM. │
│───────────────────│     │───────────────────│     │───────────────────│     │                   │
│ Your home 7:20 PM │     │ Maintenance     › │     │ Power      Normal │     │                   │
│───────────────────│     │ Arjun is with you…│     │ Water   Pauses Thu│     │                   │
│ Sky Island    24° │     │───────────────────│     │ Air con    Normal │     │ [Any updates][What│
│───────────────────│     │ Promise Ledger  › │     │ Lifts  Lift 3 Sat │     │ [Message Meera][↑]│
│ Water…     2–3 PM │     │ Profile         › │     │ Security ● guest  │     │       ▬▬▬▬        │
│───────────────────│     │───────────────────│     │───────────────────│     └───────────────────┘
│ ⌂  ⚇  ▢  ▦  ···   │     │ ⌂  ⚇  ▢  ▦  ···   │     │ ⌂  ⚇  ▢  ▦  ···   │
└───────────────────┘     └───────────────────┘     └───────────────────┘
```

Alignment: left throughout. The only right-aligned text is the figure column and the resident's own chat messages. Nothing is centred except button labels and tab items.

## Principles

1. **One statement per screen.** The largest type on each screen is the thing the resident needs: who is at the gate, which home, what Meera arranged.
2. **The figure column.** A row ends in the single fact worth reading at a glance, set bold: 7:20 PM, 24°, 2–3 PM, or the person (MI).
3. **Copper means now.** One copper action or one copper dot per screen, nothing else. Home: Approve. Services and My Home: the guest at the gate. Concierge: Send.
4. **A second line only when something is happening.** Housekeeping and Book amenities have no subtitle because nothing is in progress. Maintenance has one because Arjun is on the way.
5. **Weight carries status, not colour.** Systems that are normal read in slate; systems with something planned read in bold ink. No green, amber or red, no badges.
6. **One image at most.** Only My Home has one, the flat itself, on its own dark ground.
7. **Icons only where there is no room for a word.** Tab bar, back, send, the chevron, the 3D cube. All drawn on a 24px grid at 1.75 stroke with round caps.

## Review against the brief: what changed and why

- **Canvas and accent.** The first instinct, warm off-white with a terracotta accent, is the commonest generated look. The canvas is held cool (`#F4F4F1`, green-grey not yellow) and the accent is the client's own logo copper, deepened for contrast, so it reads as IRIS rather than as a template.
- **No serif.** A light serif display is what the client rejected. The whole direction is one sans in two weights.
- **Rows instead of cards.** The plan began with bordered tiles for services. A 2×2 tile grid is the default for this kind of screen, so Services became a typographic menu: four names at 24px bold.
- **Service icons removed.** At 24px bold the names are faster to read than any pictogram, and "Book amenities" has no icon that reads at once. Icons stay only where the brief demands them (tabs) or where a word will not fit.
- **Middle-dot strings removed.** "Sky Island 24° · open until 11 PM" became a title, a second line and a figure. The layout does the separating.
- **No section labels.** "Systems", "Requests" and "Notices" headings were cut; the row content names itself.
- **Chat without bubbles.** Bubbles are the card kit again. Meera speaks in ink from the left, the resident's words sit right in slate, and Meera's latest reply is the screen's statement. The thread is anchored to the top, as a short conversation is on iOS.
- **Active tab is ink, not copper.** Copper on the tab bar would put the accent on every screen permanently and dull its meaning.
- **Uppercase and tracking.** None anywhere, including tab labels.

## Contrast checks (WCAG 2.x relative luminance)

| Pair | Ratio | Needs | Result |
|---|---|---|---|
| Ink on Porcelain (text, icons, outlines) | 16.12:1 | 4.5 | Pass |
| Slate on Porcelain (secondary text, inactive tabs, control outlines) | 5.90:1 | 4.5 | Pass |
| White on Copper (Approve label, Send arrow) | 5.27:1 | 4.5 | Pass |
| Copper on Porcelain (live dot, button edge) | 4.78:1 | 3.0 | Pass |
| Ink on Porcelain chip over Night (Walk through) | 16.12:1 | 4.5 | Pass |
| Porcelain chip against Night frame | 16.33:1 | 3.0 | Pass |
| Hairline on Porcelain | 1.29:1 | none | Decorative: separates rows, never marks a control on its own |
| Logo copper `#B76F3B` on Porcelain | 3.56:1 | 3.0 (graphic) | Pass, used for the logo only |

## Accessibility and performance notes

- Tap targets: Decline and Approve 56px; composer and Send 52px; quick replies 46px; back, monograms, Walk through and system rows 44px; list rows 58–92px; tabs about 76 × 52px.
- Text: nothing the resident reads as content is below 15px. The two 14px captions are fact units and the chat header role; tab labels are 12px.
- Visible keyboard focus (2px ink outline). The thread carries screen-reader speaker names.
- No `backdrop-filter`, no blur, no shadows, no gradients, no animation or transition of any kind. One PNG on My Home, one small logo on Home; everything else is text, 1px rules and inline SVG.
- Nothing loads from the network: two local font files, two local images.

## Critique pass: what came off after looking at the shots

- "wind 9 km/h" from the Sky Island row on Home. The temperature already says whether to go up.
- The outlined box around the resident's chat message. It looked like a third quick reply.
- The last hairline under the systems list on My Home, which crowded the tab bar.
- Fixed while there: the Walk through control was clipping the corner of the render, so the render sits right in its frame; the short chat thread moved from the bottom of the screen to the top.
