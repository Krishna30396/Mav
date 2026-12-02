# MAV: native iPhone POC (DPR §10)

A native SwiftUI iPhone app built on Windows with **xtool** (WSL), plus a web console that plays the concierge and operations team.

```
mav-ios/
  MAV/                    xtool SwiftPM project
    Sources/MAV/          the app (SwiftUI, RealityKit, ActivityKit)
    Sources/MAVWidget/    Live Activity: lock screen + Dynamic Island
    Sources/MAVShared/    shared by both (activity model, "Let in" intent)
    xtool.yml, App-Info.plist, MAVWidget-Info.plist
  console/                server.py + console.html (Python stdlib, port 5700)
  research/               Wave brand research and images
  setup/wsl-setup.sh      one-time WSL packages
```

## One-time setup (about 30 minutes)

Already done on this PC:
- Swift 6.4.3 (swiftly) in WSL Ubuntu
- xtool in `~/.local/bin`

What you need to do:

1. **System packages.** In a terminal, run this and enter your Ubuntu password:
   `wsl -d Ubuntu -- bash "/mnt/c/Users/Srikrishna/Desktop/Design Projects/New folder/mav-ios/setup/wsl-setup.sh"`
2. **Xcode 27.1.** Download the `.xip` in your browser from https://developer.apple.com/download/all/?q=Xcode. It needs an Apple ID sign-in and is about 3 GB. Keep it in Downloads.
3. **iPhone over USB to WSL.** Run `winget install usbipd` as admin. Plug in the iPhone, then:
   - in Windows: `usbipd list`, then `usbipd bind --busid <id>` (admin), then `usbipd attach --wsl --busid <id>`
   - if xtool later shows `AFCClient.Error.muxError`, use the iTunes relay from xtool issue #19 instead.
4. **Sign in and install the SDK.**
   - Run `wsl -d Ubuntu`, then `xtool setup`.
   - Choose **1: Password** (free Apple ID; a spare Apple ID is safer) or **0: API key** (paid developer account).
   - Enter your credentials and 2FA code yourself. Then give the path `/mnt/c/Users/Srikrishna/Downloads/Xcode_27.1.xip`.
5. **On the iPhone.**
   - Settings → Privacy & Security → **Developer Mode** → on.
   - After the first install: Settings → General → VPN & Device Management → trust your Apple ID.

## Build and install

```bash
wsl -d Ubuntu
cd "/mnt/c/Users/Srikrishna/Desktop/Design Projects/New folder/mav-ios/MAV"
xtool dev
```

Apps signed with a free Apple ID expire after 7 days; re-run `xtool dev` to refresh.

## Run the demo

1. Run `python mav-ios/console/server.py`. Open http://localhost:5700 on the laptop and allow Python through the firewall on private networks.
2. Join the iPhone to the same Wi-Fi as the laptop. In the app: avatar → Profile → **Demo console**. Paste the URL that the console header shows, for example `http://192.168.2.178:5700`. Home should then show **Live**.

### The six moments

| # | Moment | On the iPhone | On the console |
|---|---|---|---|
| 1 | First open | Continue with passkey → Face ID → "Good evening, Ananya" → Meera introduces herself → Home shows today's plans and Sky Island live | Move the wind slider to show live status |
| 2 | Ask the Residence Manager | Manager tab → "car wash tomorrow + sunrise Sky Island for two" | Reply with a quick reply, then **+ Car wash** and **+ Sky Island** to create the tickets. They appear in the chat and on Home |
| 3 | A guest arrives | Keep the app open, then lock the phone | **Guest arrives at gate**. A Live Activity appears with **Let in / Decline**; tap **Let in** from the lock screen. The console shows "let in by resident" |
| 4 | Something needs fixing | My Home → orbit the 3D home → tap the dining pendant light → Report → Not switching on | Assign Ravi Kumar, ETA 12 min → On the way → Arrived → Mark fixed. The phone tracks it live and on the lock screen. The resident rates it |
| 5 | Promise Ledger | Promises tab → item → evidence and sign-off → Raise a query | The query arrives in the inbox |
| 6 | A different world | Avatar → Your homes → **Wave by Raghava** | The console's **Wave** tab: a different desk, rooftop and floor plan |

## How this follows the DPR, and what it doesn't do yet

- **Native.** SwiftUI, RealityKit (3D home), ActivityKit (Live Activities and the Dynamic Island) and LocalAuthentication (Face ID). There are no web views.
- **A world per community.** `Brand.swift` holds one token set per community.
  - IRIS is Signature: ivory and copper, New York serif, a named Residence Manager and the 3D home.
  - Wave is Premium: deep teal and gold from wavebyraghava.world, a shared concierge desk and a **floor plan** instead of 3D. Those are the DPR's tier rules.
- **Visible accountability.** Each ticket shows the technician, a live ETA and its SLA due time. When the SLA is missed, the console marks it as escalated.
- **Real-time** uses 1-second polling for the demo. Production would use WebSockets and APNs (DPR §7.2).

Simplified for the POC (to be replaced in the full programme):
- **Passkey:** real passkeys need an associated domain, which needs a paid Apple developer account and a server. The POC uses Face ID through LocalAuthentication.
- **Lock screen updates:** the guest Live Activity is started by the app while it is open, or within about 30 seconds of locking. Push-started activities need APNs (paid account).
- **3D home:** built from simple shapes in code. The real model comes from Raghava's as-built drawings (DPR §14.2).
- **Promise Ledger:** sample commitments. The real list is the one Raghava signs off.
- **Wave home:** "Tower 3 · 1904" is a demo address.
