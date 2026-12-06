# Handoff: MAV iPhone app + IRIS 3D flat (as of 2 Dec 2026, evening)

Read this first if you are a new Claude session picking up the work.

## What exists
- `MAV/`: native SwiftUI iPhone app, built with xtool in WSL (`setup/xt.sh dev build` compiles without a phone; `dev run` installs).
- `3d/`: three.js model of IRIS Tower 1 Flat D (viewer in `3d/web`), bundled into the app by `3d/scripts/pack_ios.py`.
- `console/server.py`: laptop console on port 5700; also serves the viewer at `http://localhost:5700/3d/web/index.html`.

## Done today
1. **New app UI, "forest night"** — matches the client's mockups (`docs/mockups/`); spec in `docs/04-ui-theme.md`.
   - Tokens in `Brand.swift`, all components in `Theme.swift`; every screen uses only those.
   - Tabs (custom floating glass bar): Home · Access (guest arrival) · Concierge (chat) · Events (amenities) · More (services).
     My Residence (3D/2D) and Home Passport (promise ledger) are pushed from Home / More.
   - Only brochure imagery (`iris-raghava-poc/assets/iris` → `Resources/iris-*.jpg`); people are monograms.
   - `flat3d-poster.png` / `flat3d-plan.png` are renders of our own model (evening, transparent feathered edge).
   - An independent review agent checked it against the mockups; its must-fix items were fixed.
2. **3D viewer changes** (`3d/web`): evening-only lighting with lamps on (no Day mode), style options removed,
   Walls / Specs / Plan view (plan turns Specs on) / Tour, cinematic camera tour (`tour.js`) instead of the walk,
   no shader recompiles when switching views, dark green theme matching the app.
3. **Lightmap bake pilot** (living room only, Blender) — see `3d/build/bake/` and `3d/scripts/bake_living.py`;
   viewer flag `?baked=1`. Goal: remove the per-pixel cost of ~30 real-time lights without lowering quality.

## Next steps
1. Install on the iPhone when it's available (relay: admin PowerShell `Restart-Service iphlpsvc` or
   `setup\iphone-relay-admin.ps1`, then `wsl -d Ubuntu -- bash ".../mav-ios/setup/xt.sh" dev run`). Check every screen on
   the device (no SwiftUI preview on Windows), incl. iPhone SE size and large text.
2. Decide on the bake for the whole flat (both fit-outs) based on the pilot's numbers.
3. Display serif is Cormorant Garamond Light (OFL, `MAV/Sources/MAV/Resources/Fonts`, also `3d/web`); confirm on device.
4. Nothing is committed. Commit only when the user asks.

## Rules from the user
- Do only what's asked, and ask before extras. No screenshots unless asked.
- Never lower picture quality. No paid services / automatic payments.
- Never type the Apple ID password; the user types it.
