# Compare before/after device screenshots (perf/shots/<label>_<screen>.png): max channel difference, share of pixels that
# changed by more than 8/255, and where; writes perf/shots/diff_<screen>.png (before | after | difference x8).
# Usage: python -I shotdiff.py <before-label> <after-label>
import sys, os
import numpy as np
from PIL import Image

here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
a_lab, b_lab = sys.argv[1], sys.argv[2]
for name in sorted(f[len(a_lab) + 1:-4] for f in os.listdir(here) if f.startswith(a_lab + '_') and f.endswith('.png')):
    pa, pb = os.path.join(here, f'{a_lab}_{name}.png'), os.path.join(here, f'{b_lab}_{name}.png')
    if not os.path.exists(pb):
        continue
    a = np.asarray(Image.open(pa).convert('RGB')).astype(int)
    b = np.asarray(Image.open(pb).convert('RGB')).astype(int)
    if a.shape != b.shape:
        print(f'{name}: size differs {a.shape} vs {b.shape}')
        continue
    d = np.abs(a - b).max(axis=2)
    big = d > 8
    where = ''
    if big.any():
        ys, xs = np.nonzero(big)
        where = f' bbox x{xs.min()}-{xs.max()} y{ys.min()}-{ys.max()}'
    print(f'{name:14s} max {d.max():3d}  >8/255: {100 * big.mean():6.3f}%  mean {d.mean():.3f}{where}')
    im = np.concatenate([a, b, np.clip(d * 8, 0, 255)[..., None].repeat(3, 2)], axis=1).astype('uint8')
    Image.fromarray(im).resize((im.shape[1] // 3, im.shape[0] // 3)).save(os.path.join(here, f'diff_{name}.png'))
