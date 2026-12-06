"""MAV mark — 'Threshold Light': a hairline champagne arch with MAV set low inside it.
Renders: mav-icon-1024.png (iOS, full bleed), mav-android-fg.png (adaptive foreground, transparent,
mark inside the safe zone), mav-mark.png (transparent, for the launch loader), mav-sheet.png (presentation)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math

HERE = Path(__file__).resolve().parent
FONT = HERE.parent / "MAV/Sources/MAV/Resources/Fonts/CormorantGaramond-Light.ttf"
CHAMP = (205, 185, 157)
IVORY = (239, 233, 218)
SS = 4  # supersampling

def lerp(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

def ground(n):
    """Deep olive night, darker at the base, a faint warm lamp at the upper right shoulder."""
    img = Image.new("RGB", (n, n))
    px = img.load()
    top, bot = (0x1C, 0x23, 0x17), (0x0B, 0x10, 0x09)
    lamp = (0x6A, 0x62, 0x3E)
    for y in range(n):
        base = lerp(top, bot, (y / n) ** 1.15)
        for x in range(n):
            dx, dy = (x - n * 0.80) / (n * 0.70), (y - n * 0.12) / (n * 0.55)
            g = max(0.0, 1 - math.sqrt(dx * dx + dy * dy)) ** 2 * 0.42
            px[x, y] = lerp(base, lamp, g)
    return img

def mark(n, scale=1.0, color=CHAMP, cy=0.47):
    """The arch and the name, drawn at n px (transparent RGBA). scale = mark height as share of n."""
    N = n * SS
    im = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    h = N * 0.60 * scale          # arch height
    w = h * 0.50                  # arch width: tall, calm opening (a doorway, not a tablet)
    cx, top = N / 2, N * cy - h / 2
    stroke = max(SS, N * 0.0105)  # hairline, but holds on a home screen
    r = w / 2
    # the arch: a semicircle on two verticals, drawn as one continuous line
    pts = []
    for i in range(181):
        a = math.pi + math.pi * i / 180
        pts.append((cx + r * math.cos(a), top + r + r * math.sin(a)))
    left = [(cx - r, top + h), (cx - r, top + r)]
    right = [(cx + r, top + r), (cx + r, top + h)]
    d.line(left + pts + right, fill=color + (255,), width=round(stroke), joint="curve")
    # the threshold: a short sill under the opening
    sill = w * 0.30
    d.line([(cx - r - sill * 0.55, top + h), (cx + r + sill * 0.55, top + h)], fill=color + (255,), width=round(stroke))
    # the name, set low in the opening like a name cut into a threshold stone
    size = h * 0.150
    f = ImageFont.truetype(str(FONT), round(size))
    track = size * 0.20
    letters = "MAV"
    widths = [d.textlength(c, font=f) for c in letters]
    total = sum(widths) + track * (len(letters) - 1)
    x = cx - total / 2
    asc = f.getbbox("M")
    baseline_y = top + h * 0.74
    for c, cw in zip(letters, widths):
        d.text((x, baseline_y - asc[3]), c, font=f, fill=color + (255,))
        x += cw + track
    return im.resize((n, n), Image.LANCZOS)

def icon(n=1024):
    g = ground(n).convert("RGBA")
    m = mark(n, scale=1.0)
    glow = m.filter(ImageFilter.GaussianBlur(n * 0.012))
    glow.putalpha(glow.getchannel("A").point(lambda a: a * 0.35))
    g.alpha_composite(glow); g.alpha_composite(m)
    return g.convert("RGB")

if __name__ == "__main__":
    icon(1024).save(HERE / "mav-icon-1024.png")
    # Android adaptive foreground: 108dp canvas, safe zone 66dp -> mark at ~0.62 of the 1024 canvas
    mark(1024, scale=0.62, cy=0.5).save(HERE / "mav-android-fg.png")
    mark(1024, scale=1.0, color=CHAMP, cy=0.5).save(HERE / "mav-mark.png")
    # presentation sheet
    S = 1600
    sheet = ground(S).convert("RGBA")
    ic = icon(560)
    mask = Image.new("L", (560, 560), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, 559, 559), 126, fill=255)
    sheet.paste(ic, (220, 520), mask)
    for i, sz in enumerate([180, 120, 60]):
        small = icon(sz); mk = Image.new("L", (sz, sz), 0); ImageDraw.Draw(mk).rounded_rectangle((0, 0, sz - 1, sz - 1), sz * 0.225, fill=255)
        sheet.paste(small, (1000 + [0, 220, 380][i], 700 - sz // 2 + 100), mk)
    dd = ImageDraw.Draw(sheet); f = ImageFont.truetype(str(FONT), 30)
    dd.text((220, 1180), "THRESHOLD LIGHT   ·   MAV", font=f, fill=CHAMP + (200,))
    sheet.convert("RGB").save(HERE / "mav-sheet.png")
    print("ok")
