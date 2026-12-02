#!/usr/bin/env bash
# Show header padding (free space after load commands) for each Mach-O in the built app.
. ~/.local/share/swiftly/env.sh
APP=$(find ~/mav-build ~/.cache/xtool -name "MAV.app" -type d 2>/dev/null | head -1)
echo "app: $APP"
OBJ=$(command -v llvm-objdump || ls ~/.local/share/swiftly/toolchains/*/usr/bin/llvm-objdump 2>/dev/null | head -1)
for f in "$APP/MAV" "$APP/PlugIns/MAVWidget.appex/MAVWidget"; do
  [ -f "$f" ] || { echo "missing $f"; continue; }
  echo "== $f"
  "$OBJ" --macho --private-headers "$f" | grep -A1 -E "sizeofcmds" | head -2; "$OBJ" --macho --private-headers "$f" | grep -c LC_CODE_SIGNATURE
  "$OBJ" --macho --private-headers "$f" | awk '/sectname/{s=$2} /segname/{g=$2} /^ *offset/{print g, s, $2}' | sort -k3 -n | head -4
done
