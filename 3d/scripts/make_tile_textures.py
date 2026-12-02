"""Large-format grey / charcoal porcelain tiles (1200 x 600, stacked) for the master toilet.
One texture = 2.4 m x 2.4 m of wall (2 columns x 4 rows), tiling seamlessly. Writes diff / nor_gl / rough maps
in the same layout the viewer reads: assets/textures/<id>/<id>_<kind>_2k.jpg (+ 1k copies)."""
import os, numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), "..", "assets")
N = 2048; M = 2.4; px = N / M
rng = np.random.default_rng(4)

def noise(scale, octaves=5):
    out = np.zeros((N, N))
    for o in range(octaves):
        f = min(512, max(2, int(M / scale * 2 ** o)))   # cells across the 2.4 m texture
        small = rng.random((f, f))
        img = Image.fromarray((small * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)
        out += np.asarray(img, float) / 255 / 2 ** o
    return out / out.max()

def make(tid, base, vein_col, vein_amt):
    yy, xx = np.mgrid[0:N, 0:N]
    tw, th, g = 1.2 * px, 0.6 * px, 2.5e-3 * px
    col = (xx // tw).astype(int); row = (yy // th).astype(int)
    grout = ((xx % tw) < g) | ((yy % th) < g)
    tile_id = col * 7 + row
    shift = (np.sin(tile_id * 12.9898) * 43758.5453) % 1          # per-tile shade variation
    clouds = noise(0.6) * 0.55 + noise(0.15) * 0.3 + noise(0.03, 3) * 0.15
    grain = rng.random((N, N))
    # soft veins: thin bands along a warped sine field
    warp = noise(0.5) * 9
    veins = np.exp(-((np.sin((xx / px * 1.3 + yy / px * 0.6) + warp)) ** 2) * 60) * vein_amt
    speck = grain ** 40 * 0.35
    base = np.array(base, float); vein_col = np.array(vein_col, float)
    rgb = base[None, None, :] * (0.86 + 0.2 * clouds[..., None] + 0.07 * (shift[..., None] - 0.5) + 0.05 * (grain[..., None] - 0.5))
    rgb = rgb * (1 - veins[..., None]) + vein_col[None, None, :] * veins[..., None]
    rgb += speck[..., None] * 40
    rgb[grout] = np.array(base) * 0.55 + 18
    diff = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    # height: tile face flat (tiny texture), grout recessed with a small bevel
    h = np.where(grout, 0.0, 1.0)
    h = np.asarray(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), float) / 255
    h = h + clouds * 0.02
    dy, dx = np.gradient(h)
    k = 6.0
    nx, ny, nz = -dx * k, dy * k, np.ones_like(h)
    l = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    nor = Image.fromarray(np.stack([(nx / l + 1) * 127.5, (ny / l + 1) * 127.5, (nz / l + 1) * 127.5], -1).astype(np.uint8))
    rough = np.where(grout, 0.9, 0.28 + clouds * 0.08)
    rough = Image.fromarray((rough * 255).astype(np.uint8))
    for res, sub in ((2048, "textures"), (1024, "textures_1k")):
        d = os.path.join(ROOT, sub, tid); os.makedirs(d, exist_ok=True)
        tag = "2k" if sub == "textures" else "1k"
        for kind, im in (("diff", diff), ("nor_gl", nor), ("rough", rough)):
            im.resize((res, res), Image.LANCZOS).save(os.path.join(d, f"{tid}_{kind}_{tag}.jpg"), quality=90)
    print(tid, "ok")

make("tile_charcoal", (50, 51, 53), (84, 85, 87), 0.12)
make("tile_grey", (112, 113, 114), (140, 141, 142), 0.1)
