"""
Generate 3d/plans/iris_t1_flatD.json from the official IRIS Tower 1 typical-floor plan
(research/plans/iris/iris-tower1-floor-plan.png, flat D, 6605 Sft, bottom-left).

Method
- The plan image is to scale: least-squares over 25 printed room dimensions gives
  26.3 px/m on both axes (x: 26.32, y: 26.23). Room rectangles below are the inner faces
  read off the image at 3x zoom (±1 px ≈ ±4 cm), in image pixels.
- Each room is checked against its printed size; the script prints the comparison.
- Walls are not drawn by hand: every gap between rooms becomes wall, exterior walls are
  0.23 m, interior gaps are normalised to at least 0.115 m. Doors/windows are cut from the
  plan's door arcs and window breaks.
ASSUMED (not printed on the plan): floor-to-ceiling 3.0 m, door head 2.4 m (main) / 2.1 m,
sill heights, glazing heights, wall thickness 230/115 mm, balcony glass balustrade 1.1 m.
"""
import json, math, os
import numpy as np

PX_PER_M = 26.3
X0, Y0 = 150.0, 1350.0          # image origin of the flat (west, south)
H = 3.0
EXT_T, INT_T = 0.23, 0.115
RES = 0.025                     # raster cell (m)

def mx(px): return (px - X0) / PX_PER_M
def my(py): return (Y0 - py) / PX_PER_M          # image y grows down; plan y grows up (north-ish)

def ft(s):
    """5'7\" -> metres"""
    f, i = s.replace('"', '').split("'")
    return (int(f) * 12 + (int(i) if i else 0)) * 0.0254

# name, label, (x0, x1, y_top, y_bottom) px, floor material, printed "A x B" or None
ROOMS = [
    ("drawing",  "Drawing",        (197, 350, 886, 1020), "floor_marble_ivory", ("15'11\"", "18'10\"")),
    ("tv",       "TV lounge",      (353, 476, 888, 1019), "floor_marble_ivory", ("15'11\"", "15'0\"")),
    ("toilet4",  "Toilet",         (479, 530, 889, 972),  "floor_marble_bath",   ("10'0\"", "6'8\"")),
    ("powder",   "Powder room",    (479, 530, 975, 1019), "floor_marble",   ("5'7\"", "6'8\"")),
    ("bed4",     "Bedroom 4",      (535, 664, 889, 1019), "floor_marble_ivory",   ("16'1\"", "16'0\"")),
    ("wetk",     "Wet kitchen",    (669, 772, 889, 946),  "floor_wetk",   ("7'5\"", "13'1\"")),
    ("kitchen",  "Kitchen",        (669, 772, 949, 1062), "floor_marble_crema", ("13'8\"", "13'0\"")),
    ("utility",  "Utility",        (775, 829, 889, 996),  "floor_utility",   ("13'3\"", "6'6\"")),
    ("maid",     "Maid room",      (775, 829, 999, 1071), "floor_tile_matte",   ("8'11\"", "6'6\"")),
    ("maidtoi",  "Maid toilet",    (775, 829, 1074, 1105),"floor_tile",   ("4'0\"", "6'6\"")),
    ("pooja",    "Pooja",          (665, 709, 1065, 1105),"floor_marble_pooja", ("4'11\"", "5'9\"")),
    ("store",    "Store",          (712, 772, 1065, 1105),"floor_utility",   ("4'11\"", "7'2\"")),
    ("living",   "Living",         (263, 536, 1022, 1166),"floor_marble_ivory", ("17'11\"", "34'1\"")),
    ("dining",   "Dining",         (536, 662, 1022, 1231),"floor_marble_ivory", ("26'0\"", "16'0\"")),
    ("mcloset",  "Closet",         (665, 751, 1108, 1182),"floor_wood",   ("8'11\"", "10'0\"")),
    ("mtoilet",  "Master toilet",  (753, 829, 1108, 1182),"floor_wood",   ("8'11\"", "8'11\"")),
    ("mbed",     "Master bedroom", (665, 829, 1185, 1300),"floor_wood",   ("14'0\"", "20'2\"")),
    ("bed3",     "Bedroom 3",      (198, 303, 1169, 1300),"floor_marble_ivory",   ("15'11\"", "13'0\"")),
    ("closet3",  "Closet",         (307, 367, 1169, 1227),"floor_marble_ivory",   ("7'7\"", "7'0\"")),
    ("toilet3",  "Toilet",         (307, 367, 1230, 1300),"floor_marble_bath",   ("8'0\"", "7'0\"")),
    ("closet2",  "Closet",         (370, 427, 1169, 1227),"floor_marble_ivory",   ("6'11\"", "7'0\"")),
    ("toilet2",  "Toilet",         (370, 427, 1230, 1300),"floor_marble_bath",   ("8'0\"", "7'0\"")),
    ("bed2",     "Bedroom 2",      (430, 533, 1169, 1300),"floor_marble_ivory",   ("15'3\"", "13'1\"")),
]
OUTDOOR = [
    ("sitout_w", "Sitout",   (153, 260, 1022, 1166), ("17'3\"", "12'11\"")),
    ("balc_w1",  "Balcony",  (153, 194, 886, 1019),  None),
    ("balc_w2",  "Balcony",  (153, 194, 1169, 1300), None),
    ("balc_s1",  "Balcony",  (153, 303, 1303, 1345), None),
    ("balc_s2",  "Balcony",  (430, 533, 1303, 1345), None),
    ("sitout_s", "Sitout",   (536, 662, 1234, 1345), ("13'5\"", "14'8\"")),
    ("balc_m",   "Balcony",  (665, 829, 1303, 1345), None),
]
OPEN_JOINS = {("living", "dining")}      # one continuous hall, no wall

