"""Kitchen-block surfaces, after the brochure (p30 specs + p27 floor colours):
  marble_crema   dry kitchen floor   - imported crema marble, polished, 1200 x 1200, 1 mm tone-matched joints
  marble_pooja   pooja floor         - white marble with faint warm veins, 1200 x 600
  slab_calacatta worktop / splash    - continuous light stone slab (no joints), soft grey veins
  tile_wetk      wet kitchen floor   - warm-grey vitrified, 600 x 600 matte
  tile_wetk_wall wet kitchen dado    - glazed 600 x 300 off-white, white grout
  tile_utility   utility floor       - matte full-body vitrified 600 x 600, slightly darker grey
Each texture spans 2.4 m and tiles seamlessly; writes diff / nor_gl / rough at 2k + 1k."""
import os, sys, numpy as np
ONLY = set(sys.argv[1:])
from PIL import Image, ImageFilter
ROOT = os.path.join(os.path.dirname(__file__), "..", "assets")
N = 2048; M = 2.4; px = N / M
rng = np.random.default_rng(7)

def noise(scale, octaves=5):
    out = np.zeros((N, N))
    for o in range(octaves):
        f = min(512, max(2, int(M / scale * 2 ** o)))
        small = rng.random((f, f))
        small = np.pad(small, 2, mode="wrap")                        # seamless wrap
        img = Image.fromarray((small * 255).astype(np.uint8)).resize(((f + 4) * N // f, (f + 4) * N // f), Image.BICUBIC)
        a = np.asarray(img, float) / 255
        o0 = 2 * N // f
        out += a[o0:o0 + N, o0:o0 + N] / 2 ** o
    return (out - out.min()) / (out.max() - out.min())

def vein_field(freq, sharp, dirx, diry, warp_amt):
    yy, xx = np.mgrid[0:N, 0:N] / px
    warp = noise(0.7) * warp_amt + noise(0.2, 3) * warp_amt * 0.3
    # integer cycles across the texture so it wraps
    ph = 2 * np.pi * (xx / M * dirx + yy / M * diry) * freq + warp
    return np.exp(-(np.sin(ph) ** 2) * sharp)

def make(tid, base, tile=None, joint=0.001, joint_col=None, veins=(), cloud=0.18, shade=0.04,
         rough_face=0.15, rough_joint=0.8, speck=0.0, bump=0.01):
    if ONLY and tid not in ONLY: return
    yy, xx = np.mgrid[0:N, 0:N]
    base = np.array(base, float)
    clouds = noise(0.5) * 0.55 + noise(0.12) * 0.3 + noise(0.03, 3) * 0.15
    grain = rng.random((N, N))
    if tile:
        tw, th = tile[0] * px, tile[1] * px; g = max(1.0, joint * px)
        col = (xx // tw).astype(int); row = (yy // th).astype(int)
        jmask = ((xx % tw) < g) | ((yy % th) < g)
        tid_ = col * 7 + row * 13
        sh = (np.sin(tid_ * 12.9898) * 43758.5453) % 1
    else:
        jmask = np.zeros((N, N), bool); sh = np.zeros((N, N)) + 0.5
    rgb = base[None, None, :] * (1 - cloud / 2 + cloud * clouds[..., None] + shade * (sh[..., None] - 0.5) + 0.03 * (grain[..., None] - 0.5))
    vsum = np.zeros((N, N))
    for (vcol, amt, freq, sharp, dx, dy, warp) in veins:
        v = vein_field(freq, sharp, dx, dy, warp) * amt
        v *= 0.4 + 0.6 * noise(0.4, 3)                       # veins fade in and out along their length
        rgb = rgb * (1 - v[..., None]) + np.array(vcol, float)[None, None, :] * v[..., None]
        vsum += v
    rgb += (grain ** 50)[..., None] * speck
    if tile:
        jc = np.array(joint_col if joint_col is not None else base * 0.8, float)
        rgb[jmask] = jc
    diff = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    h = np.where(jmask, 0.0, 1.0)
    h = np.asarray(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), float) / 255
    h = h + clouds * bump
    dy_, dx_ = np.gradient(h)
    k = 6.0
    nx, ny, nz = -dx_ * k, dy_ * k, np.ones_like(h)
    l = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    nor = Image.fromarray(np.stack([(nx / l + 1) * 127.5, (ny / l + 1) * 127.5, (nz / l + 1) * 127.5], -1).astype(np.uint8))
    rough = np.where(jmask, rough_joint, rough_face + clouds * 0.06 + vsum * 0.05)
    rough = Image.fromarray((np.clip(rough, 0, 1) * 255).astype(np.uint8))
    for res, sub in ((2048, "textures"), (1024, "textures_1k")):
        d = os.path.join(ROOT, sub, tid); os.makedirs(d, exist_ok=True)
        tag = "2k" if sub == "textures" else "1k"
        for kind, im in (("diff", diff), ("nor_gl", nor), ("rough", rough)):
            im.resize((res, res), Image.LANCZOS).save(os.path.join(d, f"{tid}_{kind}_{tag}.jpg"), quality=90)
    print(tid, "ok")

# brochure-derived colours (sRGB)
make("marble_crema", (238, 231, 220), tile=(1.2, 1.2), joint=0.0012, joint_col=(200, 190, 175),
     veins=[((206, 193, 173), 0.4, 1, 10, 1, 1, 3.2), ((184, 171, 151), 0.28, 2, 260, 1, 1, 3.6), ((214, 204, 188), 0.3, 1, 6, 2, 1, 2.5)],
     cloud=0.12, shade=0.05, rough_face=0.08, rough_joint=0.5, speck=10)
make("marble_pooja", (245, 242, 236), tile=(1.2, 0.6), joint=0.0012, joint_col=(214, 205, 190),
     veins=[((214, 205, 190), 0.35, 1, 14, 1, 1, 3), ((200, 190, 176), 0.22, 2, 280, 1, 1, 3.4)],
     cloud=0.08, shade=0.03, rough_face=0.07, rough_joint=0.5)
make("slab_calacatta", (240, 236, 230), tile=None,
     veins=[((172, 167, 160), 0.55, 1, 22, 1, 1, 3.4), ((150, 146, 140), 0.4, 1, 300, 1, 1, 3.8), ((205, 201, 195), 0.35, 1, 8, 2, 1, 2.6)],
     cloud=0.08, rough_face=0.1)
make("tile_wetk", (185, 180, 172), tile=(0.6, 0.6), joint=0.002, joint_col=(143, 138, 131),
     cloud=0.1, shade=0.06, rough_face=0.55, rough_joint=0.9, speck=18, bump=0.02)
make("tile_wetk_wall", (233, 229, 222), tile=(0.6, 0.3), joint=0.0018, joint_col=(246, 245, 241),
     cloud=0.05, shade=0.03, rough_face=0.12, rough_joint=0.7)
make("tile_utility", (167, 162, 154), tile=(0.6, 0.6), joint=0.002, joint_col=(128, 124, 118),
     cloud=0.12, shade=0.06, rough_face=0.7, rough_joint=0.9, speck=22, bump=0.03)
# living / dining (p30: imported marble flooring / skirting; p27 plan: ivory floor with soft warm veins) - Botticino-style
make("marble_ivory", (240, 230, 214), tile=(1.2, 1.2), joint=0.0008, joint_col=(226, 214, 196),
     veins=[((214, 194, 168), 0.45, 1, 8, 1, 1, 3.0), ((196, 174, 148), 0.3, 2, 220, 1, 1, 3.4), ((226, 212, 192), 0.35, 1, 5, 2, 1, 2.4)],
     cloud=0.12, shade=0.03, rough_face=0.06, rough_joint=0.3, speck=8)
# other-bedroom toilets (p30): large-format porcelain wall tiles, 600 x 1200 stacked, warm light grey
make("tile_large_wall", (226, 221, 212), tile=(0.6, 1.2), joint=0.0018, joint_col=(196, 190, 181),
     cloud=0.06, shade=0.025, rough_face=0.25, rough_joint=0.7, speck=3)
