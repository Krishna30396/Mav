# Raghava IRIS and Wave: official floor plans (transcription)

Collected 2026-11-30 from the official project sites. Every dimension below is transcribed exactly as printed. Where a digit could not be read with confidence it is marked `[?]`. Nothing has been inferred or invented.

## Sources and files

| File | Source URL | Px | Notes |
|---|---|---|---|
| iris/iris-tower1-floor-plan.png | https://irisbyraghava.world/_next/static/media/Tower1FloorPlan.ab373003.png | 2000x1455 | Original static file (the site's `?imwidth=2048` link points to the same asset). Typical floor, 4 flats (A-D) |
| iris/iris-tower2-floor-plan.png | .../Tower2FloorPlan.6ff8a272.png | 2000x1455 | Typical floor, 4 flats (A-D) |
| iris/iris-tower3-floor-plan.png | .../Tower3FloorPlan.69b10979.png | 2000x1455 | Typical floor, 4 flats (A-D) |
| iris/iris-tower1-unitD-6605sft-CROP-rotated-part1/2.png | derived (my crop) | 1175x875 each | Tower 1 flat D, cropped, rotated 90 deg clockwise, 2.5x upscaled so the labels read upright. Not an official file |
| wave/wave-master-plan.jpg | https://wavebyraghava.world/wp-content/uploads/2023/11/MicrosoftTeams-image-35.jpg | 1920x1514 | Lightbox title "MASTER PLAN" |
| wave/wave-tower1-3bhk-typical-floor-plan.jpg | .../MicrosoftTeams-image-34.jpg | 1920x1514 | "Tower 1 / 3 BHK, 1680 / 1880 / 1915 / 1930" |
| wave/wave-tower2-3-4-3bhk-typical-floor-plan.jpg | .../MicrosoftTeams-image-36.jpg | 1920x1514 | "Tower 2, 3 & 4 / 3 BHK, 1660 / 1680 / 1740 / 1760 / 1880 / 1915 / 1930" |

All of these are the largest files available. The Wave Jetpack `fit=1920,1514` matches the original upload. The IRIS Next.js static media file is the original asset.

### What could not be obtained
- **IRIS brochure:** "DOWNLOAD BROCHURE" links to /contact, which is a lead form. Skipped.
- **Wave brochure:** /brochure/ is a name + phone lead form. Skipped.
- **IRIS Digital Tour (raghava-iris.clove.build):** an Angular app with floor-plans, floor and flat views, loaded from showcase-api.clove.build. The Chrome extension was not connected, so the tour could not be opened in a browser. A direct read call to the tour's API was blocked by the permission policy. Per-flat plans from the tour were **not** collected.
- **No separate per-unit (single-flat) plan images** exist on either site. Only typical-floor plans showing all flats on a floor.
- **No carpet or RERA areas** are printed. Only the "Sft"/"SQFT" figure, which is presumably saleable (super built-up). The plans do not say which.
- **raghava.world/projects** only has marketing render tiles (iris_1000x7000_0N.webp, wave_1000x7000_0N.webp). No plans.
- **Wall thickness, door widths, window widths and ceiling height are not printed** on any plan.
- **Scale bar:** none on any IRIS or Wave plan. Scale has to come from the printed room dimensions.

---

## IRIS by Raghava (Raidurgam / Gachibowli, Hyderabad)

### Unit types found
| Tower | Flat | Printed area | Notes |
|---|---|---|---|
| Tower 1 | A, B, C, D | 6605 Sft. each | A and D share one layout family (mirrored about the corridor). B and C share a second layout family. All are 4 bedrooms + drawing + TV lounge + maid room = "4 BHK" class |
| Tower 2 | A, B, C, D | 6605 Sft. each | Flats look the same as Tower 1. Only the central core differs (lobby 12'0" X 14'6", goods lift 10'0" X 7'6", maid rooms 13'0" X 8'4"). **I did not check the Tower 2 flat dimensions label by label** |
| Tower 3 | A, B | 5430 Sft. each | Smaller 4-bedroom layout |
| Tower 3 | C, D | 5425 Sft. each | Variant of the 5430 layout |