# Openings: (id, centre px (x, y), width m, kind, wall axis 'x' (wall runs E-W) / 'y' (N-S), extra)
# kind: door (leaf), opening (no leaf), slider (full-height glazing), window, vent
OPENINGS = [
    ("main_door",   (330, 885),  1.20, "door",    "x", {"head": 2.4, "hinge": "left"}),
    ("tv_open",     (351, 955),  1.60, "opening", "y", {"head": 2.4}),
    ("foyer_open",  (329, 1021), 1.40, "opening", "x", {"head": 2.4}),
    ("powder_door", (505, 1020), 0.80, "door",    "x", {}),
    ("toilet4_door",(532, 930),  0.75, "door",    "y", {}),
    ("bed4_door",   (558, 1020), 0.90, "door",    "x", {}),
    ("kitchen_open",(666, 1040), 1.40, "opening", "y", {"head": 2.4}),
    ("wetk_door",   (700, 948),  0.90, "door",    "x", {}),
    ("utility_door",(773, 925),  0.90, "door",    "y", {}),
    ("maid_door",   (797, 997),  0.75, "door",    "x", {}),
    ("maidtoi_door",(800, 1072), 0.70, "door",    "x", {}),
    ("pooja_door",  (687, 1063), 0.75, "door",    "x", {}),
    ("store_door",  (742, 1063), 0.75, "door",    "x", {}),
    ("mbed_door",   (663, 1205), 0.90, "door",    "y", {}),
    ("mcloset_open",(708, 1183), 1.00, "opening", "x", {}),
    ("mtoilet_door",(752, 1150), 0.75, "door",    "y", {}),
    ("bed3_door",   (284, 1167), 0.90, "door",    "x", {}),
    ("closet3_open",(305, 1198), 0.80, "opening", "y", {}),
    ("toilet3_door",(337, 1228), 0.70, "door",    "x", {}),
    ("bed2_door",   (534, 1198), 0.90, "door",    "y", {}),
    ("closet2_open",(428, 1198), 0.80, "opening", "y", {}),
    ("toilet2_door",(398, 1228), 0.70, "door",    "x", {}),
    # glazing to sitouts and balconies
    ("living_slider",(261, 1094), 4.70, "slider", "y", {}),
    ("dining_slider",(599, 1232), 4.40, "slider", "x", {}),
    ("mbed_slider",  (712, 1301), 1.80, "slider", "x", {}),
    ("drawing_slider",(196, 953), 4.20, "slider", "y", {}),
    ("bed3_slider",  (253, 1301), 2.20, "slider", "x", {}),
    ("bed3_window",  (196, 1200), 1.20, "window", "y", {"sill": 0.9}),
    ("bed2_window",  (479, 1301), 2.60, "window", "x", {"sill": 0.6}),
    ("bed4_window",  (600, 887),  2.40, "window", "x", {"sill": 0.9}),
    ("tv_window",    (415, 887),  1.80, "window", "x", {"sill": 0.9}),
    ("kitchen_window",(725, 887), 1.50, "window", "x", {"sill": 1.05}),
    ("utility_window",(831, 942), 2.80, "window", "y", {"sill": 0.9}),
    ("maid_window",  (831, 1035), 1.00, "window", "y", {"sill": 1.2}),
    ("mbed_window",  (831, 1242), 2.00, "window", "y", {"sill": 0.6}),
    ("toilet4_vent", (505, 887),  0.60, "vent",   "x", {}),
    ("mtoilet_vent", (831, 1145), 0.60, "vent",   "y", {}),
    ("toilet3_vent", (337, 1301), 0.60, "vent",   "x", {}),
    ("toilet2_vent", (398, 1301), 0.60, "vent",   "x", {}),
]
KIND_Z = {"door": (0.0, 2.1), "opening": (0.0, 2.4), "slider": (0.0, 2.7),
          "window": (0.9, 2.4), "vent": (1.8, 2.4)}


