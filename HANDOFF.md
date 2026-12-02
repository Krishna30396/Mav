# Handoff: MAV iPhone app + IRIS 3D flat (as of 2 Dec 2026)

Read this first if you are a new Claude session picking up the work.

## What exists
- `3d/`: a three.js model of IRIS Tower 1 Flat D (viewer in `3d/web`, plans in `3d/plans`). Every room is furnished to match the brochure.
- `MAV/`: a native SwiftUI iPhone app, built with xtool in WSL (`setup/xt.sh`).
- `console/server.py`: the laptop console on port 5700. It also serves the viewer at `http://localhost:5700/3d/web/index.html`.

## Last task: the 3D is now embedded in the iPhone app (done and built, not yet installed)
- **Packing and loading:**
  - `3d/scripts/pack_ios.py` copies the phone-sized viewer files into `MAV/Sources/MAV/Resources/Flat3D` (about 36 MB). Run it again after any change in `3d/web`.
  - `MAV/Sources/MAV/Flat3D.swift` serves those bundled files to an in-app web view (custom `mav3d://` scheme).
- **Preload at sign-in:**
  - `MAVApp.swift` starts building the flat in the background right after sign-in.
  - While it builds, the view sits behind the app's UI, then it is paused.
  - On the My home tab, `Home3DCard` opens the full-screen `Flat3DScreen` instantly.
- **Reporting:** a "report" message from the viewer opens `ReportSheet`.
- **Speed-ups with no change to the picture:**
  - `3d/web/optimize.js` merges about 5,300 meshes down to about 1,300.
  - `viewer.js` `prepare()` compiles every shader, uploads every texture and takes every mirror reflection before the loading screen hides.
  - Shadows redraw only when a light moves (`shadowKey`).
  - Nothing renders while the camera is still.
  - Room lights fade in (`interior.js` `tick`/`snap`).
  - The page exposes `window.__mav.pause(bool)`.
- **Fixed:** toilet and closet mirrors showed the sky. The room lookup `R()` in `room_living.js` was dropping the room id.
- **Checked:** before and after renders match. Baseline images are in `3d/build/compare/base/`, new ones are `3d/build/compare/q-*.png`.

## Next steps
1. **Install on the iPhone.** The laptop's relay to the phone wasn't listening.
   - Plug the iPhone in.
   - In an administrator PowerShell, run `Restart-Service iphlpsvc`. If that doesn't work, run `setup\iphone-relay-admin.ps1`.
   - Then run: `wsl -d Ubuntu -- bash "/mnt/c/Users/Srikrishna/Desktop/Design Projects/New folder/mav-ios/setup/xt.sh" dev run`
2. **Test on the phone:** opening speed, walking between rooms, Day/Evening, reporting a fixture, and heat.
3. **Nothing is committed.** Commit only when the user asks.

## Rules from the user
- Do only what's asked, and ask before extras.
- No screenshots unless asked.
- Never lower picture quality.
- Never type the Apple ID password; the user types it.
