"""MAV wordmark, traced from the reference logo the client supplied (Dec 2026):
three thin capitals, M with straight stems, an A with no crossbar, a V; the down-right strokes
are thick and the up-right strokes hairline, in a soft champagne-to-bronze light on deep forest.

One set of polygons drives every output so the app, the web twin and the icon match exactly:
  mav-wordmark.svg       vector, for the web twin (preview/)
  mav-wordmark.png       transparent, 2400 px wide (presentation)
  ../MAV/Icon.png        iOS app icon, 1024 full bleed (xtool iconPath)
  mav-icon-1024.png      same icon, kept with the brand files
  mav-android-fg.png     Android adaptive foreground (for later)
The Swift copy of the polygons lives in MAV/Sources/MAV/Wordmark.swift; keep them in step.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import math

HERE = Path(__file__).resolve().parent

# Polygons in design units: the cap height runs y 0..200, the word is 790 wide.
POLYS = [
    # M
    [(0, 9), (11, 9), (11, 206), (0, 206)],                  # left stem, hairline
    [(0, 9), (33, 9), (142, 140), (134, 150)],               # left diagonal, thick
    [(131, 146), (250, 9), (262, 9), (137, 152)],            # right diagonal, hairline
    [(249, 9), (274, 9), (274, 206), (249, 206)],            # right stem, thick
    # A (no crossbar)
    [(321, 206), (332, 206), (459, 15), (454, 6)],           # left leg, hairline
    [(452, 6), (460, 6), (567, 206), (533, 206)],            # right leg, thick
    # V
    [(542, 9), (575, 9), (671, 202), (661, 206)],            # left arm, thick
    [(661, 198), (770, 9), (781, 9), (670, 206)],            # right arm, hairline
]
W, H = 781, 206          # bounds of the drawing above (x 0..781, y 0..206)

# light: pale champagne at the top, warm bronze at the foot (the reference's soft metal)
STOPS = [(0.0, (238, 222, 198)), (0.55, (218, 196, 162)), (1.0, (186, 156, 118))]
GROUND_TOP, GROUND_BOT = (0x14, 0x1C, 0x10), (0x0A, 0x11, 0x08)


def grad(t):
    for (a, ca), (b, cb) in zip(STOPS, STOPS[1:]):
        if t <= b:
            k = (t - a) / (b - a)
            return tuple(round(ca[i] + (cb[i] - ca[i]) * k) for i in range(3))
    return STOPS[-1][1]


def svg():
    paths = " ".join("M" + " L".join(f"{x} {y}" for x, y in p) + "Z" for p in POLYS)
    stops = "".join(f'<stop offset="{o}" stop-color="rgb{c}"/>' for o, c in STOPS)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">'
            f'<defs><linearGradient id="mavg" x1="0" y1="0" x2="0.18" y2="1">{stops}</linearGradient></defs>'
            f'<path fill="url(#mavg)" d="{paths}"/></svg>')


def word(width, ss=4, weight=0):
    """Transparent RGBA wordmark `width` px wide. weight > 0 thickens the hairlines (icon sizes)."""
    s = width * ss / W
    w, h = round(W * s), round(H * s)
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    for p in POLYS:
        d.polygon([(x * s, y * s) for x, y in p], fill=255)
    if weight:
        mask = mask.filter(ImageFilter.MaxFilter(weight * 2 + 1))
    fill = Image.new("RGB", (w, h))
    px = fill.load()
    for y in range(h):
        for x in range(0, w, 1):
            px[x, y] = grad(min(1, max(0, y / h * 0.92 + x / w * 0.08)))
    out = fill.convert("RGBA")
    out.putalpha(mask)
    return out.resize((width, round(H * width / W)), Image.LANCZOS)


def ground(n):
    img = Image.new("RGB", (n, n))
    px = img.load()
    for y in range(n):
        t = (y / n) ** 1.1
        base = tuple(round(GROUND_TOP[i] + (GROUND_BOT[i] - GROUND_TOP[i]) * t) for i in range(3))
        for x in range(n):
            dx, dy = (x - n * 0.5) / (n * 0.75), (y - n * 0.42) / (n * 0.6)
            g = max(0.0, 1 - math.sqrt(dx * dx + dy * dy)) ** 2 * 0.05   # the faintest warmth behind the name
            px[x, y] = tuple(round(base[i] + (60 - base[i]) * g * (1 if i < 2 else .5)) for i in range(3))
    return img


def icon(n=1024, share=0.62):
    g = ground(n).convert("RGBA")
    m = word(round(n * share), weight=3)   # hairlines must still hold at 60 px on the home screen
    g.alpha_composite(m, ((n - m.width) // 2, round(n * 0.5 - m.height / 2)))
    return g.convert("RGB")


if __name__ == "__main__":
    (HERE / "mav-wordmark.svg").write_text(svg(), encoding="utf-8")
    word(2400).save(HERE / "mav-wordmark.png")
    ic = icon(1024)
    ic.save(HERE / "mav-icon-1024.png")
    ic.save(HERE.parent / "MAV/Icon.png")
    fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    m = word(round(1024 * 0.46))          # inside the 66/108 safe zone
    fg.alpha_composite(m, ((1024 - m.width) // 2, (1024 - m.height) // 2))
    fg.save(HERE / "mav-android-fg.png")
    print("ok")
