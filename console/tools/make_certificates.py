"""Generate the SAMPLE Promise Ledger certificates (PNG + PDF) served by the console at
/assets/certificates/. They are clearly marked as sample documents: not statutory certificates.

    python mav-ios/console/tools/make_certificates.py      (needs Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "assets" / "certificates"
RES = HERE.parent.parent / "MAV" / "Sources" / "MAV" / "Resources"
FONTS = RES / "Fonts"
OUT.mkdir(parents=True, exist_ok=True)

W, H = 1240, 1754                      # A4 at 150 dpi
PAPER, INK, SOFT, LINE = (247, 243, 234), (34, 36, 28), (108, 104, 92), (205, 185, 157)

DISPLAY = str(FONTS / "CormorantGaramond-Light.ttf")
BODY = str(FONTS / "EBGaramond.ttf")


def font(path, size):
    return ImageFont.truetype(path, size)


CERTS = [
    # (community, promise id, slug, kind of document, title, place, item, statement, signed by, date)
    ("iris", "p4", "ac-commissioning", "Commissioning certificate", "Air-conditioning", "Tower 1 · Flat D",
     "Air-conditioning in every room",
     "All indoor and outdoor units in the living, dining, drawing, kitchen and bedrooms were installed, "
     "commissioned and tested for cooling performance, drainage and noise. Readings were within specification.",
     "MEP Lead", "21 Nov 2026"),
    ("iris", "p5", "spec-checklist", "Specification checklist", "Flooring and fittings", "Tower 1 · Flat D",
     "Specified flooring and fittings",
     "Flooring, sanitaryware, CP fittings, doors and hardware were checked room by room against the "
     "specification schedule, with brand and model numbers recorded. No deviations open.",
     "Handover Engineer", "21 Nov 2026"),
    ("iris", "p2", "floor-plate", "As-built certificate", "Typical floor plate", "Tower 1",
     "Four homes per floor",
     "The as-built survey of the typical floor confirms four homes per floor, as shown in the sanctioned plans "
     "and the brochure.",
     "Chief Architect", "30 Sep 2026"),
    ("iris", "p3", "snag-closure", "Snag closure report", "Arrival lobby", "Tower 1",
     "Double-height arrival lobby",
     "The double-height arrival lobby, concierge desk and lounge were inspected. All snags raised at "
     "inspection were closed and verified with photographs.",
     "Interiors Lead", "18 Oct 2026"),
    ("iris", "p1", "occupancy", "Occupancy certificate", "Sky Island level", "IRIS by Raghava",
     "Sky Island linking all three towers",
     "The Sky Island level, with its water garden, forest walk and social pods, is complete and fit for "
     "occupation, linking all three towers.",
     "Project Director", "12 Oct 2026"),
    ("iris", "p6", "dg-load-test", "Load-test report", "Diesel generator backup", "IRIS by Raghava",
     "100% power backup",
     "The DG sets were load-tested at full design load for homes and common areas, with automatic "
     "changeover verified within the specified time.",
     "Facility Head", "5 Nov 2026"),
    ("wave", "w3", "measurement", "Measurement sheet", "Carpet area", "Tower 3 · Residence 1904",
     "3 BHK, 1,660 sq ft carpet as sold",
     "The carpet area was measured at handover in the presence of the owner and matches the 1,660 sq ft "
     "stated in the agreement.",
     "Handover Engineer", "20 Nov 2026"),
    ("wave", "w1", "completion", "Completion certificate", "Sky Bridge", "Wave by Raghava",
     "Sky Bridge on the 19th floor",
     "The Sky Bridge on the 19th floor is complete, inspected and open to all residents, linking the towers.",
     "Project Director", "14 Oct 2026"),
    ("wave", "w2", "commissioning", "Commissioning report", "Rooftop pool and café", "Wave by Raghava",
     "Rooftop pool and café",
     "Filtration, heating, lighting and safety systems for the rooftop pool and deck were commissioned and "
     "tested. The poolside café is fitted out and handed over.",
     "MEP Lead", "2 Nov 2026"),
]


def wrap(draw, text, f, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=f) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def make(c):
    cid, pid, slug, doc, subject, place, item, statement, signer, date = c
    brand = "IRIS by Raghava" if cid == "iris" else "Wave by Raghava"
    im = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(im)
    # fine double border
    d.rectangle([48, 48, W - 49, H - 49], outline=LINE, width=3)
    d.rectangle([64, 64, W - 65, H - 65], outline=LINE, width=1)

    # SAMPLE watermark
    wm = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wm)
    wf = font(DISPLAY, 300)
    wd.text((W / 2, H / 2), "SAMPLE", font=wf, fill=(205, 185, 157, 46), anchor="mm")
    wm = wm.rotate(32, resample=Image.BICUBIC)
    im.paste(wm, (0, 0), wm)
    d = ImageDraw.Draw(im)

    over = font(BODY, 22)
    d.text((W / 2, 140), "SAMPLE DOCUMENT  ·  FOR DEMONSTRATION ONLY", font=over, fill=(150, 112, 70), anchor="mm")
    logo = RES / ("iris-logo-copper.png" if cid == "iris" else "wave-logo-gold.png")
    y = 190
    if logo.exists():
        lg = Image.open(logo).convert("RGBA")
        lg.thumbnail((360, 120))
        if cid == "wave":   # the gold Wave mark is light; sit it on a small dark plate so it reads on paper
            plate = Image.new("RGBA", (lg.width + 48, lg.height + 28), (15, 36, 44, 255))
            plate.paste(lg, (24, 14), lg)
            lg = plate
        im.paste(lg, (int(W / 2 - lg.width / 2), y), lg)
        y += lg.height + 40
    else:
        d.text((W / 2, y + 30), brand, font=font(DISPLAY, 48), fill=INK, anchor="mm")
        y += 100

    d.text((W / 2, y + 40), doc, font=font(DISPLAY, 76), fill=INK, anchor="mm")
    d.text((W / 2, y + 112), subject, font=font(BODY, 34), fill=SOFT, anchor="mm")
    y += 180
    d.line([(W / 2 - 60, y), (W / 2 + 60, y)], fill=LINE, width=2)
    y += 50

    lab, val = font(BODY, 22), font(BODY, 32)
    ref = f"SAMPLE-{cid.upper()}-{pid.upper()}-2026"
    rows = [("PROJECT", brand), ("LOCATION", place), ("COMMITMENT", item), ("REFERENCE", ref),
            ("DATE OF ISSUE", date), ("RESULT", "Delivered as promised")]
    x0, x1 = 170, 470
    for k, v in rows:
        d.text((x0, y + 6), k, font=lab, fill=SOFT)
        for i, ln in enumerate(wrap(d, v, val, W - x1 - 170)):
            d.text((x1, y + i * 42), ln, font=val, fill=INK)
        y += 42 * max(1, len(wrap(d, v, val, W - x1 - 170))) + 26
        d.line([(x0, y - 14), (W - 170, y - 14)], fill=(226, 218, 202), width=1)
    y += 30
    bf = font(BODY, 30)
    for ln in wrap(d, statement, bf, W - 340):
        d.text((170, y), ln, font=bf, fill=INK)
        y += 46

    # sign-off block
    y = max(y + 70, 1360)
    d.line([(170, y), (560, y)], fill=INK, width=1)
    d.text((170, y + 14), f"Signed off by: {signer}", font=font(BODY, 28), fill=INK)
    d.text((170, y + 54), f"for {brand}  ·  {date}", font=font(BODY, 24), fill=SOFT)
    # seal
    cx, cy, r = W - 300, y + 10, 92
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=LINE, width=3)
    d.ellipse([cx - r + 12, cy - r + 12, cx + r - 12, cy + r - 12], outline=LINE, width=1)
    d.text((cx, cy - 14), "SAMPLE", font=font(BODY, 26), fill=(150, 112, 70), anchor="mm")
    d.text((cx, cy + 20), "MAV POC", font=font(BODY, 20), fill=SOFT, anchor="mm")

    foot = font(BODY, 21)
    d.text((W / 2, H - 130), "Sample evidence prepared for the MAV proof of concept. Not a statutory certificate.",
           font=foot, fill=SOFT, anchor="mm")
    d.text((W / 2, H - 98), "No real resident or project record is shown.", font=foot, fill=SOFT, anchor="mm")

    name = f"{cid}-{pid}-{slug}"
    im.save(OUT / f"{name}.png", optimize=True)
    im.save(OUT / f"{name}.pdf", "PDF", resolution=150.0)
    return name


if __name__ == "__main__":
    for c in CERTS:
        print("wrote", make(c))