def rect_m(r):
    x0, x1, yt, yb = r
    return [mx(x0), my(yb), mx(x1), my(yt)]          # [xmin, ymin, xmax, ymax]


def normalise(rects, kinds):
    """Push facing edges apart so interior walls are ≥ INT_T and indoor/outdoor walls are EXT_T."""
    ids = list(rects)
    for _ in range(3):
        for i, a in enumerate(ids):
            for b in ids[i + 1:]:
                if (a, b) in OPEN_JOINS or (b, a) in OPEN_JOINS:
                    continue
                A, B = rects[a], rects[b]
                target = EXT_T if (kinds[a] == "out") != (kinds[b] == "out") else INT_T
                if kinds[a] == "out" and kinds[b] == "out":
                    continue
                for ax in (0, 1):  # 0: x-gap, 1: y-gap
                    lo, hi = (0, 2) if ax == 0 else (1, 3)
                    olo, ohi = (1, 3) if ax == 0 else (0, 2)
                    overlap = min(A[ohi], B[ohi]) - max(A[olo], B[olo])
                    if overlap <= 0.05:
                        continue
                    for P, Q in ((A, B), (B, A)):
                        gap = Q[lo] - P[hi]
                        if -0.02 < gap < target - 0.005 and gap < 0.4:
                            d = (target - gap) / 2
                            P[hi] -= d
                            Q[lo] += d


