"""Copy the walls-only 3D flat (web/shell.html) into the iPhone app's resources.

Only what the shell loads on a phone goes in: the list in build/ios_shell_files.txt, recorded from a
393x852 phone-sized load of shell.html (1k textures). Files are ADDED next to whatever is already in
Resources/Flat3D (the full viewer, if packed), so both entries keep working; pass --only to replace the
folder with the shell alone (smallest app bundle, ~5 MB).

    python 3d/scripts/pack_ios_shell.py            # add the shell to MAV/Sources/MAV/Resources/Flat3D
    python 3d/scripts/pack_ios_shell.py --only     # Flat3D holds the shell and nothing else
    python 3d/scripts/pack_ios_shell.py --dest D   # pack somewhere else (e.g. to check the size)
"""
import argparse
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]                 # mav-ios/3d
ap = argparse.ArgumentParser()
ap.add_argument("--dest", default=str(ROOT.parent / "MAV" / "Sources" / "MAV" / "Resources" / "Flat3D"))
ap.add_argument("--only", action="store_true", help="remove everything else from the destination first")
a = ap.parse_args()
DEST = Path(a.dest)

files = set()
for line in (ROOT / "build" / "ios_shell_files.txt").read_text(encoding="utf-8").splitlines():
    line = line.strip()
    if line.startswith("/3d/"):
        files.add(line[4:])

if a.only and DEST.exists():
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