Common to all IRIS plans:
- 8'0" wide common corridor.
- Each flat has a private lift lobby (13'11" X 10'7") with 2 lifts (7'2" X 6'10") and a small "ROOM" (no dimension printed). The flat's main door opens from this lobby.
- A north arrow (compass rose) is present. On the full image, "N" points to the **lower-left**, about 24 deg below the leftward horizontal. So the left facade of flats A and D faces roughly north to north-west. In my rotated crops, north is roughly **up**, tilted about 24 deg to the left.
- Labels are printed rotated 90 deg (they read bottom-to-top) and are small, about 6-7 px cap height. They are legible at 2.5-4x zoom. Most values read cleanly. A few are blurred by furniture overlays.
- Within one layout family, mirrored flats sometimes carry slightly different numbers (for example A: M.BEDROOM-1 13'11" X 20'1", D: 14'0" X 20'2"). Use the values for the single flat you model.

### IRIS Tower 1, Flat D, 6605 Sft. (RECOMMENDED for the 3D model)
Orientation used below: my rotated crop (part1 = drawing/living half, part2 = dining/kitchen/master half). "Top" in the crop is the outer facade, roughly north.

| Room (as printed) | Dimensions (as printed) |
|---|---|
| DRAWING | 15'11" X 18'0" (the overview label reads 18'10" or 18'0"; the zoomed crop reads **18'0"** [?]) |
| T.V LOUNGE | 15'11" X 15'0" |
| LIVING | 17'11" X 34'1" |
| DINING | 26'0" X 16'0" |
| SITOUT (off living, outer facade) | 17'3" X 12'11" |
| SITOUT (off dining) | 13'5" X 14'8" |
| BED ROOM-3 | 15'11" X 13'0" |
| CLOSET (Bed 3) | 7'7" X 7'0" |
| TOILET (Bed 3) | 8'0" X 7'0" |
| BEDROOM-2 | 15'3" X 13'1" |
| CLOSET (Bed 2) | 6'11" X 7'0" |
| TOILET (Bed 2) | 8'0" X 7'0" |
| BEDROOM-4 | 16'1" X 16'0" |
| TOILET (near Bed 4 / powder area) | 10'0" X 6'8" |
| P.ROOM (powder) | 5'7" X 6'8" |
| M.BEDROOM-1 | 14'0" X 20'2" |
| CLOSET (master) | 8'11" X 10'0" |
| TOILET (master) | 8'11" X 8'11" |
| KITCHEN | 13'8" X 13'0" |
| WET KITCHEN | 7'5" X 13'1" |
| POOJA | 4'11" X 5'9" [?] (the last digit is partly hidden) |
| STORE | 4'11" X 7'2" |
| MAID ROOM | 8'11" X 6'6" |
| MAID TOI(LET) | 4'0" X 6'6" |
| UTILITY | 13'3" X 6'6" |
| Balconies | "4'10" WIDE BALCONY" wraps the outer facade (beside Bed 3 and along the master bedroom). "4'10" WIDE UTILITY" is beyond the kitchen/utility. There is a planter strip ("4'10" wide balcony" with greenery) beside Bedroom-2 |
| Entry lobby (private) | LOBBY 13'11" X 10'7", LIFT-01 7'2" X 6'10" (x2), plus a "ROOM" with no dimension |

Adjacency and layout (from the drawing):
- **Entry:** the main door from the private lift lobby opens into an unlabelled foyer strip between DRAWING (to the facade side) and T.V LOUNGE. In Tower 1 A/D no room is printed as "FOYER". The B/C and Tower 3 plans do print one.
- **Public spine:** DRAWING and T.V LOUNGE sit side by side at the entry end. LIVING (17'11" X 34'1") is a long hall running from the entry zone to the DINING. Its long side is open to the DRAWING/T.V LOUNGE. The SITOUT 17'3" X 12'11" is on the facade end of the LIVING, behind sliding glazing. DINING (26'0" X 16'0") continues on axis. Its side opens to SITOUT 13'5" X 14'8" through full-height glazing.
- **Bedroom wing (facade side, part1 left):** BED ROOM-3 is at the corner with 4'10" balconies on two sides. Below it, two closet + toilet pairs (Bed 3, then Bed 2) are stacked back to back. Then comes BEDROOM-2. All three open off the LIVING side.
- **Part2:** BEDROOM-4 sits next to DINING, with the TOILET 10'0" X 6'8" and P.ROOM 5'7" X 6'8" between it and the TV lounge zone. The M.BEDROOM-1 is in the corner, with its CLOSET then TOILET in a row toward the kitchen side. A 4'10" balcony runs along its outer wall. The door is from the dining.
- **Service block:** POOJA and STORE (stacked) sit between the master closet and the KITCHEN. The KITCHEN has an island, a hob on the wet-kitchen side and a sink on the outer wall. It opens to the dining via a breakfast counter (2 bar stools drawn). The WET KITCHEN is beside the KITCHEN, then the UTILITY (13'3" X 6'6") along the outer wall. The MAID ROOM and MAID TOILET are next to the utility. A separate service door to the utility side is drawn.
- **Doors** are drawn as single-leaf swing arcs on every bedroom, toilet, pooja, store and maid door. Sliding/glazed panels are drawn as thin double lines between living/dining and the sitouts, and on bedroom balcony walls.
- **Windows:** light-blue/grey wall-break lines on the outer facade walls, in every bedroom, both toilets on the outer wall, the drawing room and the kitchen. Exact widths are not printed.

### IRIS Tower 1, Flat A, 6605 Sft. (same family as D, its numbers)
DRAWING 15'11" X 18'10"; T.V LOUNGE 15'11" X 15'0"; LIVING 17'11" X 34'1" (the overview also suggests 33'1" [?]); DINING 26'1" X 16'0"; SITOUT 17'3" X 12'11"; SITOUT 13'5" X 14'8"; BEDROOM-3 16'11" X 13'0"; CLOSET 7'7" X 7'0"; TOILET 8' X 7'0"; CLOSET 6'11" X 7'0"; TOILET 8'0" X 7'0"; BEDROOM-2 15'11" X 13'1"; BEDROOM-4 16'1" X 16'0"; TOILET 10'0" X 6'8"; P.ROOM 4'11" X 6'8"; M.BEDROOM-1 13'11" X 20'1"; CLOSET 8'11" X 6'11"; TOILET 8'11" X 8'0"; POOJA 4'11" X 5'9" [?]; STORE 4'11" X 7'2"; KITCHEN 13'8" X 13'0"; WET KITCHEN 7'5" X 13'0"; MAID TOI 4'0" X 6'6"; MAID ROOM 8'11" X 6'6"; UTILITY 13'3" X 6'6"; 4'10" WIDE UTILITY; 4'10" WIDE BALCONY.

### IRIS Tower 1, Flat B, 6605 Sft. (second layout family; C is its mirror)
FOYER (labelled, no dimension printed); DRAWING 14' X 22'8"; T.V LOUNGE 14'9" X 16'0"; LIVING 28'0" X 15'1"; DINING 15'11" X 38'8"; SITOUT 13' 5" X 14'3"; SITOUT "4450 X 3920" (printed in mm); BEDROOM-3 13' X 16'0"; TOILET 7'6" X 8'0"; CLOSET 7' 6" X 7'8"; BEDROOM-4 14' X 16'0"; TOILET 7'6" X 6'11"; CLOSET 5'5" X 6'11" [?]; P.ROOM 5' X 6'11"; CLOSET 6' 4" X 6'11"; TOILET 8' X 6'11"; M BEDROOM-1 14'0" X 20'0"; CLOSET 6'0" X 11'0"; TOILET 6'11" X 11'0"; BEDROOM-2 20' X 13'; POOJA 8'1" X 4'11"; STORE ROOM 7'9" X 4'10"; MAID ROOM 7'6" X 9'6"; KITCHEN 12'0" X 14'0"; WET KITCHEN 7'8" X 14'0"; 4'10" WIDE UTILITY (x2); 4'10" WIDE BALCONY (x2).
Adjacency: the entry FOYER sits between DRAWING and BEDROOM-4. LIVING is central, with T.V LOUNGE and BEDROOM-3 on one side and the SITOUT 13'5" X 14'3" at the end. DINING is a long hall to the master bedroom side. Kitchen, wet kitchen and utility are at the far corner.

### IRIS Tower 3, Flat A, 5430 Sft. (B is its mirror)
FOYER (no dimension); DRAWING 13'0" X 16'8"; LIVING 16'4" X 26'7"; T.V LOUNGE 13'9" X 17'2"; DINING 25'11" X 14'4"; SITOUT 9'10" X 14'4"; BEDROOM-2 13'0" X 15'4"; BEDROOM-3 12'0" X 15'4"; TOILET 5'0" X 10'0" [?] (between drawing and Bed 3); P.ROOM 5'0" X 5'0" [?]; TOILET 8'0" X 7'0" (Bed 2); BEDROOM-4 14'0" X 17'11"; TOILET 6'0" X 10'0"; CLOSET 7'8" X 10'0"; M.BED ROOM-1 14'0" X 24'0"; CLOSET 10'0" X 10'10"; TOILET 10'0" X 8'0"; POOJA 6'2" X 5'9"; STORE 6'2" X 6'8"; KITCHEN 12'10" X 12'6"; MAID TOL 4'0" X 6'8" [?]; MAID ROOM 8'11" X 6'0"; UTILITY 5'9" X 6'0" (with WM and DW drawn); 4'10" WIDE UTILITY; 4'10" WIDE BALCONY; 4'10" WIDE LANDSCAPE.

### IRIS Tower 3, Flat D, 5425 Sft. (C is its mirror)
FOYER (no dimension); DRAWING 13'0" X 16'8"; LIVING 17'5" X 26'9"; T.V LOUNGE 13'7" X 17'5"; DINING 26'1" X 15'4"; SITOUT 9'10" X 15'4"; BEDROOM-2 13'0" X 15'4"; TOILET 8'0" X 6'11"; BEDROOM-3 12'1" X 15'4"; TOILET 5'0" X 10'0"; P.ROOM 5'0" X 5'8"; BEDROOM-4 13'0" X 17'9"; DRESS 5'8" X 5'0"; TOILET 6'11" X 10'0"; STORE 5'8" X 4'8"; M.BED ROOM-1 15'0" X 18'0"; CLOSET 9'4" X 9'8"; TOILET 10'0" X 8'0"; POOJA 4'9" X 6'8"; KITCHEN 13'0" X 12'6"; MAID ROOM 8'0" X 6'8"; MAID TOIL 8'0" X 4'0"; UTILITY 10'1" X 11'0" (DW, WM drawn); 4'10" WIDE BALCONY (x2); 4'10" WIDE LANDSCAPE.

### Recommendation (IRIS)
**Tower 1, Flat D (6605 Sft.).** It is the most typical layout (the same family repeats in T1-A, T2-A and T2-D, so 4 of 12 typical-floor flats). It has the cleanest labels of any flat checked, and every room has a printed dimension. The legible crops are saved next to the plan. If a smaller, simpler model is preferred, Tower 3 Flat D (5425 Sft.) is a good alternative with equally clear labels.

---

## Wave by Raghava (Kollur / Tellapur, Hyderabad)

All flats are 3 BHK. "EF"/"WF" = East-facing / West-facing (as printed, for example "3 BHK-EF"). A north arrow is present (N up). There is no scale bar.

### Unit types found
**Tower 1** (wave-tower1-3bhk-typical-floor-plan.jpg): UNIT-01 3BHK-EF 1930 SQFT; UNIT-02 3BHK-EF 1680 SQFT; UNIT-03 3BHK-EF 1930 SQFT; UNIT-04 3BHK-WF 1915 SQFT; UNIT-05 3BHK-WF 1880 SQFT; UNIT-06 3BHK-EF 1880 SQFT (TYPE-02); UNIT-07 3BHK-EF 1880 SQFT (TYPE-01); UNIT-08 3BHK-WF 1915 SQFT; UNIT-09 3BHK-WF 1915 SQFT.

**Towers 2, 3 & 4** (wave-tower2-3-4-3bhk-typical-floor-plan.jpg): UNIT-01 EF 1930; UNIT-02 EF 1680; UNIT-03 EF 1930; UNIT-04 WF 1740.00; UNIT-05 WF 1880; UNIT-06 EF 1760; UNIT-07 EF 1880 (TYPE-01); UNIT-08 WF 1915; UNIT-09 WF 1660; UNIT-10 WF 1915.

Common: 7 FT WIDE CORRIDOR, AC LEDGEs, CUT-OUTs, lift lobby (Tower 1: "2.40 M WIDE LIFT LOBBY").

### Legibility warning
At 1920 px for a 9-10 flat floor, each flat is only about 330 px across. The room **names** are readable. The **dimension text is about 3-4 px tall and blurred**, and most digits cannot be read with certainty. No higher-resolution file is public (the brochure is gated).

### Wave Tower 1, UNIT-03, 3 BHK-EF, 1930 SQFT (best-effort reading, LOW CONFIDENCE, do not model from these)
CH.BEDROOM 12'1" x 11'10" [?]; G.BEDROOM 11'4" x 11'10" [?]; TOILET 4'11" x 7'7" [?] (x2, back to back between the two bedrooms); LIVING/DINING 22'7" x 11'10" [?]; DRAWING 10'11" x 11'10" [?]; BALCONY 5'11" x 11'10" [?]; M. BEDROOM 14'1" x 11'10" [?]; TOILET 5'11" x 8'4" [?]; UTILITY 5'11" x 8'4" [?]; KITCHEN 9'6" x 11'10" [?]; PUJA (no dimension).
Layout: the entry is from the corridor on the drawing side. CH.BEDROOM and G.BEDROOM sit across the top with two toilets between them. LIVING/DINING is the central band, with the balcony off the living. M.BEDROOM is bottom-left with its toilet. Utility and kitchen are bottom-right, with PUJA between living and toilet.

---

## Overall recommendation for the 3D model
1. **IRIS Tower 1 Flat D (6605 Sft.)**: complete printed dimensions, good legibility, most-repeated layout.
2. IRIS Tower 3 Flat D (5425 Sft.): smaller alternative, also fully dimensioned.
3. Wave: not recommended unless a sharper source (the brochure PDF via the lead form, or a site visit) is obtained.

Caveats for modelling: room dimensions are clear internal sizes. Wall thickness, door and window widths and ceiling heights are **not** given, so these will need assumptions, and any assumption should be labelled as such in the model.
