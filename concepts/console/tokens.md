# Direction C: Console

The cabin of a good car at night. A few large keys, one number on each, and one brass control that means "this is the thing to press". Nothing on the screen is there to look nice.

Subject: a resident of IRIS by Raghava running her home from her phone. Audience: high-net-worth owners who will not read. Job of each screen: show the state, offer the one action.

## Palette

| Name   | Hex       | Role |
|--------|-----------|------|
| Night  | `#111821` | Base. The screen behind everything. |
| Panel  | `#1B2531` | Tiles, the pressed tab, Meera's messages. |
| Key    | `#2A394B` | Monograms and the resident's own messages. |
| White  | `#EEF1F4` | Primary text and icons. |
| Mist   | `#A9B4C1` | Labels and quiet states. |
| Brass  | `#C9A46A` | The one primary action on a screen, and the active tab. Nothing else. |

Structure, not palette: Outline `#6F7F93` (1.5px control borders) and Hairline `#2B3848` (1px tile edges and row dividers).

Status, always next to words and always with its own shape: Normal `#7CC49A` (round dot), Attention `#F0A04B` (diamond).

No gradients, no shadows, no blur, no transparency. Every surface is one opaque fill.

## Type

Two families, both from `../fonts/`.

**Bricolage Grotesque Bold** carries numbers and the one headline per screen. Tight tracking (-0.025em to -0.03em). One minor-third scale:

| Size / line | Use |
|-------------|-----|
| 44 / 44 | The value on a Home tile: `24°`, `Meera`, `1`, `2` |
| 36 / 38 | The live moment: "Rohan Mehta is at the gate" |
| 30 / 34 | Screen titles (Services, My home) and the 2×2 fact numbers |
| 24 / 28 | Meera's name in the chat header |
| 20 / 24 | Service tile names |

**Instrument Sans** carries everything you read rather than glance at:

| Size / line | Weight | Use |
|-------------|--------|-----|
| 17 / 24 | Regular | Messages, composer |
| 17 | Bold | Buttons, row titles, the address on Home |
| 16 | Regular, Bold on "Walk through" | System names, quick replies, the line under the headline |
| 15 / 20 | Regular | Labels and details (the floor for body text) |
| 13 / 16 | Regular, Bold when active | Tab labels only |

Sentence case throughout. No all-caps, no tracked eyebrows, no monospace.

## Layout

Everything is left aligned on a 16px gutter with 12px gaps. A tile is a rounded square: 24px radius, 1px hairline, flat fill. Controls inside tiles use a 16px radius. Hierarchy comes from size: the wider and taller the tile, the more it matters. Each tile does one job and the whole tile is the tap target. Every screen fits one 393 × 852 viewport without scrolling.

Home tile anatomy is always the same three lines: a quiet label, a big value, a status line.

```
HOME                              SERVICES
┌───────────────────────────┐     ┌───────────────────────────┐
│ IRIS  Tower 1, Flat D ›  AR│     │ Services                  │
│┌─────────────────────────┐│     │┌───────────┐┌───────────┐│
││ Rohan Mehta             ││     ││ (icon)    ││ (icon)    ││
││ is at the gate          ││     ││           ││           ││
││ Invited by you          ││     ││ Guests    ││ Amenities ││
││ [ Decline ] [ APPROVE ] ││     │└───────────┘└───────────┘│
│└─────────────────────────┘│     │┌───────────┐┌───────────┐│
│┌───────────┐┌───────────┐│     ││ (icon)    ││ (icon)    ││
││ Sky Island││ Residence ││     ││           ││           ││
││ 24°       ││ Meera     ││     ││ Housekeep.││ Maintenan.││
││ ● Open…   ││ ● On site ││     │└───────────┘└───────────┘│
│└───────────┘└───────────┘│     │┌─────────────────────────┐│
│┌───────────┐┌───────────┐│     ││ ▢ Promise Ledger      › ││
││ Requests  ││ Notices   ││     │└─────────────────────────┘│
││ 1         ││ 2         ││     │┌─────────────────────────┐│
││ ● Pendant…││ ◆ Water…  ││     ││ ○ Profile             › ││
│└───────────┘└───────────┘│     │└─────────────────────────┘│
│ Home Access Conc. Events More│   │ Home Access Conc. Events More│
└───────────────────────────┘     └───────────────────────────┘

MY HOME                           CONCIERGE (no tab bar)
┌───────────────────────────┐     ┌───────────────────────────┐
│ [‹] My home  Tower 1, Flat D│    │ [‹] [MI] Meera Iyer    [☎]│
│┌─────────────────────────┐│     │          On site, 8 to 10 │
││  (flat3d-poster)        ││     │                           │
││          [WALK THROUGH] ││     │                           │
│└─────────────────────────┘│     │ ╭──────────────────╮      │
│┌────────────┬────────────┐│     │ │ How can we assist…│     │
││ 6,605 sft  │ 4          ││     │ ╰──────────────────╯      │
││ Area       │ Bedrooms   ││     │      ╭──────────────────╮ │
│├────────────┼────────────┤│     │      │ Please arrange…  │ │
││ 4 + powder │ 5 + 2 sit… ││     │      ╰──────────────────╯ │
││ Bathrooms  │ Balconies  ││     │ ╭──────────────────╮      │
│└────────────┴────────────┘│     │ │ Done. Your car…   │     │
│┌─────────────────────────┐│     │ ╰──────────────────╯      │
││ ● Power          Normal ││     │ [Any updates…][What's new]│
││ ◆ Water   Planned pause ││     │ [ Message Meera     ] [↑] │
││ ● Air conditioning  …   ││     └───────────────────────────┘
││ ◆ Lifts   Lift 3 …      ││
││ ● Security  Gate 2 …    ││
│└─────────────────────────┘│
│┌─────────────────────────┐│
││ Pendant light, dining › ││
│└─────────────────────────┘│
│ Home Access Conc. Events More│
└───────────────────────────┘
```

