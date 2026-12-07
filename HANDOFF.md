# Handoff: MAV app (iPhone, web twin, Android wrapper) + console (as of 7 Dec 2026)

Read this first if you are a new Claude session picking up the work. GitHub: `Krishna30396/Mav`, branch `main` (uses Git LFS).

## What exists
- `MAV/Sources/MAV/`: native SwiftUI iPhone app, built with xtool in WSL.
  - Compile check (no phone needed): `wsl -d Ubuntu -- bash ".../mav-ios/setup/xt.sh" dev build`
  - Install on the iPhone: `dev run` (needs the USB relay, see "Still to do").
- `preview/app.html`: the web twin of the iPhone app (one file). Serve the `mav-ios` folder on port 5710
  (`python -m http.server 5710`) and open `http://localhost:5710/preview/app.html?device`.
  Add `&noloader` to skip the opening animation, `#home` / `#concierge` / … to land on a screen.
- `android/`: a WebView wrapper around `preview/app.html`. Every Gradle build copies the web files in (`syncMav` in
  `android/app/build.gradle.kts`). There is no separate Android UI.
- `console/server.py` + `console.html`: the residence manager's console on port 5700 (tickets, technician assignment,
  SLA with automatic escalation, guest decisions, chat). API in `console/README.md`.
- `3d/web/shell.html` + `shell.js`: the walls-only 3D home (no furniture). Tap a wall/window/floor -> ticket.
  - The iPhone copy lives in `MAV/Sources/MAV/Resources/Flat3D`. That folder is git-ignored, so on a new machine run
    `python 3d/scripts/pack_ios_shell.py --only` before building the iPhone app.

## Done (all pushed; latest commits on main)
- `ae63bc1`: residence page (hairline rows), Promise Ledger with place photos, Events collections + calendar plans,
  Guests with Approve as the main button, walls-only 3D with tap-to-ticket, console tickets/SLA/escalation,
  `preview/home-actions-compare.html` (boxed tiles vs hairlines).
- `f482736`: Requests row fits, no slide back to Home, calmer status lines, My Residence de-boxed, Guests aligned.
- `2f95193`: Concierge (hers on the right, one mark per run, notices as one quiet line); plans sheet with
  "Earlier today"; iPhone plans sheet matches web.
- `603c95c`: live card without placeholder mark, greeting by clock (web only when connected to the console),
  single promise page, Services (spa inset, details), Wave weather without wind speed.
- `2e8ebe7`: the MAV opening animation plays on every open, including a return from the background (web + iPhone).

## Still to do
1. **Home actions style: the user's decision.** Show them `preview/home-actions-compare.html` (A: boxed tiles,
   B: no containers + hairlines) and apply the chosen one on web + iPhone.
   - Small open fix on that page: in B the Scan icon and label must be champagne `#CDB99D` (others stay ink), and
     hairlines must run the full grid at 1px `rgba(240,232,214,.12)`.
2. **iPhone install: only if the user says yes.**
   - The code on GitHub builds, but the phone itself still has an older install.
   - First the USB relay: run `setup\iphone-relay-admin.ps1` as admin (or `Restart-Service iphlpsvc`).
   - Then `xt.sh dev run`.
   - The user types their own Apple ID password and 2FA. Never type it.
   - After installing, check every screen on the device, including SE size and large text.
3. **Android: deferred by the user. Remind them.**
   - The phone has the 3 Dec build, reinstalled on 7 Dec, so it has none of this week's work.
   - Before rebuilding, add `3d/web` (shell.html, shell.js, its three.js modules) to the `syncMav` copy, or the walls-only
     3D won't load. The new MAV wordmark and sign-in also aren't on Android.
   - The adaptive icon foreground is ready at `brand/mav-android-fg.png`.
   - Rebuild and install only when the user asks.
   - The phone (Xiaomi M2010J19SI, MIUI) runs low on storage. Check `adb shell df -h /data` first.
4. **Not verified on a real device yet:** the iPhone changes since 2 Dec compile, but no one has looked at them on the phone.

## How we work (rules from the user)
- Make each fix on web and iPhone together, one fix at a time. Check web at 393x852 with no JS errors, and check the
  iPhone app builds.
- Commit and push only when the user says so. Run `git pull --rebase origin main` first.
- Do only what's asked, and ask before extras. No screenshots unless asked. Don't run several agents in parallel
  (too costly); work one at a time.
- Never lower 3D or picture quality. No paid services. Brochure images only; ask before downloading any image.
- Every MAV screen gets a copy pass and a taste pass ("no AI slop": no boxes or pills where a hairline or a word will
  do, right-aligned details, the display serif for headings).
