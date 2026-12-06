"""Whole-flat bake, last step: ship-ready lightmaps + comparison sheets.

    python 3d/scripts/bake_finalize.py [--gain 0.62] [--sheets-only]

- lm_<k>.png -> lm_<k>.webp (lossless: decoded pixels identical, about half the bytes); baked.json points at the WebP
- optional calibrated gain written into baked.json
- adds the bake files + baked.js to build/ios_files.txt (idempotent)
- compare/<view>_sbs.png for every <view>_rt.png / <view>_baked.png pair, compare/tour_sheet.png for the tour samples
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
FLAT = ROOT / 'build' / 'bake' / 'flat'
CMP = ROOT / 'build' / 'bake' / 'compare'
A = sys.argv[1:]
gain = float(A[A.index('--gain') + 1]) if '--gain' in A else None

if '--sheets-only' not in A:
    info = json.loads((FLAT / 'baked.json').read_text())
    for a in info['atlases']:
        if not a: continue
        png = FLAT / a['file'].replace('.webp', '.png')
        webp = png.with_suffix('.webp')
        if png.exists() and (not webp.exists() or webp.stat().st_mtime < png.stat().st_mtime):
            im = Image.open(png).convert('RGB')
            im.save(webp, lossless=True, quality=100, method=4)
            assert np.array_equal(np.asarray(im), np.asarray(Image.open(webp).convert('RGB'))), 'webp not lossless'
            print('webp', webp.name, png.stat().st_size, '->', webp.stat().st_size)
        a['file'] = webp.name
    if gain: info['gain'] = gain; info['gainNote'] = 'calibrated by scripts/bake_rooms.mjs --calibrate (geometric-mean frame luminance of the in-room tour views = real-time)'
    (FLAT / 'baked.json').write_text(json.dumps(info, indent=1))
    lst = ROOT / 'build' / 'ios_files.txt'
    lines = lst.read_text(encoding='utf-8').splitlines()
    want = ['/3d/web/baked.js', '/3d/build/bake/flat/baked.json', '/3d/build/bake/flat/uv.bin'] + \
           ['/3d/build/bake/flat/' + a['file'] for a in info['atlases'] if a]
    lines = [l for l in lines if not l.startswith('/3d/build/bake/')]
    for w in want:
        if w not in lines: lines.append(w)
    lst.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('ios_files.txt:', len(want), 'bake entries')

def label(img, text):
    d = ImageDraw.Draw(img); d.rectangle((6, 6, 12 + 7 * len(text), 24), fill=(0, 0, 0)); d.text((10, 9), text, fill=(255, 255, 255))
for rt in sorted(CMP.glob('*_rt.png')):
    v = rt.name[:-7]
    bk = CMP / f'{v}_baked.png'
    if not bk.exists() or v.startswith('tour_'): continue
    a, b = Image.open(rt).convert('RGB'), Image.open(bk).convert('RGB')
    w, h = a.size
    c = Image.new('RGB', (w * 2 + 8, h), (255, 255, 255)); c.paste(a, (0, 0)); c.paste(b, (w + 8, 0))
    label(c, f'{v}  REAL-TIME'); d = Image.new('RGB', (1, 1))
    ImageDraw.Draw(c).rectangle((w + 14, 6, w + 20 + 7 * len(v + '  BAKED'), 24), fill=(0, 0, 0)); ImageDraw.Draw(c).text((w + 18, 9), f'{v}  BAKED', fill=(255, 255, 255))
    c.save(CMP / f'{v}_sbs.png')
tour = sorted(CMP.glob('tour_*_rt.png'))
if tour:
    tw, th = 480, 270
    sheet = Image.new('RGB', (tw * 2 + 6, (th + 4) * len(tour)), (255, 255, 255))
    for i, rt in enumerate(tour):
        bk = Path(str(rt).replace('_rt.png', '_baked.png'))
        a = Image.open(rt).convert('RGB').resize((tw, th)); b = Image.open(bk).convert('RGB').resize((tw, th))
        sheet.paste(a, (0, i * (th + 4))); sheet.paste(b, (tw + 6, i * (th + 4)))
        ImageDraw.Draw(sheet).text((6, i * (th + 4) + 6), rt.name.split('_')[1] + 's', fill=(255, 0, 0))
    sheet.save(CMP / 'tour_sheet.jpg', quality=88)
    print('tour sheet', len(tour), 'rows')