Brass per screen: Approve on Home, Walk through on My Home, Send in Concierge, none on Services. Plus the active tab.

## Icons

One hand-drawn set on a 24-unit grid: 2px stroke at every size (the stroke does not scale with the icon), round caps and joins, no fills. Home is a house, Access is two people, Concierge is a chat bubble, Events is a calendar, More is three dots. Services: a person with a plus, a pool ladder over water, a broom, a spanner. The active tab is said three ways: brass colour, bold label, and a raised key behind it.

## Principles

1. One job per tile, one number or word per job.
2. Brass is spent once per screen. If two things want it, one of them is not the primary action.
3. Size is the only hierarchy. No tile is decorated to look more important.
4. Status is a shape and a colour beside plain words. Never a badge, never a count in a bubble.
5. Flat and still. Every surface is an opaque fill, so the Adreno 610 paints each screen once.

## What I revised after reviewing the plan against the brief

- **Brass on the big numbers.** The first plan set `24°` in brass. That is the stock "dark screen, one glowing accent number" look, and it would have left Approve competing with a thermometer. Numbers are white; brass is only the primary action and the active tab.
- **Amber against brass.** The two were near-identical at a glance. Amber moved toward orange (`#F0A04B`), is never used as a fill for a control, and has its own shape (a diamond), so it also survives colour blindness and a washed-out LCD.
- **Corner icons and monograms on every Home tile.** Planned as affordances, they were decoration: the whole tile is the control. Cut. Home tiles are label, value, status and nothing else.
- **Caps eyebrows and dotted meta strings.** The plan had "LIVE" over the gate tile and "Tower 1 · Flat D". The headline already says he is at the gate now, so the eyebrow went; the address is written "Tower 1, Flat D".
- **One value size.** Numbers were 56px and the word "Meera" 40px. Two sizes for the same role read as a mistake, so every Home value is 44px.
- **Identical cards.** A grid of same-size cards is the kit look. Tiles keep one radius (the direction asks for it) but not one size: the gate tile is the widest and carries the largest type and the only brass on Home; the fact grid and status list on My Home are dense read-outs, not tiles of the same weight.
- **Glass and depth.** No shadow, blur or translucent bar anywhere, both for the phone and because it is the look the client rejected.

## What I cut after looking at the screenshots

- The cube icon inside "Walk through". The words are the control; without the icon the button also stops covering a corner of the flat.
- A screen title inside the 3D tile, a separate "Systems" label over the status list and a "Facts" label over the numbers. Each list names itself.
- Qualifier text under the fact numbers ("bathrooms, plus powder" wrapped to two lines). It moved inline beside the number: `4 + powder`, `5 + 2 sit-outs`.
- Three widowed "PM"s on Home tiles, fixed by shorter copy and non-breaking times.
- An 18px button size and a 28px and 34px display size, so the display scale is five steps and the text scale is four.
- Fixed while there: the right-hand column of Services overflowed the gutter (grid columns now `minmax(0, 1fr)`), and the first broom icon read as a shovel and was redrawn.

## Contrast checks (WCAG 2.x relative luminance)

| Pair | Ratio | Needs |
|------|-------|-------|
| White on Night | 15.75 | 4.5 |
| White on Panel | 13.66 | 4.5 |
| White on Key (monograms, own messages) | 10.38 | 4.5 |
| Mist on Night (tab labels) | 8.49 | 4.5 |
| Mist on Panel (labels, quiet states, placeholder) | 7.37 | 4.5 |
| Night on Brass (Approve, Walk through, Send) | 7.65 | 4.5 |
| Brass on Panel (active tab icon and label) | 6.64 | 4.5 |
| Outline on Panel (Decline, quick replies, composer) | 3.79 | 3 |
| Outline on Night (back and call keys) | 4.36 | 3 |
| Normal green on Panel | 7.54 | 3 |
| Attention amber on Panel | 7.26 | 3 |

Tile edges (Panel on Night 1.15, Hairline on Night 1.50) are grouping only. No control is identified by them: every control has a label or icon at 4.5:1 or better, and every bordered control uses the Outline colour.

## Accessibility and performance

- Smallest body text is 15px. The only smaller text is the 13px tab label, which sits under a 26px icon.
- Smallest tap target is 48 × 48 (back, call, monograms). Buttons are 48 to 60 tall, tabs 75 × 54, and every tile is a single target.
- Status never depends on colour: dot or diamond, plus the state in words.
- Visible focus ring on every link, button and field. Semantic markup: one `h1` per screen, `nav`, `dl` for facts, `ul` for systems, real `button` and `input` elements.
- No `backdrop-filter`, no `filter`, no shadows, no gradients, no animation. The only motion is a 2% press-in on keys while they are held, off under reduced motion.
- Two static images in the whole direction: the IRIS logo on Home and `flat3d-poster.png` on My Home. Three font files, all local.

## Open points

- Services sits under the More tab in the current app, so More is the active tab on that screen.
- My Home is reached from the address on Home, so Home stays active there and a back key is shown.
- The Home notice line is shortened to "Water pauses Thursday at 2 PM"; the full "2 to 3 PM" belongs on the notice itself.
