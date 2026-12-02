#!/usr/bin/env bash
A=~/mav-build/xtool/MAV.app
python3 - <<EOF
import plistlib, pprint
for p in ["$A/Info.plist", "$A/PlugIns/MAVWidget.appex/Info.plist"]:
    print("==", p.split("/")[-2] if "appex" in p else "MAV.app")
    pprint.pprint(plistlib.load(open(p, "rb")))
EOF
ls -la $A/PlugIns/MAVWidget.appex/
