#!/usr/bin/env bash
# Print the link command for the widget extension product (entry point / dead-strip flags).
for M in ~/mav-build/.build/out/Intermediates.noindex/XCBuildData/*/manifest.json; do
python3 - "$M" <<'EOF'
import json, sys
m = json.load(open(sys.argv[1]))
for name, cmd in m.get("commands", {}).items():
    args = cmd.get("args") or []
    if not isinstance(args, list): continue
    s = " ".join(args)
    if "MAVWidget-Extension" in s and ("-o" in args) and ("clang" in s or "ld" in args[0] or "swiftc" in args[0]):
        out = args[args.index("-o")+1] if "-o" in args else ""
        if out.endswith("MAVWidget-Extension") or out.endswith("/MAVWidget"):
            keep = []
            for i,a in enumerate(args):
                if a in ("-e","-dead_strip","-Xlinker","-filelist","-u","-ObjC","-force_load") or a.startswith("-e") or "NSExtension" in a or a.endswith(".LinkFileList") or "entry" in a.lower():
                    keep.append(a + ((" " + args[i+1]) if a in ("-e","-Xlinker","-filelist","-u") and i+1 < len(args) else ""))
            print("OUT", out); print("  ", " | ".join(keep)[:1500])
EOF
done
