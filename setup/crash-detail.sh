#!/usr/bin/env bash
# Stack of the newest MAVWidget crash (by name/timestamp).
f=$(ls /tmp/mav-crashes/MAVWidget* | sort | tail -1)
echo "=== $f"
python3 - "$f" <<'EOF'
import json, sys
raw = open(sys.argv[1], errors="replace").read()
head, body = raw.split("\n", 1)
j = json.loads(body)
print("exception:", j.get("exception"))
for k in j:
    if any(w in k.lower() for w in ("message", "reason", "assert", "asi", "abort")):
        print(k, "=>", str(j[k])[:1200])
imgs = j.get("usedImages", [])
for th in j.get("threads", []):
    if th.get("triggered"):
        for fr in th.get("frames", [])[:22]:
            ii = fr.get("imageIndex")
            im = imgs[ii]["name"] if ii is not None and ii < len(imgs) else "?"
            print("  ", im, "|", fr.get("symbol", ""), "|", fr.get("sourceFile", ""), fr.get("sourceLine", ""))
EOF
