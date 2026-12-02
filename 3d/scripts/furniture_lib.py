"""
MAV parametric furniture & fittings library (Blender 5.x, headless bpy/bmesh).

    import furniture_lib as FL
    ob = FL.build("bed", {"size": "king"}, {"frame": mat_walnut, "bedding": mat_linen})

Conventions (every kind):
  * returns ONE mesh object (several material slots, one per role), linked to
    bpy.context.scene.collection unless build(..., collection=coll) is given;
  * origin = floor centre of the footprint (z = 0 is the finished floor, even for
    wall-hung / ceiling items, which are built at their real mounting height);
  * front faces -Y, back (wall side) is +Y, z up, metres;
  * UVs are box-projected in metres (1 UV unit = 1 m) so a texture whose physical
    size is S metres tiles correctly with a Mapping scale of 1/S;
  * custom split normals: bevelled hard-surface parts use area-weighted normals
    (crisp flats, soft bevel highlights), cushions / cloth are fully smooth;
  * `mats` maps role -> bpy.types.Material; a missing role gets a sensible
    Principled fallback (see _FALLBACK), some roles fall back to a related role
    first (see _ALIAS, e.g. "profile" -> "chrome").
  * every kind accepts width / depth / height params (see KINDS / README in
    assets/ASSETS.md for what they mean per kind).
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix

PI = math.pi

# ------------------------------------------------------------------ materials

# role: (sRGB colour, roughness, metallic, extras)
_FALLBACK = {
    "frame": ((0.36, 0.25, 0.17), 0.45, 0.0, {}),
    "headboard": ((0.74, 0.69, 0.62), 0.85, 0.0, {}),
    "mattress": ((0.93, 0.92, 0.89), 0.8, 0.0, {}),
    "bedding": ((0.95, 0.94, 0.91), 0.85, 0.0, {}),
    "pillow": ((0.96, 0.95, 0.93), 0.85, 0.0, {}),
    "throw": ((0.55, 0.45, 0.36), 0.9, 0.0, {}),
    "wood": ((0.40, 0.28, 0.18), 0.45, 0.0, {}),
    "front": ((0.90, 0.89, 0.86), 0.5, 0.0, {}),
    "metal": ((0.78, 0.64, 0.42), 0.3, 1.0, {}),          # brushed brass
    "carcass": ((0.86, 0.85, 0.82), 0.6, 0.0, {}),
    "door": ((0.80, 0.75, 0.68), 0.5, 0.0, {}),
    "handle": ((0.10, 0.10, 0.10), 0.35, 1.0, {}),
    "upholstery": ((0.82, 0.78, 0.72), 0.9, 0.0, {}),
    "legs": ((0.07, 0.07, 0.07), 0.4, 1.0, {}),
    "top": ((0.92, 0.91, 0.89), 0.2, 0.0, {}),
    "base": ((0.12, 0.11, 0.10), 0.45, 0.0, {}),
    "rug": ((0.62, 0.58, 0.52), 0.95, 0.0, {}),
    "shade": ((0.93, 0.90, 0.84), 0.85, 0.0, {}),
    "screen": ((0.008, 0.008, 0.010), 0.06, 0.0, {"coat": 1.0}),
    "fabric": ((0.91, 0.89, 0.85), 0.9, 0.0, {}),
    "track": ((0.85, 0.85, 0.85), 0.35, 1.0, {}),
    "cabinet": ((0.80, 0.80, 0.77), 0.55, 0.0, {}),
    "worktop": ((0.93, 0.92, 0.90), 0.2, 0.0, {}),
    "glass_black": ((0.01, 0.01, 0.012), 0.04, 0.0, {"coat": 1.0}),
    "cast_iron": ((0.04, 0.04, 0.04), 0.6, 0.6, {}),
    "ceramic": ((0.95, 0.95, 0.94), 0.12, 0.0, {"coat": 0.6}),
    "glass": ((0.92, 0.96, 0.96), 0.02, 0.0, {"transmission": 1.0, "alpha": 0.3}),
    "chrome": ((0.92, 0.92, 0.92), 0.08, 1.0, {}),
    "profile": ((0.05, 0.05, 0.05), 0.4, 1.0, {}),
    "mirror": ((0.97, 0.97, 0.97), 0.01, 1.0, {}),
    "trim": ((0.95, 0.95, 0.95), 0.4, 0.0, {}),
    "lens": ((1.0, 0.97, 0.9), 0.3, 0.0, {"emission": 4.0}),
    "diffuser": ((1.0, 0.97, 0.9), 0.3, 0.0, {"emission": 4.0}),
    "shell": ((0.06, 0.06, 0.06), 0.5, 0.0, {}),
}
# a missing role first tries these roles in `mats` before using a fallback
_ALIAS = {
    # every extra role resolves to one of the plan's style roles when that role is in `mats`
    "profile": ["handle", "chrome"], "track": ["metal"], "cast_iron": ["handle"], "front": ["door", "wood"],
    "seat": ["ceramic"], "shell": ["metal"], "trim": ["metal"], "pillow_front": ["pillow"],
    "lens": ["shade"], "diffuser": ["shade"], "book_a": ["wood"], "book_b": ["fabric"], "book_c": ["throw"],
    "top": ["worktop"], "screen": ["glass_black"], "glass_black": ["screen"],
}


def _srgb(c):
    return tuple(v ** 2.2 for v in c)


def fallback_material(role):
    name = "FL_" + role
    m = bpy.data.materials.get(name)
    if m:
        return m
    col, rough, metal, ex = _FALLBACK.get(role, ((0.8, 0.8, 0.8), 0.6, 0.0, {}))
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF") or nt.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (*_srgb(col), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if ex.get("coat"):
        b.inputs["Coat Weight"].default_value = ex["coat"]
        b.inputs["Coat Roughness"].default_value = 0.03
    if ex.get("transmission"):
        b.inputs["Transmission Weight"].default_value = ex["transmission"]
        b.inputs["IOR"].default_value = 1.5
        b.inputs["Alpha"].default_value = ex.get("alpha", 1.0)
    if ex.get("emission"):
        b.inputs["Emission Color"].default_value = (*_srgb(col), 1)
        b.inputs["Emission Strength"].default_value = ex["emission"]
    m.diffuse_color = (*_srgb(col), 1)
    return m


def _resolve(mats, role):
    if mats.get(role) is not None:
        return mats[role]
    for a in _ALIAS.get(role, []):
        if mats.get(a) is not None:
            return mats[a]
    return fallback_material(role)


# ------------------------------------------------------------------ geometry core

GR = {None: -1, "x": 0, "y": 1, "z": 2}
NM_SMOOTH, NM_HARD, NM_FLAT = 0, 1, 2


def T(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


def _lin(a, b, n):
    n = max(1, int(n))
    return [a + (b - a) * i / n for i in range(n + 1)]


def _cat(*lists):
    out = []
    for L in lists:
        for v in L:
            if not out or abs(v - out[-1]) > 1e-7:
                out.append(v)
    return out


def _flood(seeds):
    seen = set()
    stack = [f for f in seeds if f.is_valid]
    while stack:
        f = stack.pop()
        if f in seen:
            continue
        seen.add(f)
        for e in f.edges:
            for g in e.link_faces:
                if g not in seen:
                    stack.append(g)
    return list(seen)


def _axis_coords(h, r, seg, sub):
    inner = h - r
    tail = [inner + r * math.tan(math.radians(45.0 * k / seg)) for k in range(seg + 1)]
    mid = [-inner + 2 * inner * i / (sub + 1) for i in range(1, sub + 1)]
    return [-t for t in reversed(tail)] + mid + tail


class _B:
    """Accumulates every part of one piece in a single bmesh."""

    def __init__(self, mats, seed=0):
        self.bm = bmesh.new()
        self.L_nm = self.bm.faces.layers.int.new("nm")
        self.L_gr = self.bm.faces.layers.int.new("gr")
        self.mats = mats or {}
        self.roles = []
        self.rng = random.Random(seed)

    # -- bookkeeping
    def _ri(self, role):
        if role not in self.roles:
            self.roles.append(role)
        return self.roles.index(role)

    def tag(self, faces, role, nm=NM_HARD, grain=None):
        mi = self._ri(role)
        g = GR[grain]
        for f in faces:
            f.material_index = mi
            f[self.L_nm] = nm
            f[self.L_gr] = g
            f.smooth = True
        return faces

    def xform(self, faces, M):
        if M is None:
            return faces
        vs = list({v for f in faces for v in f.verts})
        bmesh.ops.transform(self.bm, matrix=M, verts=vs)
        return faces

    # -- primitives
    def box(self, x0, y0, z0, x1, y1, z1, role, r=0.002, seg=2, bevel=None, grain=None, M=None, nm=NM_HARD):
        """Axis-aligned box with bevelled edges. bevel = [(selector, offset, segments), ...] applied in
        order; selector in all|x|y|z (edges parallel to axis)|top|bottom|front|back|left|right."""
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        z0, z1 = min(z0, z1), max(z0, z1)
        bm = self.bm
        vs = [bm.verts.new(c) for c in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                                        (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
        faces = [bm.faces.new([vs[i] for i in f]) for f in
                 [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]]
        ops = bevel if bevel is not None else ([("all", r, seg)] if r and r > 0 else [])
        lim = 0.49 * min(x1 - x0, y1 - y0, z1 - z0)
        b = (x0, y0, z0, x1, y1, z1)
        for sel, rr, sg in ops:
            if sel in ("x", "y", "z"):
                ax = "xyz".index(sel)
                dims = [x1 - x0, y1 - y0, z1 - z0]
                dims.pop(ax)
                rr = min(rr, 0.49 * min(dims))
            else:
                rr = min(rr, lim)
            if rr < 2e-5:
                continue
            edges = self._sel_edges(faces, sel, b)
            if not edges:
                continue
            res = bmesh.ops.bevel(bm, geom=edges, offset=rr, offset_type="OFFSET", profile_type="SUPERELLIPSE",
                                  segments=max(1, sg), profile=0.5, affect="EDGES", clamp_overlap=True)
            faces = _flood([f for f in faces if f.is_valid] + list(res["faces"]))
        self.tag(faces, role, nm, grain)
        return self.xform(faces, M)

    @staticmethod
    def _sel_edges(faces, sel, b):
        x0, y0, z0, x1, y1, z1 = b
        eps = 1e-6
        edges = {e for f in faces for e in f.edges}
        if sel == "all":
            return list(edges)
        if sel in ("x", "y", "z"):
            ax = "xyz".index(sel)
            out = []
            for e in edges:
                d = e.verts[1].co - e.verts[0].co
                if d.length > 0 and abs(d[ax]) > 0.999 * d.length:
                    out.append(e)
            return out
        test = {
            "top": lambda c: c.z > z1 - eps, "bottom": lambda c: c.z < z0 + eps,
            "front": lambda c: c.y < y0 + eps, "back": lambda c: c.y > y1 - eps,
            "left": lambda c: c.x < x0 + eps, "right": lambda c: c.x > x1 - eps,
        }[sel]
        return [e for e in edges if test(e.verts[0].co) and test(e.verts[1].co)]

    def soft(self, w, d, h, role, r=0.03, seg=3, sub=(4, 4, 2), bulge=(0, 0, 0, 0), M=None,
             noise=0.0, dent=0.0, grain=None):
        """Soft rounded box centred on the origin (cushions, mattresses, pillows). bulge = (bx, by,
        bz_top, bz_bottom): face centres pushed out by that much, fading to 0 at the edges."""
        hx, hy, hz = w / 2, d / 2, h / 2
        r = min(r, 0.95 * min(hx, hy, hz))
        X = _axis_coords(hx, r, seg, sub[0])
        Y = _axis_coords(hy, r, seg, sub[1])
        Z = _axis_coords(hz, r, seg, sub[2])
        ix, iy, iz = hx - r, hy - r, hz - r
        bx, by, bzt, bzb = bulge
        ph = self.rng.random() * 6.28
        bm = self.bm
        cache = {}

        def V(i, j, k):
            key = (i, j, k)
            v = cache.get(key)
            if v is not None:
                return v
            p = Vector((X[i], Y[j], Z[k]))
            q = Vector((max(-ix, min(ix, p.x)), max(-iy, min(iy, p.y)), max(-iz, min(iz, p.z))))
            o = p - q
            if o.length > 1e-9:
                p = q + o.normalized() * r
            ux, uy, uz = p.x / hx, p.y / hy, p.z / hz
            fx, fy, fz = max(0, 1 - ux * ux), max(0, 1 - uy * uy), max(0, 1 - uz * uz)
            p.x += ux * bx * fy * fz
            p.y += uy * by * fx * fz
            p.z += uz * (bzt if uz > 0 else bzb) * fx * fy
            if dent and uz > 0:
                p.z -= dent * math.exp(-((ux / 0.45) ** 2 + (uy / 0.45) ** 2)) * uz
            if noise:
                p.z += noise * math.sin(3.1 * ux + ph) * math.sin(2.3 * uy + 0.7 * ph) * fx * fy
                p.x += noise * 0.5 * math.sin(2.7 * uz + 4.1 * uy + ph) * fy * fz
            v = bm.verts.new(p)
            cache[key] = v
            return v

        nx, ny, nz = len(X), len(Y), len(Z)
        faces = []
        for i in (0, nx - 1):
            for j in range(ny - 1):
                for k in range(nz - 1):
                    faces.append(bm.faces.new((V(i, j, k), V(i, j + 1, k), V(i, j + 1, k + 1), V(i, j, k + 1))))
        for j in (0, ny - 1):
            for i in range(nx - 1):
                for k in range(nz - 1):
                    faces.append(bm.faces.new((V(i, j, k), V(i + 1, j, k), V(i + 1, j, k + 1), V(i, j, k + 1))))
        for k in (0, nz - 1):
            for i in range(nx - 1):
                for j in range(ny - 1):
                    faces.append(bm.faces.new((V(i, j, k), V(i + 1, j, k), V(i + 1, j + 1, k), V(i, j + 1, k))))
        bmesh.ops.recalc_face_normals(bm, faces=faces)
        self.tag(faces, role, NM_SMOOTH, grain)
        return self.xform(faces, M)

    def lathe(self, prof, role, segs=24, M=None, nm=NM_HARD, closed=False, grain=None):
        """Revolve (r, z) profile about local Z. r == 0 points become poles. Walk the profile with the
        material on the left (bottom outward, up the outside, top inward) for outward normals."""
        bm = self.bm
        rings = []
        for r, z in prof:
            if r < 1e-7:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((r * math.cos(2 * PI * i / segs), r * math.sin(2 * PI * i / segs), z))
                              for i in range(segs)])
        faces = []
        n = len(rings)
        ks = list(range(n - 1)) + ([n - 1] if closed else [])
        for k in ks:
            A, Bn = rings[k], rings[(k + 1) % n]
            if len(A) == 1 and len(Bn) == 1:
                continue
            for i in range(segs):
                i2 = (i + 1) % segs
                if len(A) == 1:
                    vv = (A[0], Bn[i2], Bn[i])
                elif len(Bn) == 1:
                    vv = (A[i], A[i2], Bn[0])
                else:
                    vv = (A[i], A[i2], Bn[i2], Bn[i])
                try:
                    faces.append(bm.faces.new(vv))
                except ValueError:
                    pass
        self.tag(faces, role, nm, grain)
        return self.xform(faces, M)

    def cyl(self, r, L, role, axis="z", at=(0, 0, 0), segs=16, b=0.0015, M=None, r2=None):
        """Bevelled cylinder of length L starting at `at` along +axis (axis in z|x|y|-x|-y|-z)."""
        r2 = r if r2 is None else r2
        b = min(b, 0.45 * min(r, r2), 0.45 * L)
        if b > 0:
            c = 0.2929 * b
            prof = [(0, 0), (r - b, 0), (r - c, c), (r, b), (r2, L - b), (r2 - c, L - c), (r2 - b, L), (0, L)]
        else:
            prof = [(0, 0), (r, 0), (r2, L), (0, L)]
        rot = {"z": Matrix.Identity(4), "-z": R("X", 180), "x": R("Y", 90), "-x": R("Y", -90),
               "y": R("X", -90), "-y": R("X", 90)}[axis]
        m = T(*at) @ rot
        if M is not None:
            m = M @ m
        return self.lathe(prof, role, segs=segs, M=m)

    def tube(self, pts, rad, role, segs=12, M=None, cap=True):
        """Sweep a circle along a polyline (parallel-transport frames)."""
        P = [Vector(p) for p in pts]
        n = len(P)
        Tg = []
        for i in range(n):
            a = P[max(i - 1, 0)]
            c = P[min(i + 1, n - 1)]
            Tg.append((c - a).normalized())
        ref = Vector((0, 0, 1)) if abs(Tg[0].z) < 0.9 else Vector((1, 0, 0))
        N = (ref - Tg[0] * ref.dot(Tg[0])).normalized()
        bm = self.bm
        rings = []
        for i in range(n):
            if i > 0:
                N = (N - Tg[i] * N.dot(Tg[i])).normalized()
            Bv = Tg[i].cross(N)
            rings.append([bm.verts.new(P[i] + rad * (math.cos(2 * PI * k / segs) * N + math.sin(2 * PI * k / segs) * Bv))
                          for k in range(segs)])
        faces = []
        for i in range(n - 1):
            A, Bn = rings[i], rings[i + 1]
            for k in range(segs):
                k2 = (k + 1) % segs
                faces.append(bm.faces.new((A[k], A[k2], Bn[k2], Bn[k])))
        if cap:
            faces.append(bm.faces.new(list(reversed(rings[0]))))
            faces.append(bm.faces.new(rings[-1]))
        self.tag(faces, role, NM_HARD)
        return self.xform(faces, M)

    def loft(self, secs, role, n=32, cap0=True, cap1=True, M=None, nm=NM_HARD):
        """Loft superellipse rings. secs = [(z, hw, hd, e, cx, cy), ...] (e: 2 ellipse, 4+ squircle).
        Rings may go up the outside and back down the inside (vessels) - winding stays correct."""
        bm = self.bm
        rings = []
        for s in secs:
            z, hw, hd = s[0], s[1], s[2]
            e = s[3] if len(s) > 3 else 2.0
            cx = s[4] if len(s) > 4 else 0.0
            cy = s[5] if len(s) > 5 else 0.0
            ring = []
            for i in range(n):
                t = 2 * PI * i / n
                c, si = math.cos(t), math.sin(t)
                x = cx + hw * math.copysign(abs(c) ** (2.0 / e), c)
                y = cy + hd * math.copysign(abs(si) ** (2.0 / e), si)
                ring.append(bm.verts.new((x, y, z)))
            rings.append(ring)
        faces = []
        for k in range(len(rings) - 1):
            A, Bn = rings[k], rings[k + 1]
            for i in range(n):
                i2 = (i + 1) % n
                faces.append(bm.faces.new((A[i], A[i2], Bn[i2], Bn[i])))
        if cap0:
            faces.append(bm.faces.new(list(reversed(rings[0]))))
        if cap1:
            faces.append(bm.faces.new(rings[-1]))
        self.tag(faces, role, nm)
        return self.xform(faces, M)

    def sheet(self, grid, role, t=0.004, M=None, nm=NM_SMOOTH):
        """Cloth slab from a grid of points (rows = v, columns = u); top side faces du x dv,
        thickness t offset to the other side."""
        Rn, Cn = len(grid), len(grid[0])
        bm = self.bm
        N = [[None] * Cn for _ in range(Rn)]
        for i in range(Rn):
            for j in range(Cn):
                du = grid[i][min(j + 1, Cn - 1)] - grid[i][max(j - 1, 0)]
                dv = grid[min(i + 1, Rn - 1)][j] - grid[max(i - 1, 0)][j]
                nn = du.cross(dv)
                N[i][j] = nn.normalized() if nn.length > 1e-12 else Vector((0, 0, 1))
        Tv = [[bm.verts.new(grid[i][j]) for j in range(Cn)] for i in range(Rn)]
        Bv = [[bm.verts.new(grid[i][j] - N[i][j] * t) for j in range(Cn)] for i in range(Rn)]
        faces = []
        for i in range(Rn - 1):
            for j in range(Cn - 1):
                faces.append(bm.faces.new((Tv[i][j], Tv[i][j + 1], Tv[i + 1][j + 1], Tv[i + 1][j])))
                faces.append(bm.faces.new((Bv[i][j], Bv[i + 1][j], Bv[i + 1][j + 1], Bv[i][j + 1])))
        loop = [(0, j) for j in range(Cn)] + [(i, Cn - 1) for i in range(1, Rn)] + \
               [(Rn - 1, j) for j in range(Cn - 2, -1, -1)] + [(i, 0) for i in range(Rn - 2, 0, -1)]
        for k in range(len(loop)):
            a, b = loop[k], loop[(k + 1) % len(loop)]
            faces.append(bm.faces.new((Tv[b[0]][b[1]], Tv[a[0]][a[1]], Bv[a[0]][a[1]], Bv[b[0]][b[1]])))
        bmesh.ops.recalc_face_normals(bm, faces=faces)
        # recalc can pick the inside-out solution on thin folded slabs: top must agree with N
        f0 = faces[0]
        if f0.normal.dot(N[0][0]) < 0 and f0.normal.dot(N[1][1]) < 0:
            bmesh.ops.reverse_faces(bm, faces=faces)
        self.tag(faces, role, nm)
        return self.xform(faces, M)

    def slab_grid(self, xs, ys, z0, z1, filled, role, bevel=0.002, seg=2, grain="x", M=None):
        """Slab on a rectilinear grid; filled(i, j) says whether cell i,j is solid (cut-outs = holes).
        Top boundary edges (outer + cut-out) get bevelled."""
        bm = self.bm
        nx, ny = len(xs), len(ys)
        top = [[bm.verts.new((xs[i], ys[j], z1)) for j in range(ny)] for i in range(nx)]
        bot = [[bm.verts.new((xs[i], ys[j], z0)) for j in range(ny)] for i in range(nx)]

        def F(i, j):
            return 0 <= i < nx - 1 and 0 <= j < ny - 1 and filled(i, j)

        faces = []
        for i in range(nx - 1):
            for j in range(ny - 1):
                if not F(i, j):
                    continue
                faces.append(bm.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1])))
                faces.append(bm.faces.new((bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j])))
                if not F(i - 1, j):
                    faces.append(bm.faces.new((top[i][j], top[i][j + 1], bot[i][j + 1], bot[i][j])))
                if not F(i + 1, j):
                    faces.append(bm.faces.new((top[i + 1][j + 1], top[i + 1][j], bot[i + 1][j], bot[i + 1][j + 1])))
                if not F(i, j - 1):
                    faces.append(bm.faces.new((top[i + 1][j], top[i][j], bot[i][j], bot[i + 1][j])))
                if not F(i, j + 1):
                    faces.append(bm.faces.new((top[i][j + 1], top[i + 1][j + 1], bot[i + 1][j + 1], bot[i][j + 1])))
        loose = [v for row in top + bot for v in row if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
        if bevel > 0:
            edges = [e for e in {e for f in faces for e in f.edges}
                     if abs(e.verts[0].co.z - z1) < 1e-7 and abs(e.verts[1].co.z - z1) < 1e-7
                     and any(abs(g.normal.z) < 0.5 for g in e.link_faces)]
            res = bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type="OFFSET", profile_type="SUPERELLIPSE",
                                  segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
            faces = _flood([f for f in faces if f.is_valid] + list(res["faces"]))
        self.tag(faces, role, NM_HARD, grain)
        return self.xform(faces, M)

    # -- output
    def finish(self, name, collection=None, recentre=True):
        bm = self.bm
        if recentre and bm.verts:
            xs = [v.co.x for v in bm.verts]
            ys = [v.co.y for v in bm.verts]
            c = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, 0))
            bmesh.ops.translate(bm, vec=-c, verts=list(bm.verts))
        bm.normal_update()
        L_nm, L_gr = self.L_nm, self.L_gr
        area = {f: f.calc_area() for f in bm.faces}
        cos_h = math.cos(math.radians(60))
        lnorms = []
        for f in bm.faces:
            m = f[L_nm]
            fn = f.normal
            for l in f.loops:
                if m == NM_FLAT:
                    n = fn
                elif m == NM_SMOOTH:
                    n = l.vert.normal
                else:
                    s = Vector((0, 0, 0))
                    for g in l.vert.link_faces:
                        if g[L_nm] == NM_HARD and g.normal.dot(fn) >= cos_h:
                            s += g.normal * area[g]
                    n = s.normalized() if s.length > 1e-14 else fn
                lnorms.append(tuple(n))
        uvl = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            g = f[L_gr]
            a, b = [(1, 2), (0, 2), (0, 1)][ax]
            for l in f.loops:
                co = l.vert.co
                u, v = co[a], co[b]
                if g == b:          # grain runs along U (Poly Haven veneers are horizontal-grain)
                    u, v = v, u
                l[uvl].uv = (u, v)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.normals_split_custom_set(lnorms)
        for role in self.roles:
            me.materials.append(_resolve(self.mats, role))
        ob = bpy.data.objects.new(name, me)
        (collection or bpy.context.scene.collection).objects.link(ob)
        ob["fl_roles"] = ",".join(self.roles)
        return ob


# ------------------------------------------------------------------ shared sub-assemblies

def _bar_handle(B, x, y_face, z, length, role="handle", vertical=True, r=0.006, stand=0.032):
    """Round bar pull with two standoffs; y_face = surface it mounts on (front faces -Y)."""
    yb = y_face - stand
    if vertical:
        B.cyl(r, length, role, axis="z", at=(x, yb, z - length / 2), segs=14, b=0.002)
        for dz in (-length / 2 + 0.04, length / 2 - 0.04):
            B.cyl(r * 0.7, stand, role, axis="-y", at=(x, y_face, z + dz), segs=10, b=0.0005)
    else:
        B.cyl(r, length, role, axis="x", at=(x - length / 2, yb, z), segs=14, b=0.002)
        for dx in (-length / 2 + 0.03, length / 2 - 0.03):
            B.cyl(r * 0.7, stand, role, axis="-y", at=(x + dx, y_face, z), segs=10, b=0.0005)


def _drawer_front(B, x0, x1, z0, z1, y_front, t, role, handle_role="handle", handle=True, grain="x",
                  hlen=None, hz=None):
    B.box(x0, y_front, z0, x1, y_front + t, z1, role, r=0.0015, seg=2, grain=grain)
    if handle:
        L = hlen or min(0.32, max(0.12, (x1 - x0) * 0.45))
        _bar_handle(B, (x0 + x1) / 2, y_front, hz if hz is not None else z1 - 0.045, L, handle_role,
                    vertical=False, r=0.005, stand=0.028)


# ------------------------------------------------------------------ bedroom

BED_SIZES = {"king": (1.83, 1.98), "queen": (1.52, 1.98), "single": (0.91, 1.98)}


def _crease(x, y, ph):
    """Soft lumps + a few long diagonal creases, roughly in [-0.3, 1.2]."""
    v = 0.45 + 0.35 * math.sin(x * 6.1 + ph) * math.sin(y * 5.3 + 0.6 * ph)
    v += 0.25 * math.sin(x * 2.3 + y * 1.7 + ph) * math.sin(x * 3.9 - y * 2.9 + 2 * ph)
    for k in range(3):
        a = ph * (k + 1.3)
        d = x * math.cos(a) + y * math.sin(a) - 0.4 * math.sin(a * 3.1)
        v -= 0.6 * math.exp(-(d / 0.035) ** 2) * (0.5 + 0.5 * math.sin(a + y * 2 + x))
    return v


def _drape_pt(xf, yf, A, Y0, Y1, Zt, rcx, rcf, rch, ripple=0.0, flare=0.3, bump=0.0, ph=0.0):
    """Map flat sheet coords to cloth draped over the rounded top rectangle [-A,A]x[Y0,Y1] at Zt:
    wraps round the edge (radius rc*) then hangs straight down; corners flare and the hanging
    part ripples gently."""
    ex = max(abs(xf) - A, 0.0)
    sx = 1.0 if xf >= 0 else -1.0
    if yf < Y0:
        ey, sy, rcy = Y0 - yf, -1.0, rcf
    elif yf > Y1:
        ey, sy, rcy = yf - Y1, 1.0, rch
    else:
        ey, sy, rcy = 0.0, 0.0, rcf
    e = math.hypot(ex, ey)
    if e < 1e-9:
        z = Zt
        if bump:
            z += bump * _crease(xf, yf, ph)
        return Vector((xf, yf, z))
    dx, dy = ex / e, ey / e
    rc = rcx * dx * dx + rcy * dy * dy
    arc = rc * PI / 2
    if e <= arc:
        th = e / rc
        h, dz = rc * math.sin(th), rc * (1 - math.cos(th))
    else:
        h, dz = rc, rc + (e - arc)
    hang = max(0.0, e - arc)
    if ex > 0 and ey > 0:
        th2 = math.atan2(ey, ex)
        fl = flare * hang * math.sin(2 * th2) ** 2 * (0.85 + 0.15 * math.cos(6 * th2 + ph))
        h += fl
        dz -= 0.35 * fl
    if hang > 0 and ripple:
        along = yf if ey == 0 else (xf if ex == 0 else xf + yf)
        h += ripple * min(hang / 0.22, 1.0) * (math.sin(along * 2 * PI / 0.34 + ph) * 0.7 +
                                               math.sin(along * 2 * PI / 0.13 + 2 * ph) * 0.3)
    fade = max(0.0, 1 - e / max(arc, 1e-6))
    z = Zt - dz
    if bump and fade > 0:
        z += fade * bump * _crease(xf, yf, ph)
    bx = sx * A if ex > 0 else xf
    by = (Y0 if sy < 0 else Y1) if ey > 0 else yf
    return Vector((bx + sx * dx * h, by + sy * dy * h, z))


def _edge_samples(A, arc, hang, n_top, n_arc=6, n_hang=5):
    """Flat-coordinate samples for one axis: hang | arc | top | arc | hang."""
    return _cat(_lin(-(A + arc + hang), -(A + arc), n_hang) if hang > 1e-4 else [],
                _lin(-(A + arc), -A, n_arc), _lin(-A, A, n_top), _lin(A, A + arc, n_arc),
                _lin(A + arc, A + arc + hang, n_hang) if hang > 1e-4 else [])


def k_bed(B, p):
    size = p.get("size", "king")
    mw, ml = BED_SIZES.get(size, BED_SIZES["king"])
    mw = p.get("width", mw)
    ml = p.get("depth", ml)
    hb_h = p.get("height", 1.15)
    mh = p.get("mattress_h", 0.24)
    base_top = p.get("base_h", 0.30)
    npil = p.get("pillows", 4 if mw > 1.2 else 2)
    throw = p.get("throw", True)
    rm = 0.05
    ym0, ym1 = -ml / 2, ml / 2
    fw = mw + 0.08
    # platform base with a recessed plinth (shadow gap) and a 40 mm lip at the foot
    plinth = 0.07
    B.box(-fw / 2 + 0.07, ym0 - 0.04 + 0.07, 0, fw / 2 - 0.07, ym1 - 0.02, plinth, "frame", r=0.002, grain="x")
    B.box(-fw / 2, ym0 - 0.04, plinth, fw / 2, ym1 + 0.02, base_top, "frame",
          bevel=[("z", 0.012, 3), ("top", 0.006, 3), ("bottom", 0.003, 2)], grain="x")
    # mattress
    B.soft(mw, ml, mh, "mattress", r=rm, seg=3, sub=(6, 6, 1), bulge=(0.006, 0.006, 0.012, 0.0),
           M=T(0, 0, base_top + mh / 2))
    zm = base_top + mh + 0.012
    # headboard: wood surround + vertical upholstered channels
    hw = fw + 0.10
    yc0 = ym1 + 0.03
    B.box(-hw / 2, ym1 + 0.08, 0, hw / 2, ym1 + 0.14, hb_h, "frame",
          bevel=[("y", 0.008, 3), ("front", 0.004, 2), ("back", 0.002, 1)], grain="z")
    cw_total = hw - 0.07
    nch = max(3, int(round(cw_total / 0.19)))
    cw = cw_total / nch
    zc0, zc1 = base_top - 0.02, hb_h - 0.035
    for i in range(nch):
        cx = -cw_total / 2 + cw * (i + 0.5)
        B.soft(cw, 0.075, zc1 - zc0, "headboard", r=0.034, seg=2, sub=(1, 0, 3),
               bulge=(0.0, 0.012, 0.0, 0.0), M=T(cx, yc0 + 0.0375, (zc0 + zc1) / 2))
    # pillows
    big = mw > 1.6
    pw, pd = (0.74, 0.50) if big else (0.68, 0.46)
    per_row = 1 if mw < 1.2 else 2
    xs = [0.0] if per_row == 1 else [-(mw / 4 + 0.01), (mw / 4 + 0.01)]
    rows = [(68, 0.0)] if npil <= per_row else [(68, 0.0), (40, 1.0)]
    hh = 0.075
    for ri, (alpha, row) in enumerate(rows):
        a = math.radians(alpha)
        for k, x in enumerate(xs):
            jitter = B.rng.uniform(-2.5, 2.5)
            if ri == 0:
                yc = yc0 - (pd / 2 * math.cos(a) + hh * math.sin(a)) - 0.005
                zc = zm + pd / 2 * math.sin(a) + hh * math.cos(a) - 0.035
            else:
                yc = yc0 - 0.20 - (pd / 2 * math.cos(a) + hh * math.sin(a))
                zc = zm + pd / 2 * math.sin(a) + hh * math.cos(a) - 0.04
            M = T(x * (0.97 if ri else 1.0), yc, zc) @ R("Z", jitter) @ R("X", alpha)
            B.soft(pw - 0.04 * ri, pd - 0.04 * ri, 0.06, "pillow_front" if ri else "pillow", r=0.029, seg=3,
                   sub=(8, 5, 0), bulge=(0.006, 0.006, 0.075, 0.06), M=M, noise=0.012, dent=0.022)
    # duvet: drapes over sides + foot, stops below the pillows; turned-down band hides its head edge
    A = mw / 2 - rm
    Y0 = ym0 + rm
    Zc = zm - rm
    td = 0.045
    Y1 = ym1 - 0.62
    rc = rm + td
    hang = (Zc) - (base_top + 0.02)
    arc = rc * PI / 2
    xs_f = _edge_samples(A, arc, hang, 16, n_arc=5, n_hang=4)
    ys_f = _cat(_lin(Y0 - arc - hang, Y0 - arc, 4), _lin(Y0 - arc, Y0, 5), _lin(Y0, Y1, 18))
    ph = B.rng.random() * 6
    grid = [[_drape_pt(x, y, A, Y0, Y1, Zc + rc, rc, rc, rc, ripple=0.014, bump=0.012, ph=ph) for x in xs_f]
            for y in ys_f]
    B.sheet(grid, "bedding", t=0.028)
    # turned-down band
    tb = 0.032
    rcb = rc + tb
    Zb = Zc + rcb
    arcb = rcb * PI / 2
    hangb = hang - 0.07
    rch = (Zb - zm) / 2
    hang_h = (Zb - zm) - rch
    Yb0 = Y1 - 0.30
    xs_b = _edge_samples(A, arcb, hangb, 16, n_arc=5, n_hang=3)
    ys_b = _cat(_lin(Yb0 - 0.012 * PI / 2 - 0.006, Yb0, 3), _lin(Yb0, Y1, 6),
                _lin(Y1, Y1 + rch * PI / 2, 5), _lin(Y1 + rch * PI / 2, Y1 + rch * PI / 2 + hang_h, 2))
    grid = [[_drape_pt(x, y, A, Yb0, Y1, Zb, rcb, 0.012, rch, ripple=0.01, bump=0.006, ph=ph + 1) for x in xs_b] for y in ys_b]
    B.sheet(grid, "bedding", t=0.025)
    if throw:
        tt = 0.01
        rct = rc + tt
        Zt = Zc + rct + 0.004
        arct = rct * PI / 2
        hang_s = hang - 0.10
        hang_f = hang - 0.06
        Yt1 = Y0 + 0.30
        xs_t = _edge_samples(A + 0.002, arct, hang_s, 18, n_hang=4)
        ys_t = _cat(_lin(Y0 - arct - hang_f, Y0 - arct, 4), _lin(Y0 - arct, Y0, 6), _lin(Y0, Yt1, 6),
                    _lin(Yt1, Yt1 + 0.006 * PI / 2, 2))
        grid = [[_drape_pt(x, y, A + 0.002, Y0, Yt1, Zt, rct, rct, 0.006, ripple=0.008, flare=0.25, ph=ph + 2)
                 for x in xs_t] for y in ys_t]
        B.sheet(grid, "throw", t=0.008)


def k_bedside_table(B, p):
    W, D, H = p.get("width", 0.5), p.get("depth", 0.4), p.get("height", 0.5)
    t = 0.018
    leg_h = p.get("leg_h", 0.12)
    # slim metal legs
    for sx in (-1, 1):
        for sy in (-1, 1):
            x = sx * (W / 2 - 0.035)
            y = sy * (D / 2 - 0.035)
            B.box(x - 0.01, y - 0.01, 0, x + 0.01, y + 0.01, leg_h + 0.002, "metal", r=0.002)
    z0 = leg_h
    # carcass: top, sides, bottom, back, mid shelf
    B.box(-W / 2, -D / 2, H - 0.022, W / 2, D / 2, H, "wood", bevel=[("z", 0.004, 2), ("top", 0.003, 2), ("bottom", 0.0015, 1)], grain="x")
    for sx in (-1, 1):
        B.box(sx * W / 2 - (t if sx > 0 else 0), -D / 2, z0, sx * W / 2 + (0 if sx > 0 else t), D / 2, H - 0.022, "wood", r=0.0015, grain="z")
    B.box(-W / 2 + t, -D / 2, z0, W / 2 - t, D / 2, z0 + t, "wood", r=0.0015, grain="x")
    B.box(-W / 2 + t, D / 2 - 0.012, z0 + t, W / 2 - t, D / 2, H - 0.022, "wood", r=0.0, grain="z")
    zs = z0 + t + 0.16
    B.box(-W / 2 + t, -D / 2 + 0.01, zs, W / 2 - t, D / 2 - 0.012, zs + t, "wood", r=0.0015, grain="x")
    # drawer: front with 3 mm shadow gap all round, drawer box behind
    g = 0.003
    fz0, fz1 = zs + t + g, H - 0.022 - g
    B.box(-W / 2 + t + 0.01, -D / 2 + 0.03, zs + t + 0.005, W / 2 - t - 0.01, D / 2 - 0.03, fz1 - 0.02, "wood", r=0.0)
    B.box(-W / 2 + t + g, -D / 2, fz0, W / 2 - t - g, -D / 2 + t, fz1, "wood", r=0.0015, grain="x")
    # small knob-bar handle
    _bar_handle(B, 0, -D / 2, (fz0 + fz1) / 2, 0.10, "metal", vertical=False, r=0.004, stand=0.022)


def k_wardrobe(B, p):
    W, H, D = p.get("width", 1.8), p.get("height", 2.4), p.get("depth", 0.6)
    n = int(p.get("doors", max(1, round(W / 0.45))))
    style = p.get("handle", "bar")
    gap, ft, pl = 0.003, 0.019, 0.08
    B.box(-W / 2 + 0.03, -D / 2 + 0.06, 0, W / 2 - 0.03, D / 2 - 0.01, pl, "carcass", r=0.001)
    B.box(-W / 2, -D / 2 + ft + 0.002, pl, W / 2, D / 2, H, "carcass", r=0.002)
    z0, z1 = pl + gap, H - 0.002
    dw = (W - (n - 1) * gap - 0.003) / n
    for i in range(n):
        x0 = -W / 2 + 0.0015 + i * (dw + gap)
        x1 = x0 + dw
        if n == 1:
            hs = 1
        elif i % 2 == 0 and i + 1 < n:
            hs = 1   # handle on right edge (pairs meet in the middle)
        else:
            hs = -1
        if style == "recessed":
            cut = 0.024
            if hs > 0:
                B.box(x0, -D / 2, z0, x1 - cut, -D / 2 + ft, z1, "door", r=0.0015, grain="z")
                B.box(x1 - cut, -D / 2 + 0.014, z0, x1, -D / 2 + ft, z1, "handle", r=0.001)
                B.box(x1 - 0.004, -D / 2, z0, x1, -D / 2 + 0.014, z1, "handle", r=0.0008)
            else:
                B.box(x0 + cut, -D / 2, z0, x1, -D / 2 + ft, z1, "door", r=0.0015, grain="z")
                B.box(x0, -D / 2 + 0.014, z0, x0 + cut, -D / 2 + ft, z1, "handle", r=0.001)
                B.box(x0, -D / 2, z0, x0 + 0.004, -D / 2 + 0.014, z1, "handle", r=0.0008)
        else:
            B.box(x0, -D / 2, z0, x1, -D / 2 + ft, z1, "door", r=0.0015, grain="z")
            hx = x1 - 0.05 if hs > 0 else x0 + 0.05
            _bar_handle(B, hx, -D / 2, 1.15, 0.9, "handle", vertical=True, r=0.0065, stand=0.035)


def _upholstered(B, x0, y0, z0, x1, y1, z1, role="upholstery", r=0.025, bulge=0.006, sub=None):
    w, d, h = x1 - x0, y1 - y0, z1 - z0
    s = sub or (max(1, int(w / 0.25)), max(1, int(d / 0.25)), max(1, int(h / 0.25)))
    return B.soft(w, d, h, role, r=r, seg=2, sub=s, bulge=(bulge, bulge, bulge * 0.6, 0),
                  M=T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))


def _seat_cushion(B, x0, y0, x1, y1, zb, h=0.13, role="upholstery"):
    w, d = x1 - x0, y1 - y0
    B.soft(w, d, h, role, r=0.042, seg=3, sub=(max(3, int(w / 0.15)), max(3, int(d / 0.15)), 0),
           bulge=(0.008, 0.008, 0.016, 0.004), noise=0.004, dent=0.006,
           M=T((x0 + x1) / 2, (y0 + y1) / 2, zb + h / 2))


def _back_cushion(B, x0, x1, yb, zb, h=0.44, d=0.21, tilt=11, role="upholstery"):
    w = x1 - x0
    M = T((x0 + x1) / 2, yb, zb) @ R("X", -tilt) @ T(0, -d / 2, h / 2)
    B.soft(w, d, h, role, r=0.05, seg=3, sub=(max(3, int(w / 0.16)), 1, 3), bulge=(0.006, 0.03, 0.01, 0.0),
           noise=0.005, M=M)


def k_sofa(B, p, sectional=True):
    W = p.get("width", 2.8 if sectional else 2.2)
    if sectional:
        D = p.get("seat_depth", 0.95)
        Dt = p.get("depth", p.get("depth_total", 1.8))
    else:
        D = p.get("depth", 0.95)
        Dt = D
    sh = p.get("seat_h", 0.42)
    H = p.get("height", 0.80)
    arm_w, arm_h = p.get("arm_w", 0.16), p.get("arm_h", 0.60)
    leg_h = 0.07
    side = p.get("chaise", "left")
    cw = p.get("chaise_w", 0.98)
    legs = p.get("legs", "plinth")
    yb = Dt / 2
    yf = yb - D
    bf = 0.19                                   # back frame thickness
    cush_h = 0.13
    base_top = sh - cush_h - 0.008
    s = -1 if side == "left" else 1
    # footprint pieces (x ranges); mirror for right-hand chaise at the end
    pieces = []
    if sectional:
        xL = -W / 2
        pieces.append(("chaise", xL, xL + cw))
        pieces.append(("main", xL + cw, W / 2))
    else:
        pieces.append(("main", -W / 2, W / 2))

    def X(x):
        return x if s < 0 else -x

    def bx(x0, x1):
        a, b = X(x0), X(x1)
        return min(a, b), max(a, b)

    # plinth / legs
    for kind_, x0, x1 in pieces:
        y0 = (-Dt / 2) if kind_ == "chaise" else yf
        a, b = bx(x0, x1)
        if legs == "plinth":
            B.box(a + 0.05, y0 + 0.05, 0, b - 0.05, yb - 0.05, leg_h + 0.01, "legs", r=0.002)
        else:
            for xx in (a + 0.06, b - 0.06):
                for yy in (y0 + 0.06, yb - 0.06):
                    B.cyl(0.018, leg_h + 0.01, "legs", at=(xx, yy, 0), r2=0.022, segs=14, b=0.002)
    # arms
    if sectional:
        a, b = bx(-W / 2, -W / 2 + arm_w)
        _upholstered(B, a, -Dt / 2, leg_h, b, yb, arm_h, r=0.035)
        a, b = bx(W / 2 - arm_w, W / 2)
        _upholstered(B, a, yf, leg_h, b, yb, arm_h, r=0.035)
    else:
        for xa in (-W / 2, W / 2 - arm_w):
            _upholstered(B, xa, yf, leg_h, xa + arm_w, yb, arm_h, r=0.035)
    xin0 = -W / 2 + arm_w
    xin1 = W / 2 - arm_w
    # back frame along the full back
    a, b = bx(-W / 2 + arm_w - 0.001, W / 2 - arm_w + 0.001)
    _upholstered(B, a, yb - bf, leg_h, b, yb, H - 0.12, r=0.04)
    # seat bases
    if sectional:
        a, b = bx(xin0, -W / 2 + cw)
        _upholstered(B, a, -Dt / 2, leg_h, b, yb - bf, base_top, r=0.02, bulge=0.003)
        a, b = bx(-W / 2 + cw, xin1)
        _upholstered(B, a, yf, leg_h, b, yb - bf, base_top, r=0.02, bulge=0.003)
    else:
        _upholstered(B, xin0, yf, leg_h, xin1, yb - bf, base_top, r=0.02, bulge=0.003)
    # seat cushions
    g = 0.004
    if sectional:
        a, b = bx(xin0 + g, -W / 2 + cw - g / 2)
        _seat_cushion(B, a, -Dt / 2 + 0.008, b, yb - bf - 0.002, base_top, cush_h)
        nseat = max(1, int(round((xin1 - (-W / 2 + cw)) / 0.85)))
        span0, span1 = -W / 2 + cw, xin1
    else:
        nseat = int(p.get("seats", 3))
        span0, span1 = xin0, xin1
    sw = (span1 - span0) / nseat
    for i in range(nseat):
        a, b = bx(span0 + i * sw + g / 2, span0 + (i + 1) * sw - g / 2)
        _seat_cushion(B, a, yf + 0.008, b, yb - bf - 0.002, base_top, cush_h)
    # back cushions
    zbk = sh - 0.03
    bh = H - zbk + 0.02
    edges = ([xin0, -W / 2 + cw] if sectional else []) + [span0 + i * sw for i in range(1, nseat)] + [span1]
    edges = sorted(set([edges[0] if sectional else span0] + edges))
    for i in range(len(edges) - 1):
        a, b = bx(edges[i] + g, edges[i + 1] - g)
        _back_cushion(B, a, b, yb - bf + 0.01, zbk, h=bh, d=0.21, tilt=11)


def k_dining_table(B, p):
    seats = int(p.get("seats", 6))
    W, D = (1.8, 0.9) if seats <= 6 else (2.2, 1.0)
    W, D, H = p.get("width", W), p.get("depth", D), p.get("height", 0.75)
    tt = p.get("top_t", 0.04)
    base = p.get("base", "legs")
    B.box(-W / 2, -D / 2, H - tt, W / 2, D / 2, H, p.get("top_material", "top"),
          bevel=[("z", 0.015, 3), ("top", 0.005, 3), ("bottom", 0.0025, 2)], grain="x")
    zt = H - tt
    if base == "pedestal":
        for sx in (-1, 1):
            x = sx * (W / 2 - 0.42)
            secs = [(0.0, 0.055, D * 0.36, 6, x), (0.012, 0.06, D * 0.37, 6, x), (0.03, 0.05, D * 0.35, 6, x),
                    (zt - 0.05, 0.03, D * 0.31, 6, x), (zt - 0.004, 0.034, D * 0.32, 6, x), (zt, 0.034, D * 0.32, 6, x)]
            B.loft(secs, "base", n=40)
        B.box(-(W / 2 - 0.42), -0.03, zt - 0.06, (W / 2 - 0.42), 0.03, zt - 0.001, "base", r=0.004)
    else:
        lw = 0.06
        ix, iy = W / 2 - 0.14, D / 2 - 0.10
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = sx * ix, sy * iy
                B.box(x - lw / 2, y - lw / 2, 0, x + lw / 2, y + lw / 2, zt - 0.001, "base",
                      bevel=[("z", 0.006, 2), ("bottom", 0.002, 1)], grain="z")
        # slim under-frame (apron) set back 40 mm from the top edge
        fz0, fz1 = zt - 0.06, zt - 0.001
        for sy in (-1, 1):
            B.box(-ix, sy * iy - 0.01, fz0, ix, sy * iy + 0.01, fz1, "base", r=0.002, grain="x")
        for sx in (-1, 1):
            B.box(sx * ix - 0.01, -iy, fz0, sx * ix + 0.01, iy, fz1, "base", r=0.002, grain="y")


def k_rug(B, p):
    W, D, H = p.get("width", 2.4), p.get("depth", 1.7), p.get("height", 0.012)
    B.box(-W / 2, -D / 2, 0, W / 2, D / 2, H, "rug", bevel=[("z", 0.02, 3), ("top", 0.005, 3)], nm=NM_HARD)


def k_floor_lamp(B, p):
    style = p.get("style", "arc")
    H = p.get("height", 1.6)
    if style == "tripod":
        apex = H - 0.25
        ra = 0.30
        for k in range(3):
            a = 2 * PI * k / 3 + PI / 2
            foot = Vector((ra * math.cos(a), ra * math.sin(a), 0.0))
            top = Vector((0.03 * math.cos(a), 0.03 * math.sin(a), apex))
            pts = [foot.lerp(top, t) for t in (0, 0.5, 1)]
            B.tube(pts, 0.011, "metal", segs=12)
            B.cyl(0.013, 0.012, "metal", at=tuple(foot), segs=12, b=0.002)
        B.cyl(0.035, 0.05, "metal", at=(0, 0, apex - 0.03), segs=20, b=0.004)
        B.cyl(0.012, 0.12, "metal", at=(0, 0, apex), segs=12, b=0.002)
        zs0, zs1, r0, r1 = H - 0.32, H, 0.23, 0.21
        tsh = 0.003
        B.lathe([(r0 - tsh, zs0), (r0, zs0), (r1, zs1), (r1 - tsh, zs1)], "shade", segs=48, closed=True)
        # thin spider ring holding the shade
        B.lathe([(0.02, zs1 - 0.05), (0.025, zs1 - 0.05), (0.025, zs1 - 0.045), (0.02, zs1 - 0.045)], "metal",
                segs=16, closed=True)
        return
    # arc lamp
    B.lathe([(0, 0), (0.165, 0), (0.17, 0.005), (0.17, 0.033), (0.164, 0.04), (0.03, 0.045), (0, 0.045)],
            "metal", segs=40)
    Rr = p.get("reach", 0.42)
    tube_r = 0.011
    zc = H - Rr - 0.02
    pts = [(0, 0, 0.04), (0, 0, zc * 0.5), (0, 0, zc)]
    for i in range(1, 25):
        th = PI - (PI * 0.92) * i / 24
        pts.append((Rr + Rr * math.cos(th), 0, zc + Rr * math.sin(th)))
    end = Vector(pts[-1])
    B.tube(pts, tube_r, "metal", segs=12)
    # short drop + dome shade
    zb = end.z - 0.06
    B.cyl(0.006, end.z - zb + 0.02, "metal", at=(end.x, 0, zb), segs=10, b=0.001)
    rs, hs, t = 0.20, 0.17, 0.0025
    prof = []
    for i in range(13):
        a = (PI / 2) * i / 12
        prof.append((0.025 + (rs - 0.025) * math.sin(a), zb - hs * (1 - math.cos(a)) * 1.0))
    shell = list(reversed(prof)) + [(r - t, z + t * 0.3) for r, z in prof]
    B.lathe(shell, "shade", segs=40, closed=True, M=T(end.x, 0, 0))


def k_tv_panel(B, p, y_wall=None):
    Wt, Ht, Tt = p.get("tv_w", 1.45), p.get("tv_h", 0.84), p.get("tv_t", 0.03)
    zc = p.get("tv_z", 1.25)
    yw = 0.0 if y_wall is None else y_wall
    yb = yw - 0.035
    yfr = yb - Tt
    B.box(-Wt / 2, yfr, zc - Ht / 2, Wt / 2, yb, zc + Ht / 2, "screen",
          bevel=[("y", 0.004, 2), ("front", 0.0015, 1), ("back", 0.003, 2)])
    bz = 0.006
    B.box(-Wt / 2 + bz, yfr - 0.0006, zc - Ht / 2 + bz + 0.008, Wt / 2 - bz, yfr + 0.002, zc + Ht / 2 - bz,
          "screen", r=0.0004, seg=1)
    # wall bracket
    B.box(-0.2, yb, zc - 0.15, 0.2, yw, zc + 0.15, "metal", r=0.002)


def k_tv_unit(B, p):
    W, D, Hc = p.get("width", 2.0), p.get("depth", 0.42), p.get("height", 0.40)
    floating = p.get("floating", True)
    z0 = p.get("z0", 0.22 if floating else 0.10)
    ft, g = 0.018, 0.003
    ts = 0.022
    B.box(-W / 2, -D / 2 + ft + 0.001, z0, W / 2, D / 2, z0 + Hc - ts, "wood", r=0.0015, grain="x")
    B.box(-W / 2, -D / 2 - 0.004, z0 + Hc - ts, W / 2, D / 2, z0 + Hc, "wood",
          bevel=[("y", 0.003, 2), ("top", 0.003, 2), ("bottom", 0.0015, 1)], grain="x")
    n = int(p.get("fronts", 4))
    fw = (W - (n - 1) * g - 0.002) / n
    for i in range(n):
        x0 = -W / 2 + 0.001 + i * (fw + g)
        B.box(x0, -D / 2, z0 + 0.004, x0 + fw, -D / 2 + ft, z0 + Hc - ts - 0.009, "wood", r=0.0015, grain="x")
    # brass accent strip in the finger-pull shadow under the top
    B.box(-W / 2 + 0.002, -D / 2 + ft - 0.002, z0 + Hc - ts - 0.008, W / 2 - 0.002, -D / 2 + ft + 0.006,
          z0 + Hc - ts - 0.001, "metal", r=0.0005, seg=1)
    if not floating:
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = sx * (W / 2 - 0.08), sy * (D / 2 - 0.07)
                B.cyl(0.012, z0, "metal", at=(x, y, 0), r2=0.015, segs=12, b=0.002)
    if p.get("tv", True):
        k_tv_panel(B, p, y_wall=D / 2)


def k_curtains(B, p):
    W, H = p.get("width", 2.4), p.get("height", 2.7)
    fullness = p.get("fullness", 2.0)
    open_ = p.get("open", 0.55)
    lam = p.get("pleat", 0.15)
    panels = int(p.get("panels", 2))
    hem = 0.012
    ztop = H - 0.03
    cloth = fullness * W / panels
    cover = max(0.18, (W / panels) * (1 - open_))

    def amp_for(cover_w):
        target = cloth / cover_w
        lo, hi = 0.0, 0.25
        for _ in range(40):
            a = (lo + hi) / 2
            k = 2 * PI * a / lam
            s = sum(math.sqrt(1 + (k * math.cos(2 * PI * i / 48)) ** 2) for i in range(48)) / 48
            lo, hi = (a, hi) if s < target else (lo, a)
        return min(a, 0.11)

    a = amp_for(cover)
    zs = _lin(hem, ztop, 10)
    for pi_ in range(panels):
        if panels == 1:
            x0, x1 = -W / 2, -W / 2 + cover
        elif pi_ == 0:
            x0, x1 = -W / 2, -W / 2 + cover
        else:
            x0, x1 = W / 2 - cover, W / 2
        ncol = max(8, int((x1 - x0) / lam * 10))
        ph = B.rng.random() * 6
        grid = []
        for z in zs:
            u = (z - hem) / (ztop - hem)
            row = []
            for j in range(ncol + 1):
                t = j / ncol
                x = x0 + (x1 - x0) * t
                # leading edge swings slightly toward the room at the hem
                aa = a * (1.12 - 0.22 * u) * (1 + 0.08 * math.sin(7 * t + ph))
                y = aa * math.sin(2 * PI * (x - x0) / lam) - 0.01 * (1 - u) * math.sin(PI * t)
                row.append(Vector((x, y - 0.045, z)))
            grid.append(row)
        # rows must run along +v with du x dv facing -Y (room side)
        grid = [list(reversed(r)) for r in grid]
        B.sheet(grid, "fabric", t=0.003)
    # ceiling track
    B.box(-W / 2 - 0.04, -0.06, H - 0.03, W / 2 + 0.04, -0.02, H, "track", r=0.002)


def k_study_desk(B, p):
    W, D, H = p.get("width", 1.2), p.get("depth", 0.6), p.get("height", 0.75)
    tt = 0.025
    B.box(-W / 2, -D / 2, H - tt, W / 2, D / 2, H, "wood", bevel=[("z", 0.008, 2), ("top", 0.003, 2), ("bottom", 0.0015, 1)], grain="x")
    pw = 0.42
    px0 = W / 2 - pw
    t = 0.018
    # drawer pedestal (right) on a recessed plinth
    B.box(px0 + 0.02, -D / 2 + 0.05, 0, W / 2 - 0.02, D / 2 - 0.03, 0.06, "front", r=0.001)
    B.box(px0, -D / 2 + t + 0.001, 0.06, W / 2, D / 2 - 0.01, H - tt, "front", r=0.0015)
    g = 0.003
    zs = [0.063, 0.33, 0.52, H - tt - g]
    for i in range(3):
        _drawer_front(B, px0 + 0.0015, W / 2 - 0.0015, zs[i] + (g if i else 0), zs[i + 1] - g, -D / 2, t, "front",
                      handle_role="metal", hlen=0.16)
    # left panel leg + modesty panel
    B.box(-W / 2 + 0.01, -D / 2 + 0.02, 0, -W / 2 + 0.01 + 0.025, D / 2 - 0.01, H - tt, "wood", r=0.002, grain="z")
    B.box(-W / 2 + 0.035, D / 2 - 0.04, H - tt - 0.30, px0, D / 2 - 0.022, H - tt, "wood", r=0.0015, grain="x")


def k_study_chair(B, p):
    sw, sd, sh = p.get("width", 0.46), p.get("depth", 0.44), p.get("height", 0.45)
    # 5-star base
    for k in range(5):
        a = 2 * PI * k / 5 + PI / 2
        M = R("Z", math.degrees(a))
        B.box(0.02, -0.016, 0.055, 0.30, 0.016, 0.085, "legs", bevel=[("x", 0.008, 2), ("all", 0.002, 1)], M=M)
        cx, cy = 0.28 * math.cos(a), 0.28 * math.sin(a)
        B.cyl(0.024, 0.026, "legs", axis="x", at=(cx - 0.013, cy, 0.026), segs=14, b=0.004)
        B.cyl(0.008, 0.03, "legs", at=(cx, cy, 0.04), segs=8, b=0.001)
    B.cyl(0.045, 0.06, "legs", at=(0, 0, 0.045), segs=20, b=0.006, r2=0.035)
    B.cyl(0.026, sh - 0.20, "metal", at=(0, 0, 0.10), segs=18, b=0.002)
    B.box(-0.12, -0.12, sh - 0.11, 0.12, 0.12, sh - 0.075, "legs", r=0.004)
    # seat + back
    B.soft(sw, sd, 0.075, "upholstery", r=0.03, seg=3, sub=(3, 3, 0), bulge=(0.005, 0.008, 0.012, 0.002),
           M=T(0, -0.01, sh - 0.035))
    B.box(-0.02, sd / 2 - 0.08, sh - 0.075, 0.02, sd / 2 - 0.04, sh + 0.24, "legs", bevel=[("z", 0.008, 2), ("all", 0.002, 1)])
    M = T(0, sd / 2 - 0.035, sh + 0.37) @ R("X", -8)
    B.soft(sw - 0.04, 0.06, 0.34, "upholstery", r=0.026, seg=3, sub=(3, 0, 3), bulge=(0.004, 0.012, 0.006, 0.004), M=M)


def k_bookshelf(B, p):
    W, D, H = p.get("width", 0.9), p.get("depth", 0.32), p.get("height", 1.8)
    n = int(p.get("shelves", 4))
    t = 0.022
    B.box(-W / 2 + 0.03, -D / 2 + 0.04, 0, W / 2 - 0.03, D / 2 - 0.01, 0.06, "wood", r=0.001)
    for sx in (-1, 1):
        x0 = -W / 2 if sx < 0 else W / 2 - t
        B.box(x0, -D / 2, 0.0, x0 + t, D / 2, H, "wood", r=0.002, grain="z")
    B.box(-W / 2, -D / 2, H - t, W / 2, D / 2, H, "wood", r=0.002, grain="x")
    B.box(-W / 2 + t, D / 2 - 0.01, 0.06, W / 2 - t, D / 2, H - t, "wood", r=0.0, grain="z")
    zs = _lin(0.06, H - t, n + 1)
    for z in zs[:-1]:
        B.box(-W / 2 + t, -D / 2 + 0.005, z, W / 2 - t, D / 2 - 0.01, z + t, "wood", r=0.0015, grain="x")
    if p.get("books", True):
        rng = B.rng
        for z in zs[1:-1]:
            x = -W / 2 + t + 0.02
            stop = W / 2 - t - 0.02 - rng.uniform(0.1, 0.3)
            while x < stop:
                bw = rng.uniform(0.022, 0.045)
                bh = rng.uniform(0.19, 0.27)
                bd = rng.uniform(0.15, 0.21)
                B.box(x, -D / 2 + 0.05, z + t, x + bw, -D / 2 + 0.05 + bd, z + t + bh,
                      rng.choice(["book_a", "book_b", "book_c"]), r=0.0015, seg=1)
                x += bw + 0.001


_FALLBACK.update({"book_a": ((0.55, 0.47, 0.38), 0.7, 0.0, {}), "book_b": ((0.85, 0.82, 0.76), 0.7, 0.0, {}),
                  "book_c": ((0.25, 0.30, 0.32), 0.7, 0.0, {})})


# ------------------------------------------------------------------ kitchen

def _hob(B, cx, cy, z):
    w, d, t = 0.76, 0.51, 0.008
    B.box(cx - w / 2, cy - d / 2, z, cx + w / 2, cy + d / 2, z + t, "glass_black",
          bevel=[("z", 0.012, 2), ("top", 0.002, 2)])
    zt = z + t
    burners = [(-0.2, -0.1, 0.05), (0.2, -0.1, 0.042), (-0.2, 0.12, 0.042), (0.2, 0.12, 0.035)]
    for bx, by, r in burners:
        x, y = cx + bx, cy + by
        B.lathe([(0, zt), (r + 0.012, zt), (r + 0.012, zt + 0.004), (r + 0.004, zt + 0.006), (r * 0.75, zt + 0.006),
                 (r * 0.75, zt + 0.012), (0.012, zt + 0.012), (0, zt + 0.012)], "metal", segs=28, M=T(x, y))
        B.lathe([(0, zt + 0.012), (r * 0.72, zt + 0.012), (r * 0.72, zt + 0.019), (r * 0.6, zt + 0.023), (0, zt + 0.024)],
                "cast_iron", segs=24, M=T(x, y))
        # cast-iron pan support: square ring + 4 fingers
        s = 0.11
        for ang in (0, 90, 180, 270):
            M = T(x, y, 0) @ R("Z", ang)
            B.box(-s, s - 0.008, zt, s, s, zt + 0.026, "cast_iron", r=0.0015, seg=1, M=M)
            B.box(-0.004, r + 0.012, zt + 0.014, 0.004, s - 0.004, zt + 0.032, "cast_iron", r=0.0015, seg=1, M=M)
    for i, kx in enumerate((-0.27, -0.09, 0.09, 0.27)):
        B.cyl(0.018, 0.022, "metal", axis="-y", at=(cx + kx, cy - d / 2 - 0.005, z - 0.03), segs=20, b=0.003)


def k_kitchen_run(B, p):
    L = p.get("length", p.get("width", 3.6))
    D = p.get("depth", 0.6)
    Hw = p.get("height", 0.85)
    uppers = p.get("uppers", True)
    tall = p.get("tall_unit", False)
    chimney = p.get("chimney", p.get("has_hob_at") is not None)
    tall_w = p.get("tall_w", 0.75)
    pl, wt, ft, g = 0.10, 0.02, 0.018, 0.003
    zc1 = Hw - wt
    x0 = -L / 2
    xr = L / 2 - (tall_w if tall else 0.0)
    yF = -D / 2                  # door fronts
    yB = D / 2                   # wall
    sink_at = p.get("has_sink_at")
    hob_at = p.get("has_hob_at")
    # ---- base carcass + plinth
    B.box(x0 + 0.002, yF + 0.07, 0, xr, yB - 0.02, pl, "cabinet", r=0.001)
    if sink_at is not None:      # carcass stops below the under-mount basin in the sink module
        c = x0 + sink_at
        a, b = max(x0, c - 0.399), min(xr, c + 0.399)
        if a > x0:
            B.box(x0, yF + ft + 0.002, pl, a, yB, zc1, "cabinet", r=0.0)
        B.box(a, yF + ft + 0.002, pl, b, yB, zc1 - 0.24, "cabinet", r=0.0)
        if b < xr:
            B.box(b, yF + ft + 0.002, pl, xr, yB, zc1, "cabinet", r=0.0)
    else:
        B.box(x0, yF + ft + 0.002, pl, xr, yB, zc1, "cabinet", r=0.0)
    # ---- modules
    spec = []
    if sink_at is not None:
        c = x0 + sink_at
        spec.append([c - 0.4, c + 0.4, "sink"])
    if hob_at is not None:
        c = x0 + hob_at
        spec.append([c - 0.4, c + 0.4, "hob"])
    spec = sorted([[max(a, x0), min(b, xr), k] for a, b, k in spec])
    mods = []
    cur = x0
    for a, b, k in spec + [[xr, xr, None]]:
        if a - cur > 0.15:
            nm = max(1, int(math.ceil((a - cur) / 0.62)))
            w = (a - cur) / nm
            for i in range(nm):
                mods.append([cur + i * w, cur + (i + 1) * w, "door" if (len(mods) % 3) != 2 else "drawers"])
        elif a - cur > 1e-6 and mods:
            mods[-1][1] = a
        if k:
            mods.append([max(a, cur), b, "drawers" if k == "hob" else "sink"])
            cur = b
    fz0, fz1 = pl + g, zc1 - g
    for a, b, k in mods:
        a1, b1 = a + g / 2, b - g / 2
        if k == "drawers":
            cuts = [fz0, fz0 + 0.30, fz0 + 0.56, fz1]
            for i in range(3):
                _drawer_front(B, a1, b1, cuts[i] + (g / 2 if i else 0), cuts[i + 1] - (g / 2 if i < 2 else 0), yF, ft, "cabinet")
        else:
            nd = 2 if (b - a) > 0.62 else 1
            dw = (b1 - a1 - (nd - 1) * g) / nd
            for i in range(nd):
                da = a1 + i * (dw + g)
                B.box(da, yF, fz0, da + dw, yF + ft, fz1, "cabinet", r=0.0015, grain="z")
                hx = da + dw - 0.045 if (nd == 1 or i == 0) else da + 0.045
                if nd == 2:
                    hx = da + dw - 0.045 if i == 0 else da + 0.045
                _bar_handle(B, hx, yF, fz1 - 0.12, 0.16, "handle", vertical=True, r=0.005, stand=0.028)
    # ---- worktop with sink cut-out
    xs = [x0, xr]
    ys = [yF - 0.01, yB]
    cut = None
    if sink_at is not None:
        c = x0 + sink_at
        cut = (c - 0.38, c + 0.38, -0.21, 0.18)
        xs = sorted(set(xs + [cut[0], cut[1]]))
        ys = sorted(set(ys + [cut[2], cut[3]]))

    def filled(i, j):
        if cut is None:
            return True
        cx = (xs[i] + xs[i + 1]) / 2
        cy = (ys[j] + ys[j + 1]) / 2
        return not (cut[0] < cx < cut[1] and cut[2] < cy < cut[3])

    B.slab_grid(xs, ys, zc1, Hw, filled, "worktop", bevel=0.002, seg=2, grain="x")
    # ---- sink basin (under-mount) + drain + tap
    if cut is not None:
        sx0, sx1, sy0, sy1 = cut
        cxs, cys = (sx0 + sx1) / 2, (sy0 + sy1) / 2
        hw, hd = (sx1 - sx0) / 2, (sy1 - sy0) / 2
        dep = 0.21
        secs = [(zc1 + 0.0005, hw + 0.002, hd + 0.002, 8, cxs, cys), (zc1 - 0.002, hw, hd, 8, cxs, cys),
                (zc1 - dep + 0.03, hw - 0.006, hd - 0.006, 8, cxs, cys), (zc1 - dep + 0.008, hw - 0.018, hd - 0.018, 7, cxs, cys),
                (zc1 - dep, hw - 0.035, hd - 0.035, 6, cxs, cys)]
        B.loft(secs, "metal", n=48, cap0=False, cap1=True)
        B.lathe([(0, zc1 - dep + 0.001), (0.045, zc1 - dep + 0.001), (0.045, zc1 - dep + 0.004), (0, zc1 - dep + 0.004)],
                "metal", segs=24, M=T(cxs, cys + 0.05))
        B.lathe([(0.0, zc1 - dep + 0.0045), (0.03, zc1 - dep + 0.0045)], "cast_iron", segs=24, M=T(cxs, cys + 0.05))
        # gooseneck tap
        tx, ty = cxs, sy1 + 0.055
        B.cyl(0.028, 0.012, "metal", at=(tx, ty, Hw), segs=24, b=0.003)
        B.cyl(0.022, 0.16, "metal", at=(tx, ty, Hw + 0.01), segs=24, b=0.002)
        pts = [(tx, ty, Hw + 0.15)]
        for i in range(1, 21):
            a = PI * i / 20
            pts.append((tx, ty - 0.11 + 0.11 * math.cos(a), Hw + 0.15 + 0.17 * math.sin(a) + (0.0 if i < 20 else 0)))
        pts.append((tx, ty - 0.22, Hw + 0.12))
        B.tube(pts, 0.012, "metal", segs=14)
        B.box(tx + 0.02, ty - 0.008, Hw + 0.10, tx + 0.09, ty + 0.008, Hw + 0.112, "metal", r=0.003, seg=2)
    if hob_at is not None:
        _hob(B, x0 + hob_at, -0.02, Hw)
    # ---- upper cabinets
    zu0, zu1, du = Hw + 0.6, Hw + 0.6 + 0.7, 0.35
    hob_c = x0 + hob_at if hob_at is not None else None
    if uppers:
        segs_ = [(x0, xr)]
        if chimney and hob_c is not None:
            segs_ = [(x0, hob_c - 0.45), (hob_c + 0.45, xr)]
        for a, b in segs_:
            if b - a < 0.2:
                continue
            B.box(a, yB - du + ft + 0.002, zu0, b, yB, zu1, "cabinet", r=0.0)
            nm = max(1, int(math.ceil((b - a) / 0.52)))
            w = (b - a) / nm
            for i in range(nm):
                da, db = a + i * w + g / 2, a + (i + 1) * w - g / 2
                B.box(da, yB - du, zu0 - 0.015, db, yB - du + ft, zu1 - g, "cabinet", r=0.0015, grain="z")
                hx = db - 0.045 if i % 2 == 0 else da + 0.045
                _bar_handle(B, hx, yB - du, zu0 + 0.08, 0.12, "handle", vertical=True, r=0.005, stand=0.028)
    if chimney and hob_c is not None:
        B.box(hob_c - 0.45, yB - 0.50, zu0 + 0.08, hob_c + 0.45, yB, zu0 + 0.16, "metal", bevel=[("all", 0.006, 3)])
        B.box(hob_c - 0.43, yB - 0.48, zu0 + 0.078, hob_c + 0.43, yB - 0.05, zu0 + 0.0805, "cast_iron", r=0.0)
        B.box(hob_c - 0.14, yB - 0.27, zu0 + 0.16, hob_c + 0.14, yB, p.get("ceiling", zu1 + 0.25), "metal",
              bevel=[("z", 0.004, 2)])
        B.box(hob_c - 0.25, yB - 0.505, zu0 + 0.095, hob_c - 0.17, yB - 0.497, zu0 + 0.145, "glass_black", r=0.001)
    # ---- tall fridge unit
    if tall:
        a, b = xr + g / 2, L / 2
        B.box(a + 0.002, yF + 0.07, 0, b - 0.002, yB - 0.02, pl, "cabinet", r=0.001)
        B.box(a, yF + ft + 0.002, pl, b, yB, zu1, "cabinet", r=0.0)
        a1, b1 = a + g / 2, b - g / 2
        zf = [pl + g, pl + 0.66, 1.86, zu1 - g]
        B.box(a1, yF - 0.004, zf[0], b1, yF + ft, zf[1] - g / 2, "metal", bevel=[("all", 0.004, 3)])
        B.box(a1, yF - 0.004, zf[1] + g / 2, b1, yF + ft, zf[2] - g / 2, "metal", bevel=[("all", 0.004, 3)])
        B.box(a1, yF, zf[2] + g / 2, b1, yF + ft, zf[3], "cabinet", r=0.0015, grain="z")
        _bar_handle(B, a1 + 0.05, yF - 0.004, zf[1] - 0.12, 0.24, "handle", vertical=True, r=0.007, stand=0.04)
        _bar_handle(B, a1 + 0.05, yF - 0.004, zf[1] + 0.40, 0.55, "handle", vertical=True, r=0.007, stand=0.04)
        _bar_handle(B, a1 + 0.05, yF, zf[2] + 0.07, 0.12, "handle", vertical=True, r=0.005, stand=0.028)


# ------------------------------------------------------------------ bathroom

def k_wc_wallhung(B, p):
    W, D, H = p.get("width", 0.36), p.get("depth", 0.52), p.get("height", 0.40)
    hw, hd = W / 2, D / 2
    secs = [(H - 0.20, hw * 0.55, hd * 0.42, 3, 0, hd * 0.55),
            (H - 0.17, hw * 0.75, hd * 0.66, 3, 0, hd * 0.32),
            (H - 0.12, hw * 0.93, hd * 0.88, 3, 0, hd * 0.11),
            (H - 0.06, hw, hd * 0.98, 3, 0, hd * 0.02),
            (H - 0.012, hw, hd, 3, 0, 0),
            (H - 0.002, hw * 0.985, hd * 0.99, 3, 0, 0)]
    B.loft(secs, "ceramic", n=48)
    # back block meeting the wall
    B.soft(W * 0.86, 0.14, 0.19, "ceramic", r=0.04, seg=3, sub=(2, 0, 1), M=T(0, hd - 0.07, H - 0.105))
    # seat and closed lid with a shadow line between
    B.loft([(H + 0.001, hw * 0.99, hd * 0.97, 3, 0, -0.005), (H + 0.012, hw * 1.0, hd * 0.98, 3, 0, -0.005),
            (H + 0.016, hw * 0.98, hd * 0.965, 3, 0, -0.005)], "seat", n=48)
    B.loft([(H + 0.019, hw * 0.975, hd * 0.95, 3, 0, -0.008), (H + 0.032, hw * 0.98, hd * 0.955, 3, 0, -0.008),
            (H + 0.040, hw * 0.95, hd * 0.93, 3, 0, -0.008)], "seat", n=48)
    B.box(-0.03, hd - 0.045, H + 0.012, 0.03, hd - 0.01, H + 0.03, "chrome", r=0.004)
    # concealed-cistern flush plate
    B.box(-0.12, hd - 0.01, 0.98, 0.12, hd, 1.14, "chrome", bevel=[("y", 0.006, 2), ("front", 0.002, 1)])
    B.box(-0.11, hd - 0.012, 0.99, -0.002, hd - 0.009, 1.13, "chrome", r=0.0008, seg=1)
    B.box(0.002, hd - 0.012, 0.99, 0.11, hd - 0.009, 1.13, "chrome", r=0.0008, seg=1)


def k_vanity_basin(B, p):
    W, D, H = p.get("width", 0.9), p.get("depth", 0.5), p.get("height", 0.85)
    ft, g = 0.018, 0.003
    zc0 = p.get("cabinet_bottom", 0.45)
    wt = 0.02
    yF, yB = -D / 2, D / 2
    B.box(-W / 2 + 0.005, yF + 0.04, zc0, W / 2 - 0.005, yB, H - wt - 0.002, "cabinet", r=0.0)
    nd = 2 if W > 0.7 else 1
    dw = (W - 0.01 - (nd - 1) * g) / nd
    for i in range(nd):
        a = -W / 2 + 0.005 + i * (dw + g)
        B.box(a, yF + 0.02, zc0, a + dw, yF + 0.02 + ft, H - wt - 0.008, "cabinet", r=0.0015, grain="x")
        _bar_handle(B, a + dw / 2, yF + 0.02, H - wt - 0.05, min(0.2, dw * 0.4), "chrome", vertical=False, r=0.0045, stand=0.025)
    B.box(-W / 2, yF, H - wt, W / 2, yB, H, "worktop", bevel=[("z", 0.003, 2), ("top", 0.002, 2), ("bottom", 0.001, 1)], grain="x")
    # countertop vessel basin
    bw, bd, bh = min(0.52, W * 0.6), 0.36, 0.13
    hw, hd = bw / 2, bd / 2
    cy = -0.02
    z0 = H
    secs = [(z0, hw * 0.92, hd * 0.9, 5, 0, cy), (z0 + 0.012, hw * 0.98, hd * 0.98, 5, 0, cy),
            (z0 + bh - 0.006, hw, hd, 5, 0, cy), (z0 + bh, hw - 0.004, hd - 0.004, 5, 0, cy),
            (z0 + bh - 0.002, hw - 0.009, hd - 0.009, 5, 0, cy), (z0 + bh - 0.012, hw - 0.012, hd - 0.012, 5, 0, cy),
            (z0 + 0.03, hw - 0.022, hd - 0.022, 5, 0, cy), (z0 + 0.016, hw - 0.05, hd - 0.05, 4, 0, cy),
            (z0 + 0.012, hw - 0.09, hd - 0.09, 3, 0, cy)]
    B.loft(secs, "ceramic", n=56, cap0=True, cap1=True)
    B.cyl(0.02, 0.002, "chrome", at=(0, cy, z0 + 0.0125), segs=20, b=0.0008)
    # tall deck mixer
    ty = cy + hd + 0.045
    B.cyl(0.024, 0.008, "chrome", at=(0, ty, z0), segs=24, b=0.002)
    B.cyl(0.017, 0.30, "chrome", at=(0, ty, z0 + 0.006), segs=24, b=0.002)
    pts = [(0, ty, z0 + 0.295), (0, ty - 0.02, z0 + 0.297), (0, ty - 0.14, z0 + 0.297), (0, ty - 0.15, z0 + 0.292)]
    B.tube(pts, 0.011, "chrome", segs=16)
    B.box(-0.005, ty - 0.005, z0 + 0.31, 0.005, ty + 0.075, z0 + 0.318, "chrome", r=0.0025, seg=2)
    if p.get("mirror", True):
        mw = min(W, 0.8)
        mz0, mz1 = H + 0.30, H + 1.15
        B.box(-mw / 2 + 0.04, yB - 0.02, mz0 + 0.04, mw / 2 - 0.04, yB, mz1 - 0.04, "cabinet", r=0.002)
        B.box(-mw / 2, yB - 0.026, mz0, mw / 2, yB - 0.02, mz1, "mirror", bevel=[("y", 0.06, 8), ("front", 0.0015, 1)])


def k_shower_enclosure(B, p):
    W, D, H = p.get("width", 1.0), p.get("depth", 0.9), p.get("height", 2.0)
    finish = p.get("finish", "black")
    prof = "profile" if finish == "black" else "chrome"
    pw = p.get("panel_w", W * 0.8)
    gt = 0.008
    yg = -D / 2 + 0.02
    xw = -W / 2
    B.box(xw + 0.006, yg - gt / 2, 0.012, xw + pw, yg + gt / 2, H, "glass", r=0.001, seg=1, nm=NM_FLAT)
    # wall U-channel, floor channel, stabiliser bar to back wall
    B.box(xw, yg - 0.012, 0, xw + 0.022, yg + 0.012, H, prof, r=0.0015, seg=1)
    B.box(xw, yg - 0.012, 0, xw + pw, yg + 0.012, 0.014, prof, r=0.0015, seg=1)
    bx = xw + pw - 0.10
    B.box(bx - 0.01, yg, H - 0.03, bx + 0.01, D / 2, H - 0.015, prof, r=0.002, seg=2)
    B.box(bx - 0.016, yg - 0.016, H - 0.045, bx + 0.016, yg + 0.016, H - 0.005, prof, r=0.002, seg=2)
    B.box(bx - 0.03, D / 2 - 0.006, H - 0.05, bx + 0.03, D / 2, H + 0.005, prof, r=0.002, seg=2)
    # rain shower: ceiling-height arm from back wall + square head
    hx, hz = xw + W * 0.5, H + 0.18
    hy = D / 2 - 0.32
    B.cyl(0.03, 0.01, "chrome", axis="-y", at=(hx, D / 2, hz + 0.03), segs=20, b=0.002)
    B.tube([(hx, D / 2, hz + 0.03), (hx, hy + 0.02, hz + 0.03), (hx, hy, hz + 0.022), (hx, hy, hz + 0.008)], 0.01, "chrome", segs=14)
    B.box(hx - 0.15, hy - 0.15, hz, hx + 0.15, hy + 0.15, hz + 0.008, "chrome", bevel=[("z", 0.02, 3), ("all", 0.0015, 1)])
    # thermostatic valve on back wall
    vx = xw + W * 0.5
    B.lathe([(0, 0), (0.075, 0), (0.075, 0.006), (0.071, 0.009), (0, 0.009)], "chrome", segs=32,
            M=T(vx, D / 2, 1.10) @ R("X", 90))
    B.cyl(0.02, 0.04, "chrome", axis="-y", at=(vx, D / 2 - 0.009, 1.10), segs=20, b=0.003)
    B.box(vx - 0.004, D / 2 - 0.05, 1.10, vx + 0.004, D / 2 - 0.04, 1.18, "chrome", r=0.002, seg=1)
    # linear floor drain along the back wall
    dx0, dx1 = xw + 0.12, xw + W - 0.12
    dy = D / 2 - 0.08
    B.box(dx0, dy - 0.04, -0.004, dx1, dy + 0.04, 0.002, "chrome", r=0.001, seg=1)
    B.box(dx0 + 0.008, dy - 0.032, -0.01, dx1 - 0.008, dy + 0.032, 0.0015, "cast_iron", r=0.0)
    n = int((dx1 - dx0 - 0.02) / 0.02)
    for i in range(n):
        x = dx0 + 0.015 + i * 0.02
        B.box(x, dy - 0.032, -0.002, x + 0.012, dy + 0.032, 0.0025, "chrome", r=0.0005, seg=1)


def k_towel_rail(B, p):
    W, H = p.get("width", 0.6), p.get("height", 1.1)
    off = p.get("depth", 0.09)
    bars = int(p.get("bars", 2))
    for k in range(bars):
        z = H + k * 0.12
        pts = [(-W / 2, 0, z), (-W / 2, -off + 0.02, z), (-W / 2 + 0.02, -off, z), (W / 2 - 0.02, -off, z),
               (W / 2, -off + 0.02, z), (W / 2, 0, z)]
        B.tube(pts, 0.0095, "chrome", segs=16, cap=False)
        for sx in (-1, 1):
            B.cyl(0.026, 0.012, "chrome", axis="-y", at=(sx * W / 2, 0.0, z), segs=24, b=0.003)


# ------------------------------------------------------------------ lighting

def k_downlight(B, p):
    dia = p.get("width", 0.09)
    ceil = p.get("ceiling", p.get("height", 3.0))
    ri, ro = dia / 2, dia / 2 + 0.012
    B.lathe([(ri, ceil - 0.004), (ro - 0.002, ceil - 0.004), (ro, ceil - 0.0025), (ro, ceil), (ri, ceil)], "trim", segs=40,
            closed=True)
    B.lathe([(ri * 0.55, ceil + 0.04), (ri, ceil - 0.0035)], "shell", segs=40)
    B.lathe([(0, ceil + 0.04), (ri * 0.55, ceil + 0.04)], "lens", segs=40)


def k_pendant_linear(B, p):
    Lp = p.get("width", 1.2)
    ceil = p.get("ceiling", 3.0)
    zb = p.get("height", 1.55)      # underside of the bar above the floor
    w, h = 0.045, 0.05
    B.box(-Lp / 2, -w / 2, zb, Lp / 2, w / 2, zb + h, "metal", bevel=[("x", 0.006, 3), ("all", 0.002, 1)])
    B.box(-Lp / 2 + 0.012, -w / 2 + 0.008, zb - 0.002, Lp / 2 - 0.012, w / 2 - 0.008, zb + 0.004, "diffuser", r=0.001, seg=1)
    for sx in (-1, 1):
        x = sx * (Lp / 2 - 0.15)
        B.cyl(0.0009, ceil - zb - h - 0.012, "metal", at=(x, 0, zb + h), segs=6, b=0.0)
        B.cyl(0.006, 0.012, "metal", at=(x, 0, zb + h), segs=12, b=0.001)
        B.lathe([(0, ceil - 0.014), (0.04, ceil - 0.014), (0.042, ceil - 0.012), (0.042, ceil), (0, ceil)], "metal",
                segs=32, M=T(x, 0))


# ------------------------------------------------------------------ public API

KINDS = {
    "bed": (k_bed, ["frame", "headboard", "mattress", "bedding", "pillow", "throw"]),
    "bedside_table": (k_bedside_table, ["wood", "metal"]),
    "wardrobe": (k_wardrobe, ["carcass", "door", "handle"]),
    "sectional_sofa": (lambda B, p: k_sofa(B, p, True), ["upholstery", "legs"]),
    "sofa_3seat": (lambda B, p: k_sofa(B, p, False), ["upholstery", "legs"]),
    "dining_table": (k_dining_table, ["top", "base"]),
    "rug": (k_rug, ["rug"]),
    "floor_lamp": (k_floor_lamp, ["metal", "shade"]),
    "tv_unit": (k_tv_unit, ["wood", "screen", "metal"]),
    "tv_panel": (lambda B, p: k_tv_panel(B, p), ["screen", "metal"]),
    "curtains": (k_curtains, ["fabric", "track"]),
    "study_desk": (k_study_desk, ["wood", "front", "metal"]),
    "study_chair": (k_study_chair, ["upholstery", "legs", "metal"]),
    "bookshelf": (k_bookshelf, ["wood", "book_a", "book_b", "book_c"]),
    "kitchen_run": (k_kitchen_run, ["cabinet", "worktop", "metal", "glass_black", "handle", "cast_iron"]),
    "wc_wallhung": (k_wc_wallhung, ["ceramic", "seat", "chrome"]),
    "vanity_basin": (k_vanity_basin, ["ceramic", "cabinet", "worktop", "chrome", "mirror"]),
    "shower_enclosure": (k_shower_enclosure, ["glass", "chrome", "profile", "cast_iron"]),
    "towel_rail": (k_towel_rail, ["chrome"]),
    "downlight": (k_downlight, ["trim", "shell", "lens"]),
    "pendant_linear": (k_pendant_linear, ["metal", "diffuser"]),
}


def build(kind, params=None, mats=None, collection=None, name=None):
    """Build one piece. Returns a single mesh object (origin = floor centre of footprint, front -Y)."""
    if kind not in KINDS:
        raise KeyError(f"unknown furniture kind {kind!r}; known: {sorted(KINDS)}")
    params = dict(params or {})
    B = _B(mats or {}, seed=params.get("seed", hash(kind) & 0xFFFF))
    KINDS[kind][0](B, params)
    return B.finish(name or params.get("name", kind), collection=collection)


def tri_count(ob):
    me = ob.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)