def main():
    rects, kinds, meta = {}, {}, {}
    for rid, label, r, floor, printed in ROOMS:
        rects[rid] = rect_m(r); kinds[rid] = "in"; meta[rid] = (label, floor, printed)
    for rid, label, r, printed in OUTDOOR:
        rects[rid] = rect_m(r); kinds[rid] = "out"; meta[rid] = (label, "floor_deck", printed)
    # snap the hall seam exactly
    rects["living"][2] = rects["dining"][0]
    normalise(rects, kinds)

    # ---- dimension check against printed sizes
    report = []
    for rid, (label, floor, printed) in meta.items():
        x0, y0, x1, y1 = rects[rid]
        w, d = x1 - x0, y1 - y0
        if printed:
            a, b = ft(printed[0]), ft(printed[1])
            # printed order is not consistent with orientation; match best pairing
            e1 = abs(w - a) + abs(d - b); e2 = abs(w - b) + abs(d - a)
            pa, pb = (a, b) if e1 <= e2 else (b, a)
            report.append((rid, label, round(w, 2), round(d, 2), round(pa, 2), round(pb, 2),
                           round(max(abs(w - pa), abs(d - pb)), 2)))
    print(f"{'room':10} {'label':15} {'model WxD':>12} {'printed':>12} {'max err m':>9}")
    for r in report:
        print(f"{r[0]:10} {r[1]:15} {r[2]:5.2f}x{r[3]:<5.2f}  {r[4]:5.2f}x{r[5]:<5.2f}  {r[6]:7.2f}")

    # ---- raster walls
    allx = [v for r in rects.values() for v in (r[0], r[2])]
    ally = [v for r in rects.values() for v in (r[1], r[3])]
    gx0, gy0 = min(allx) - 0.5, min(ally) - 0.5
    nx = int((max(allx) + 0.5 - gx0) / RES); ny = int((max(ally) + 0.5 - gy0) / RES)
    indoor = np.zeros((ny, nx), bool); outdoor = np.zeros((ny, nx), bool)
    def cells(r):
        i0 = int(round((r[0] - gx0) / RES)); i1 = int(round((r[2] - gx0) / RES))
        j0 = int(round((r[1] - gy0) / RES)); j1 = int(round((r[3] - gy0) / RES))
        return slice(j0, j1), slice(i0, i1)
    for rid, r in rects.items():
        (outdoor if kinds[rid] == "out" else indoor)[cells(r)] = True
    # walls: within EXT_T of indoor space, not inside any room or outdoor area
    k = int(round(EXT_T / RES))
    dil = indoor.copy()
    for dj in range(-k, k + 1):
        for di in range(-k, k + 1):
            if di * di + dj * dj <= k * k + k:
                dil |= np.roll(np.roll(indoor, dj, 0), di, 1)
    wall = dil & ~indoor & ~outdoor

    # per-cell solid z-intervals; openings cut them
    zcut = {}  # (j, i) -> (z0, z1) removed
    openings_out = []
    for oid, (cx, cy), w, kind, axis, extra in OPENINGS:
        z0, z1 = KIND_Z[kind]
        z0 = extra.get("sill", z0); z1 = extra.get("head", z1)
        X, Y = mx(cx), my(cy)
        half = w / 2
        if axis == "x":
            r = [X - half, Y - 0.25, X + half, Y + 0.25]
        else:
            r = [X - 0.25, Y - half, X + 0.25, Y + half]
        sj, si = cells(r)
        sub = wall[sj, si]
        jj, ii = np.nonzero(sub)
        if len(jj) == 0:
            print("WARN opening not on a wall:", oid)
            continue
        for j, i in zip(jj + sj.start, ii + si.start):
            zcut[(j, i)] = (z0, z1)
        # actual wall extent at this opening (for frames / glass / leaf placement)
        wj = jj + sj.start; wi = ii + si.start
        ex = [gx0 + wi.min() * RES, gy0 + wj.min() * RES, gx0 + (wi.max() + 1) * RES, gy0 + (wj.max() + 1) * RES]
        openings_out.append({"id": oid, "kind": kind, "axis": axis, "rect": [round(v, 4) for v in ex],
                             "z0": z0, "z1": z1, **{k2: v for k2, v in extra.items() if k2 not in ("sill", "head")}})

    # greedy-merge wall cells with identical z-signature into boxes
    sig = {}
    jj, ii = np.nonzero(wall)
    for j, i in zip(jj, ii):
        c = zcut.get((j, i))
        sig[(j, i)] = c
    used = np.zeros_like(wall)
    boxes = []
    for j in range(ny):
        i = 0
        while i < nx:
            if not wall[j, i] or used[j, i]:
                i += 1; continue
            s = sig[(j, i)]
            i2 = i
            while i2 + 1 < nx and wall[j, i2 + 1] and not used[j, i2 + 1] and sig.get((j, i2 + 1)) == s:
                i2 += 1
            j2 = j
            while j2 + 1 < ny and all(wall[j2 + 1, t] and not used[j2 + 1, t] and sig.get((j2 + 1, t)) == s for t in range(i, i2 + 1)):
                j2 += 1
            used[j:j2 + 1, i:i2 + 1] = True
            x0b, y0b = gx0 + i * RES, gy0 + j * RES
            x1b, y1b = gx0 + (i2 + 1) * RES, gy0 + (j2 + 1) * RES
            spans = [(0.0, H)] if s is None else [(0.0, s[0]), (s[1], H)]
            for z0, z1 in spans:
                if z1 - z0 > 0.001:
                    boxes.append([round(x0b, 4), round(y0b, 4), round(z0, 3), round(x1b, 4), round(y1b, 4), round(z1, 3)])
            i = i2 + 1

    # balustrades: outdoor cells bordering void (not wall/indoor/outdoor)
    void = ~(indoor | outdoor | wall)
    rail = outdoor & (np.roll(void, 1, 0) | np.roll(void, -1, 0) | np.roll(void, 1, 1) | np.roll(void, -1, 1))
    rails = []
    jj, ii = np.nonzero(rail)
    usedr = set()
    for j, i in zip(jj, ii):
        if (j, i) in usedr: continue
        i2 = i
        while rail[j, i2 + 1] and (j, i2 + 1) not in usedr: i2 += 1
        j2 = j
        if i2 == i:
            while rail[j2 + 1, i] and (j2 + 1, i) not in usedr: j2 += 1
        for a in range(j, j2 + 1):
            for b in range(i, i2 + 1): usedr.add((a, b))
        rails.append([round(gx0 + i * RES, 4), round(gy0 + j * RES, 4), round(gx0 + (i2 + 1) * RES, 4), round(gy0 + (j2 + 1) * RES, 4)])

    rooms_out = []
    for rid, r in rects.items():
        x0, y0, x1, y1 = r
        rooms_out.append({"id": rid, "name": meta[rid][0], "kind": kinds[rid], "floor": meta[rid][1],
                          "poly": [[round(x0, 4), round(y0, 4)], [round(x1, 4), round(y0, 4)],
                                   [round(x1, 4), round(y1, 4)], [round(x0, 4), round(y1, 4)]]})
    plan = {
        "name": "IRIS Tower 1 · Flat D · 6605 Sft",
        "source": "irisbyraghava.world typical floor plan, Tower 1 (to scale, 26.3 px/m)",
        "assumptions": ["floor-to-ceiling 3.0 m", "wall thickness 230 mm exterior / 115 mm interior",
                        "door head 2.1 m (main 2.4 m)", "sill heights", "balustrade 1.1 m glass"],
        "include": ["iris_t1_flatD_furnish.json"],
        "wall_height": H, "wall_boxes": boxes, "openings": openings_out, "railings": rails,
        "rooms": rooms_out, "dimension_check": report,
    }
    out = os.path.join(os.path.dirname(__file__), "..", "plans", "iris_t1_flatD_shell.json")
    json.dump(plan, open(out, "w"), indent=1)
    print("wall boxes", len(boxes), "openings", len(openings_out), "rails", len(rails), "->", os.path.normpath(out))


if __name__ == "__main__":
    main()
