"""Copy the phone build of the 3D flat viewer into the iPhone app's resources.

Only what the viewer loads on a phone goes in (the file list in build/ios_files.txt, recorded from a
phone-sized load), plus every 1k texture so style switches never have to wait for anything.

    python 3d/scripts/pack_ios.py
"""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]                 # mav-ios/3d
DEST = ROOT.parent / "MAV" / "Sources" / "MAV" / "Resources" / "Flat3D"

files = {"web/index.html"}
for line in (ROOT / "build" / "ios_files.txt").read_text(encoding="utf-8").splitlines():
    line = line.strip()
    if line.startswith("/3d/"):
        files.add(line[4:])
files |= {p.relative_to(ROOT).as_posix() for p in (ROOT / "assets" / "textures_1k").rglob("*") if p.is_file()}
# sidecar .bin buffers referenced by the .gltf files
for f in list(files):
    if f.endswith(".gltf"):
        for b in (ROOT / f).parent.glob("*.bin"):
            files.add(b.relative_to(ROOT).as_posix())

if DEST.exists():
    shutil.rmtree(DEST)
total = 0
for f in sorted(files):
    src = ROOT / f
    if not src.is_file():
        raise SystemExit(f"missing: {f}")
    out = DEST / f
    out.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, out)
    total += src.stat().st_size
print(f"{len(files)} files, {total / 1e6:.1f} MB -> {DEST}")
