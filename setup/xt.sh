#!/usr/bin/env bash
# Run any xtool command from Windows: wsl -d Ubuntu -- bash xt.sh <args>
# Source stays on the Windows drive; it is mirrored to ~/mav-build (Linux FS) and built there,
# which is faster and avoids Windows file locks on the output .app.
. ~/.local/share/swiftly/env.sh
export PATH="$HOME/.local/bin:$PATH"
# Reach the iPhone through Apple's Windows service (see iphone-relay-admin.ps1), not USB/IP.
export USBMUXD_SOCKET_ADDRESS="$(ip route list default | awk '{print $3}'):27015"
SRC="/mnt/c/Users/Srikrishna/Desktop/Design Projects/New folder/mav-ios/MAV/"
DST="$HOME/mav-build/"
mkdir -p "$DST"
rsync -a --delete --exclude ".build" --exclude "xtool" "$SRC" "$DST" 2>/dev/null || cp -r "$SRC". "$DST"
cd "$DST"
xtool "$@"
