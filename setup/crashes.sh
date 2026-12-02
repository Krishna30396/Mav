#!/usr/bin/env bash
# Copy MAV crash reports off the iPhone (through the Windows relay) and print the key lines.
export USBMUXD_SOCKET_ADDRESS="$(ip route list default | awk '{print $3}'):27015"
D=/tmp/mav-crashes; rm -rf $D; mkdir -p $D
idevicecrashreport -k -e -f MAV $D >/dev/null 2>&1
ls -t $D | head -10
f=$(ls -t $D/*MAVWidget* 2>/dev/null | head -1)
[ -z "$f" ] && f=$(ls -t $D/* 2>/dev/null | head -1)
[ -n "$f" ] || { echo "no MAV crash reports"; exit 0; }
echo "=== $f"
python3 - "$f" <<'EOF'
import json, sys
raw = open(sys.argv[1], errors="replace").read()
try:
    head, body = raw.split("\n", 1)
    j = json.loads(body)
    print("exception:", j.get("exception"))
    print("termination:", j.get("termination"))
    print("asi:", j.get("asi"))
    t = [x for x in j.get("threads", []) if x.get("triggered")]
    imgs = j.get("usedImages", [])
    if t:
        for fr in t[0].get("frames", [])[:14]:
            im = imgs[fr["imageIndex"]]["name"] if fr.get("imageIndex") is not None and fr["imageIndex"] < len(imgs) else "?"
            print("  ", im, fr.get("symbol", ""), fr.get("imageOffset"))
except Exception as e:
    print(raw[:3000])
EOF
