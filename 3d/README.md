# IRIS Tower 1 · Flat D: 3D home

A real-time HD model of one IRIS home type (SOW §3.4 and §4), built from the developer's published floor plan, plus path-traced stills.

## Open it

| Where | URL |
|---|---|
| This laptop | http://localhost:5620/web/index.html (launch config `mav-3d`) |
| Phone on the same Wi-Fi | http://<laptop-ip>:5700/3d/web/index.html (served by the console, `mav-console`) |

The controls are:
- **As handed over / Furnished**
- **Contemporary / Warm walnut**
- **Cut walls**: a 1.25 m section view
- **Rooms**: labels with each room's measured size
- **Plan view**: north-up
- **Tapping a light fitting** opens a *Report a problem* card. It posts `{type: "report", fixture}` to the MAV app when the page is embedded.

## Source and accuracy

- **Source:** the IRIS Tower 1 typical floor plan, `research/plans/iris/iris-tower1-floor-plan.png`, flat D, 6,605 sq ft. It is the most repeated layout (T1-A/D and T2-A/D).
- **Scale:** the image is to scale. A least-squares fit over 25 printed room dimensions gives **26.3 px/m on both axes** (x 26.32, y 26.23).
- **Room rectangles:** read from the image at 3× zoom, ±1 px ≈ ±4 cm.
- **Fit against printed sizes:** `scripts/make_iris_plan.py` prints the check. The **median error is 8 cm**. Most rooms are within 10 cm and the largest gap is 27 cm (Bedroom 2), where the printed label and the drawing disagree.
- **Walls:** generated from the gaps between rooms, not drawn by hand. Doors, windows and sliders are cut where the plan shows door arcs and window breaks.
- **Furniture:** placed where the brochure plan draws it.
- **Assumptions** (not printed on the plan; confirm with Raghava):
  - floor-to-ceiling height of 3.0 m
  - walls of 230 mm (exterior) and 115 mm (interior)
  - door heads of 2.1 m (2.4 m for the main door)
  - sill heights
  - a 1.1 m glass balustrade
  - finishes: marble in the living areas, engineered oak in the bedrooms, tile in the wet areas
- **Not attempted:** Wave. Its published plans are too low resolution to read the dimensions. Wave stays on the floor-plan view, which matches its Premium tier in the DPR.

## What's in it

- **Shell:** walls, floors per room, skirting, door leaves and frames, aluminium windows and sliders, and balcony glass with handrails.
- **Fitted (handover) items, in every variant:**
  - a kitchen with island, hob wall, sink run and tall unit
  - a wet kitchen
  - five bathrooms with wall-hung WC, vanity, mirror and glass shower
  - closet wardrobes
  - utility
- **Furnished items, in two styles:** sofas and a sectional, beds with bedding, bedside tables, wardrobes, an 8-seat dining table, rugs, curtains, a TV wall, a study desk, sitout dining, lounge chairs, plants, a brass diya and vases.
- **Assets:**
  - Photo-scanned CC0 models and 2k PBR textures from Poly Haven (`assets/ASSETS.md`), with 1k copies for phones (`assets/textures_1k`, `assets/models_1k`).
  - Beds, sofas, kitchen and bathroom pieces are parametric models (`scripts/furniture_lib.py`, 21 kinds, each under 25k triangles), exported to `build/kinds/*.glb` with role-named materials so the style toggle is instant.
- **Rendering:** AgX tone mapping, HDRI image-based lighting, a 4k soft-shadow sun (2k on phones), ground-truth ambient occlusion (GTAO) and SMAA.

## Rebuild

```powershell
python mav-ios/3d/scripts/make_iris_plan.py
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup --python mav-ios/3d/scripts/export_kinds.py -- mav-ios/3d/plans/iris_t1_flatD_furnish.json
```

- `make_iris_plan.py` regenerates the shell, walls and openings from the plan measurements.
- `export_kinds.py` re-exports the parametric furniture.

For the HD stills, run `mav-ios/3d/scripts/render_hd.ps1` (Blender Cycles; output in `build/renders/`).

## Files

- `plans/iris_t1_flatD_shell.json`: generated walls, openings, rooms and dimension check
- `plans/iris_t1_flatD_furnish.json`: furniture placements, styles (role → material) and tappable fixtures
- `plans/materials.json`: the material library
- `web/`: the viewer (`index.html`, `viewer.js`, `viewer.css`; three.js r187 is vendored in `node_modules`)
- `scripts/build_flat.py`: Blender builder, used for the stills and USDZ export

## Walk-through mode

- **Starting a walk:** press **Walk in** and pick a room, or tap a room in **Plan view**. You can also open a walk directly with `?walk=<room id>`, e.g. `?walk=mbed`.
- **The walk:** it starts at the main door in the lift lobby. It follows the shortest route through real doorways at 1.6 m eye height and about 1 m/s, with a slight head movement. It stops just inside the target room, looking across it.
- **Routing:** `web/walk.js` builds a room graph from the plan's doors, openings and sliders, plus the open living–dining seam. Every room is reachable.
- **Once you're in a room:** drag to look around, scroll or pinch to zoom, and tap the floor to step there (including into the next room). **Skip** jumps to the end of the walk, and **Exit** returns to the dollhouse view.
- **Interior lighting** (`web/interior.js`):
  - ceilings on every room
  - a dropped false ceiling with a warm LED cove in the living, dining, drawing, TV lounge and master bedroom
  - recessed downlights on a regular grid
  - a fixed pool of eight warm spotlights plus one shadow-casting key light, which follows you. Their output is scaled to each room's floor area.
  - bloom only on actual light sources
- **Lived-in details** (`web/decor.js`):
  - cushions in the colours of the selected style
  - framed IRIS photography, hung on the real wall behind beds, sofas and consoles (found by ray-cast)
  - glowing bedside lamps, and ceiling fans in all four bedrooms
  - books and vases on the tables and consoles
  - towels on the bathroom vanities
  - extra plants
