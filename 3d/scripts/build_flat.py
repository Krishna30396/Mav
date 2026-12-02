"""
MAV 3D home builder (Blender 5.x, headless).

    blender -b --factory-startup --python build_flat.py -- <plan.json> <variant> <out.usdz> [--bake] [--preview out.png]

The plan JSON is the single source of truth, in metres, transcribed from the developer's
printed unit plan (see 3d/plans/*.json). Nothing here invents dimensions: walls, openings,
rooms, fixed joinery and furniture placements all come from the plan file.

variant: "bare" (as handed over) | any furniture style key in plan["styles"].

Coordinate system: plan x → Blender X (east), plan y → Blender Y (north), z up.
USD export converts to Y-up for RealityKit.
"""
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PLAN_PATH, VARIANT, OUT = ARGS[0], ARGS[1], ARGS[2]
DO_BAKE = "--bake" in ARGS
PREVIEW = ARGS[ARGS.index("--preview") + 1] if "--preview" in ARGS else None
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
ASSETS = os.path.join(ROOT, "assets")

plan = json.load(open(PLAN_PATH, encoding="utf-8"))
# shared material library and per-plan furnishing files merge in when the plan omits them
for extra in plan.get("include", []) + ["materials.json"]:
    ep = os.path.join(os.path.dirname(PLAN_PATH), extra)
    if os.path.exists(ep):
        for k, v in json.load(open(ep, encoding="utf-8")).items():
            if isinstance(v, dict) and isinstance(plan.get(k), dict):
                plan[k] = {**v, **plan[k]}
            else:
                plan.setdefault(k, v)
H = plan.get("wall_height", 3.0)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"

# ---------------------------------------------------------------- materials

_mat_cache = {}


def tex_path(tex_id, kind):
    """Find a Poly Haven texture map file (diff / nor_gl / rough / arm) in assets/textures/<id>/."""
    d = os.path.join(ASSETS, "textures", tex_id)
    if not os.path.isdir(d):
        return None
    for f in sorted(os.listdir(d)):
        fl = f.lower()
        if kind == "diff" and ("_diff_" in fl or "_diffuse" in fl or "_col" in fl) and fl.endswith((".jpg", ".png")):
            return os.path.join(d, f)
        if kind == "nor" and "nor_gl" in fl and fl.endswith((".jpg", ".png")):
            return os.path.join(d, f)
        if kind == "rough" and "_rough" in fl and fl.endswith((".jpg", ".png")):
            return os.path.join(d, f)
    return None


def material(key):
    """Materials are defined in plan["materials"][key]: {color, roughness, metallic, texture, scale_m}."""
    if key in _mat_cache:
        return _mat_cache[key]
    spec = plan["materials"][key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = spec.get("roughness", 0.6)
    bsdf.inputs["Metallic"].default_value = spec.get("metallic", 0.0)
    c = spec.get("color", [0.8, 0.8, 0.8])
    bsdf.inputs["Base Color"].default_value = (*[v ** 2.2 if spec.get("srgb", True) else v for v in c], 1)
    if spec.get("transmission"):
        bsdf.inputs["Transmission Weight"].default_value = spec["transmission"]
        bsdf.inputs["Alpha"].default_value = spec.get("alpha", 0.25)
        m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    if spec.get("normal_texture") and not spec.get("texture"):
        coord = nt.nodes.new("ShaderNodeTexCoord"); mapping = nt.nodes.new("ShaderNodeMapping")
        s_ = 1.0 / spec.get("scale_m", 1.0); mapping.inputs["Scale"].default_value = (s_, s_, s_)
        nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
        p_ = tex_path(spec["normal_texture"], "nor")
        if p_:
            t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(p_, check_existing=True)
            t.image.colorspace_settings.name = "Non-Color"
            nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = spec.get("normal_scale", 0.4)
            nt.links.new(mapping.outputs["Vector"], t.inputs["Vector"]); nt.links.new(t.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    tid = spec.get("texture")
    if tid:
        coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        s = 1.0 / spec.get("scale_m", 1.0)
        mapping.inputs["Scale"].default_value = (s, s, s)
        nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
        for kind, inp, non_color in (("diff", "Base Color", False), ("rough", "Roughness", True)):
            p = tex_path(tid, kind)
            if p:
                t = nt.nodes.new("ShaderNodeTexImage")
                t.image = bpy.data.images.load(p, check_existing=True)
                if non_color:
                    t.image.colorspace_settings.name = "Non-Color"
                nt.links.new(mapping.outputs["Vector"], t.inputs["Vector"])
                if kind == "diff" and spec.get("tint"):
                    mix = nt.nodes.new("ShaderNodeMix")
                    mix.data_type = "RGBA"
                    mix.blend_type = "MULTIPLY"
                    mix.inputs["Factor"].default_value = 1.0
                    mix.inputs[7].default_value = (*spec["tint"], 1)
                    nt.links.new(t.outputs["Color"], mix.inputs[6])
                    nt.links.new(mix.outputs[2], bsdf.inputs[inp])
                else:
                    nt.links.new(t.outputs["Color"], bsdf.inputs[inp])
        p = tex_path(tid, "nor")
        if p:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(p, check_existing=True)
            t.image.colorspace_settings.name = "Non-Color"
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nt.links.new(mapping.outputs["Vector"], t.inputs["Vector"])
            nt.links.new(t.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    _mat_cache[key] = m
    return m


# ---------------------------------------------------------------- geometry helpers

def collection(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in scene.collection.children:
        scene.collection.children.link(c)
    return c


def mesh_obj(name, bm, mat_key, coll, world_uv=True):
    """bmesh → object. world_uv: planar UVs in metres so textures keep real-world scale."""
    if world_uv:
        uv = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                co = l.vert.co
                l[uv].uv = (co.y, co.z) if ax == 0 else (co.x, co.z) if ax == 1 else (co.x, co.y)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    if mat_key:
        ob.data.materials.append(material(mat_key))
    coll.objects.link(ob)
    return ob


def box_bm(bm, x0, y0, z0, x1, y1, z1):
    vs = [bm.verts.new(v) for v in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                                    (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([vs[i] for i in f])


def oriented_box(bm, a, b, t, z0, z1, s0, s1):
    """Box along segment a→b from distance s0..s1, thickness t centred on the line."""
    a, b = Vector((*a, 0)), Vector((*b, 0))
    d = (b - a).normalized()
    n = Vector((-d.y, d.x, 0)) * (t / 2)
    p0, p1 = a + d * s0, a + d * s1
    q = [p0 - n, p1 - n, p1 + n, p0 + n]
    vs = [bm.verts.new((p.x, p.y, z0)) for p in q] + [bm.verts.new((p.x, p.y, z1)) for p in q]
    for f in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([vs[i] for i in f])


# ---------------------------------------------------------------- shell

shell = collection("Shell")
walls_bm = bmesh.new()
if "wall_boxes" in plan:
    # Raster-derived wall boxes (make_*_plan.py): adjacent, non-overlapping. Merge shared
    # verts, delete the interior faces two boxes share, then dissolve coplanar splits.
    CUT = float(os.environ.get("MAV_CUT", "0") or 0)
    for x0, y0, z0, x1, y1, z1 in plan["wall_boxes"]:
        if CUT and z0 >= CUT:
            continue
        box_bm(walls_bm, x0, y0, z0, x1, y1, min(z1, CUT) if CUT else z1)
    bmesh.ops.remove_doubles(walls_bm, verts=walls_bm.verts, dist=0.0005)
    seen = {}
    for f in walls_bm.faces:
        key = frozenset(v.index for v in f.verts)
        seen.setdefault(key, []).append(f)
    bmesh.ops.delete(walls_bm, geom=[f for fs in seen.values() if len(fs) > 1 for f in fs], context="FACES_ONLY")
    bmesh.ops.dissolve_limit(walls_bm, angle_limit=0.001, verts=walls_bm.verts, edges=walls_bm.edges)
    bmesh.ops.recalc_face_normals(walls_bm, faces=walls_bm.faces)
    walls = mesh_obj("Walls", walls_bm, "wall_paint", shell)
    plan["walls"] = []
for w in plan.get("walls", []) if "wall_boxes" not in plan else []:
    a, b, t = w["a"], w["b"], w.get("t", plan.get("wall_t_int", 0.115))
    L = (Vector(b) - Vector(a)).length
    ext = t / 2 if w.get("extend", True) else 0.0  # overlap corners; unioned below
    cuts = sorted(w.get("openings", []), key=lambda o: o["offset"])
    s = -ext
    for o in cuts:
        o0, o1 = o["offset"], o["offset"] + o["width"]
        if o0 > s:
            oriented_box(walls_bm, a, b, t, 0, H, s, o0)
        sill = o.get("sill", 0.0)
        head = o.get("head", 2.1 if o["type"] == "door" else 2.4)
        if sill > 0:
            oriented_box(walls_bm, a, b, t, 0, sill, o0, o1)
        if head < H:
            oriented_box(walls_bm, a, b, t, head, H, o0, o1)
        s = o1
    if s < L + ext:
        oriented_box(walls_bm, a, b, t, 0, H, s, L + ext)
if "wall_boxes" not in plan:
    walls = mesh_obj("Walls", walls_bm, "wall_paint", shell)
    # Overlapping boxes at corners render black seams (coincident faces). Make them one solid:
    # split into loose parts, then union them with an exact Boolean against a collection.
    bpy.ops.object.select_all(action="DESELECT")
    walls.select_set(True)
    bpy.context.view_layer.objects.active = walls
    bpy.ops.mesh.separate(type="LOOSE")
    parts = [o for o in bpy.context.selected_objects]
    base = parts[0]
    tmp = bpy.data.collections.new("WallParts")
    scene.collection.children.link(tmp)
    for o in parts[1:]:
        for c in o.users_collection:
            c.objects.unlink(o)
        tmp.objects.link(o)
    mod = base.modifiers.new("Union", "BOOLEAN")
    mod.operation = "UNION"
    mod.operand_type = "COLLECTION"
    mod.collection = tmp
    mod.solver = "EXACT"
    bpy.context.view_layer.objects.active = base
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for o in list(tmp.objects):
        bpy.data.objects.remove(o)
    bpy.data.collections.remove(tmp)
    base.name = "Walls"
    walls = base
    # re-project metre UVs on the unioned mesh
    bm = bmesh.new(); bm.from_mesh(walls.data)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            co = l.vert.co
            l[uv].uv = (co.y, co.z) if ax == 0 else (co.x, co.z) if ax == 1 else (co.x, co.y)
    bm.to_mesh(walls.data); bm.free()

# Floors per room (finish from plan), slightly inset under skirting
for r in plan["rooms"]:
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0.0)) for x, y in r["poly"]]
    bm.faces.new(vs)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh_obj(f"Floor_{r['id']}", bm, r.get("floor", "floor_marble"), shell)
    # skirting band (8 cm), offset 6 mm into the room
    if r.get("skirting", r.get("kind") != "out"):
        bm = bmesh.new()
        poly = r["poly"]
        def _shared(p, q):
            ax = 0 if abs(p[0] - q[0]) < 1e-3 else 1          # constant coordinate of this edge
            v = p[ax]; lo, hi = sorted((p[1 - ax], q[1 - ax]))
            for o in plan["rooms"]:
                if o is r:
                    continue
                op = o["poly"]
                for j in range(len(op)):
                    a_, b_ = op[j], op[(j + 1) % len(op)]
                    if abs(a_[ax] - v) < 0.01 and abs(b_[ax] - v) < 0.01:
                        olo, ohi = sorted((a_[1 - ax], b_[1 - ax]))
                        if min(hi, ohi) - max(lo, olo) > 0.3:
                            return True
            return False
        for i in range(len(poly)):
            p, q = poly[i], poly[(i + 1) % len(poly)]
            if _shared(p, q):
                continue
            oriented_box(bm, p, q, 0.012, 0, 0.08, 0, (Vector(q) - Vector(p)).length)
        mesh_obj(f"Skirting_{r['id']}", bm, plan.get("skirting_material", "skirting"), shell, world_uv=False)

# Window glass + frames, door leaves
fittings = collection("Openings")
for w in plan["walls"]:
    a, b, t = Vector((*w["a"], 0)), Vector((*w["b"], 0)), w.get("t", plan.get("wall_t_int", 0.115))
    d = (b - a).normalized()
    for o in w.get("openings", []):
        if o["type"] == "window":
            sill, head = o.get("sill", 0.9), o.get("head", 2.4)
            bm = bmesh.new()
            oriented_box(bm, w["a"], w["b"], 0.012, sill, head, o["offset"], o["offset"] + o["width"])
            mesh_obj(f"Glass_{o.get('id', len(fittings.objects))}", bm, "glass", fittings, world_uv=False)
            bm = bmesh.new()  # 50 mm aluminium frame
            f = 0.05
            for (s0, s1, z0, z1) in [(o["offset"], o["offset"] + f, sill, head),
                                     (o["offset"] + o["width"] - f, o["offset"] + o["width"], sill, head),
                                     (o["offset"], o["offset"] + o["width"], sill, sill + f),
                                     (o["offset"], o["offset"] + o["width"], head - f, head)]:
                oriented_box(bm, w["a"], w["b"], 0.07, z0, z1, s0, s1)
            mid = o.get("mullions", 1)
            for k in range(1, mid + 1):
                s = o["offset"] + o["width"] * k / (mid + 1)
                oriented_box(bm, w["a"], w["b"], 0.06, sill, head, s - 0.02, s + 0.02)
            mesh_obj(f"WindowFrame_{o.get('id', '')}", bm, "aluminium", fittings, world_uv=False)
        elif o["type"] == "door" and o.get("leaf", True):
            bm = bmesh.new()
            head = o.get("head", 2.1)
            oriented_box(bm, w["a"], w["b"], 0.04, 0, head - 0.005, o["offset"] + 0.01, o["offset"] + o["width"] - 0.01)
            ob = mesh_obj(f"Door_{o.get('id', '')}", bm, o.get("material", "door_wood"), fittings)
            # swing the leaf open around its hinge so rooms read clearly from above
            hinge = a + d * (o["offset"] + (o["width"] if o.get("hinge") == "right" else 0))
            ang = math.radians(o.get("open_deg", 80)) * (1 if o.get("swing", "in") == "in" else -1)
            ob.location = hinge
            me = ob.data
            for v in me.vertices:
                v.co -= hinge
            ob.rotation_euler[2] = ang

# Raster-plan openings: rect = the wall's footprint at the opening.
def _span(o):
    x0, y0, x1, y1 = o["rect"]
    if o["axis"] == "x":   # wall runs along x
        return (x0, x1), (y0, y1), 0
    return (y0, y1), (x0, x1), 1


def _seg_box(bm, along, across, z0, z1, o):
    """Box using along-range on the wall axis and across-range through the wall."""
    if o["axis"] == "x":
        box_bm(bm, along[0], across[0], z0, along[1], across[1], z1)
    else:
        box_bm(bm, across[0], along[0], z0, across[1], along[1], z1)


for o in plan.get("openings", []):
    along, across, _ = _span(o)
    mid = (across[0] + across[1]) / 2
    z0, z1 = o["z0"], o["z1"]
    _cut = float(os.environ.get("MAV_CUT", "0") or 0)
    if _cut:
        if z0 >= _cut:
            continue
        z1 = min(z1, _cut)
    L = along[1] - along[0]
    if o["kind"] in ("window", "vent", "slider"):
        bm = bmesh.new()
        _seg_box(bm, along, (mid - 0.006, mid + 0.006), z0 + 0.03, z1 - 0.03, o)
        mesh_obj(f"Glass_{o['id']}", bm, "glass", fittings, world_uv=False)
        bm = bmesh.new()
        f, ft = 0.05, 0.07
        acr = (mid - ft / 2, mid + ft / 2)
        _seg_box(bm, (along[0], along[0] + f), acr, z0, z1, o)
        _seg_box(bm, (along[1] - f, along[1]), acr, z0, z1, o)
        _seg_box(bm, along, acr, z0, z0 + f, o)
        _seg_box(bm, along, acr, z1 - f, z1, o)
        panels = max(1, round(L / (1.2 if o["kind"] == "slider" else 1.0)))
        for k in range(1, panels):
            s = along[0] + L * k / panels
            _seg_box(bm, (s - 0.025, s + 0.025), acr, z0, z1, o)
        if o["kind"] == "window" and z1 - z0 > 1.2:   # transom
            _seg_box(bm, along, acr, z1 - 0.45, z1 - 0.41, o)
        mesh_obj(f"Frame_{o['id']}", bm, "aluminium", fittings, world_uv=False)
    elif o["kind"] == "door":
        bm = bmesh.new()
        lt = 0.042
        if o["axis"] == "x":
            box_bm(bm, 0.0, -lt / 2, 0.0, L - 0.02, lt / 2, z1 - 0.008)
        else:
            box_bm(bm, -lt / 2, 0.0, 0.0, lt / 2, L - 0.02, z1 - 0.008)
        ob = mesh_obj(f"Door_{o['id']}", bm, o.get("material", "door_wood"), fittings)
        if o["axis"] == "x":
            ob.location = (along[0] + 0.01, mid, 0)
            ob.rotation_euler[2] = math.radians(-82 if o.get("hinge") != "right" else 82)
        else:
            ob.location = (mid, along[0] + 0.01, 0)
            ob.rotation_euler[2] = math.radians(82 if o.get("hinge") != "right" else -82)
        # 12 mm frame / architrave around the opening
        bm = bmesh.new()
        _seg_box(bm, (along[0], along[0] + 0.04), across, 0, z1, o)
        _seg_box(bm, (along[1] - 0.04, along[1]), across, 0, z1, o)
        _seg_box(bm, along, across, z1, z1 + 0.04, o)
        mesh_obj(f"DoorFrame_{o['id']}", bm, "door_frame", fittings, world_uv=False)

for k, (x0, y0, x1, y1) in enumerate(plan.get("railings", [])):
    bm = bmesh.new()
    box_bm(bm, x0, y0, 0.0, x1, y1, 1.08)
    mesh_obj(f"Balustrade_{k}", bm, "glass", fittings, world_uv=False)
    bm = bmesh.new()
    pad = 0.015
    box_bm(bm, x0 - pad, y0 - pad, 1.08, x1 + pad, y1 + pad, 1.11)
    mesh_obj(f"Handrail_{k}", bm, "aluminium", fittings, world_uv=False)

# Fixed joinery (kitchen counters, vanities, wardrobes) — part of the handover shell
joinery = collection("Joinery")
for j in plan.get("joinery", []):
    bm = bmesh.new()
    x0, y0, x1, y1 = j["rect"]
    box_bm(bm, x0, y0, j.get("z0", 0.0), x1, y1, j["z1"])
    mesh_obj(j["id"], bm, j["material"], joinery)

# ---------------------------------------------------------------- placement helpers

PXF = plan.get("px_frame")


def place_xy(item):
    """Plan position in metres: either 'pos' (m) or 'px' (image pixels via px_frame)."""
    if "px" in item and PXF:
        px, py = item["px"]
        return (px - PXF["x0"]) / PXF["scale"], (PXF["y0"] - py) / PXF["scale"]
    return tuple(item["pos"])


# Light fittings (tappable in the app; object names are stable IDs read by the app)
fixtures = collection("Fixtures")
for fx in plan.get("fixtures", []):
    x, y = place_xy(fx)
    z = fx.get("z", H - 0.02)
    if fx["type"] == "downlight":
        bpy.ops.mesh.primitive_cylinder_add(radius=fx.get("r", 0.05), depth=0.02, location=(x, y, z))
    elif fx["type"] == "pendant":
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=fx.get("r", 0.22), depth=0.22, location=(x, y, z))
    elif fx["type"] == "panel":
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
        bpy.context.object.scale = (fx.get("w", 0.6), fx.get("d", 0.6), 0.025)
        bpy.ops.object.transform_apply(scale=True)
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=fx.get("r", 0.12), location=(x, y, z))
    ob = bpy.context.object
    ob.name = fx["id"]
    for c in ob.users_collection:
        c.objects.unlink(ob)
    fixtures.objects.link(ob)
    ob.data.materials.append(material(fx.get("material", "fixture_white")))
    if fx["type"] == "pendant":
        top = H
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.004, depth=top - z, location=(x, y, (top + z) / 2))
        cord = bpy.context.object
        cord.name = fx["id"] + "_cord"
        for c in cord.users_collection:
            c.objects.unlink(cord)
        fixtures.objects.link(cord)
        cord.data.materials.append(material("metal_dark"))

# ---------------------------------------------------------------- furniture (per style)

def import_model(asset_id):
    """Import a Poly Haven glTF as one joined object, origin at its floor centre."""
    d = os.path.join(ASSETS, "models", asset_id)
    gl = next((os.path.join(d, f) for f in os.listdir(d) if f.endswith((".gltf", ".glb"))), None) if os.path.isdir(d) else None
    if not gl:
        print("MISSING_ASSET", asset_id)
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=gl)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    if not meshes:
        return None
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    for o in new:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bb = [Vector(c) for c in ob.bound_box]
    off = Vector(((min(v.x for v in bb) + max(v.x for v in bb)) / 2, (min(v.y for v in bb) + max(v.y for v in bb)) / 2, min(v.z for v in bb)))
    for v in ob.data.vertices:
        v.co -= off
    ob.location = (0, 0, 0)
    for c in ob.users_collection:
        c.objects.unlink(ob)
    return ob


flib = None
try:
    sys.path.insert(0, HERE)
    import furniture_lib as flib
except Exception as e:  # library still being written
    print("NO_FURNITURE_LIB", e)

furn = collection("Furniture")
fixed_coll = collection("Fitted")
styles = plan.get("styles", {})
style = styles.get(VARIANT) or (styles.get("contemporary") if styles else None)
roles = (style or {}).get("roles", {})
cache = {}
for item in plan.get("furniture", []):
    if item.get("skip"):
        continue
    if VARIANT == "bare" and not item.get("fixed"):
        continue
    target = fixed_coll if item.get("fixed") else furn
    x, y = place_xy(item)
    ob = None
    if "kind" in item:
        if flib is None:
            continue
        mats = {r: material(k) for r, k in roles.items() if k in plan["materials"]}
        try:
            ob = flib.build(item["kind"], dict(item.get("params", {})), mats)
        except Exception as e:
            print("KIND_FAILED", item["id"], item["kind"], e)
            continue
        for c in ob.users_collection:
            c.objects.unlink(ob)
    else:
        aid = (style or {}).get("swap", {}).get(item["asset"], item["asset"])
        if aid not in cache:
            cache[aid] = import_model(aid)
        src = cache[aid]
        if src is None:
            continue
        ob = src.copy()
        ob.data = src.data
    ob.name = item["id"]
    ob.location = (x, y, item.get("z", 0.0))
    ob.rotation_euler = (0, 0, math.radians(item.get("rot", 0)))
    if "scale" in item:
        ob.scale = (item["scale"],) * 3
    target.objects.link(ob)

# ---------------------------------------------------------------- section cut / ceiling (stills)
_CUT = float(os.environ.get("MAV_CUT", "0") or 0)
if _CUT:
    bpy.context.view_layer.update()   # matrix_world must reflect the placements set above
    for cname in ("Furniture", "Fitted", "Joinery"):
        c = bpy.data.collections.get(cname)
        if not c:
            continue
        for ob in list(c.objects):
            if ob.type != "MESH":
                continue
            ob.data = ob.data.copy()
            ob.data.transform(ob.matrix_world)
            ob.matrix_world = Matrix.Identity(4)
            bm = bmesh.new(); bm.from_mesh(ob.data)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, _CUT + 0.02),
                                   plane_no=(0, 0, 1), clear_outer=True)
            bm.to_mesh(ob.data); bm.free()
    for ob in list(bpy.data.collections["Fixtures"].objects):
        bpy.data.objects.remove(ob)
if os.environ.get("MAV_CEILING"):
    ceil = collection("Ceiling")
    _ax = [p_[0] for r in plan["rooms"] for p_ in r["poly"]]; _ay = [p_[1] for r in plan["rooms"] for p_ in r["poly"]]
    bm = bmesh.new(); box_bm(bm, min(_ax) - 0.3, min(_ay) - 0.3, H - 0.001, max(_ax) + 0.3, max(_ay) + 0.3, H + 0.2)
    mesh_obj("Ceiling", bm, "ceiling_white", ceil, world_uv=False)
    for r in plan["rooms"]:
        if r.get("kind") == "out":
            continue
        xs = [p_[0] for p_ in r["poly"]]; ys = [p_[1] for p_ in r["poly"]]
        # soft architectural light per room (cove / panel equivalent)
        w, d = max(xs) - min(xs), max(ys) - min(ys)
        L = bpy.data.lights.new(f"Area_{r['id']}", "AREA"); L.shape = "RECTANGLE"
        L.size, L.size_y = w * 0.7, d * 0.7
        L.energy = float(os.environ.get("MAV_ROOMLIGHT", "38")) * w * d
        L.color = (1.0, 0.93, 0.84)
        lo = bpy.data.objects.new(f"Area_{r['id']}", L); lo.location = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, H - 0.05)
        ceil.objects.link(lo)

# ---------------------------------------------------------------- lighting, preview, bake, export

world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
hdri_dir = os.path.join(ASSETS, "hdris")
hdri = next((os.path.join(hdri_dir, f) for f in os.listdir(hdri_dir) if f.endswith((".hdr", ".exr"))), None) if os.path.isdir(hdri_dir) else None
if hdri:
    env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(hdri)
    world.node_tree.links.new(env.outputs["Color"], world.node_tree.nodes["Background"].inputs["Color"])
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = plan.get("hdri_strength", 1.0)
    wn = world.node_tree.nodes; wl = world.node_tree.links
    lp = wn.new("ShaderNodeLightPath"); plain = wn.new("ShaderNodeBackground")
    plain.inputs["Color"].default_value = (0.86, 0.84, 0.81, 1); plain.inputs["Strength"].default_value = 1.0
    mix = wn.new("ShaderNodeMixShader"); out = wn["World Output"]
    wl.new(wn["Background"].outputs["Background"], mix.inputs[1]); wl.new(plain.outputs["Background"], mix.inputs[2])
    wl.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"]); wl.new(mix.outputs["Shader"], out.inputs["Surface"])
sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy = plan.get("sun_energy", 3.0)
sun.rotation_euler = [math.radians(v) for v in plan.get("sun_rot", [50, 0, 135])]
scene.collection.objects.link(sun)

if PREVIEW:
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    scene.collection.objects.link(cam)
    xs = [p[0] for r in plan["rooms"] for p in r["poly"]]
    ys = [p[1] for r in plan["rooms"] for p in r["poly"]]
    c = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, 0))
    span = max(max(xs) - min(xs), max(ys) - min(ys))
    cam.location = c + Vector((span * 0.55, -span * 0.85, span * 1.05))
    cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 30
    if os.environ.get("MAV_CAM"):
        x_, y_, z_, tx, ty, tz, lens = [float(v) for v in os.environ["MAV_CAM"].split(",")]
        cam.location = Vector((x_, y_, z_))
        cam.rotation_euler = (Vector((tx, ty, tz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
    if os.environ.get("MAV_TOPVIEW"):
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = span * 1.08
        cam.location = c + Vector((0, 0, 30))
        cam.rotation_euler = (0, 0, 0)
    scene.camera = cam
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(os.environ.get("MAV_SAMPLES", 48))
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast" if "AgX - Medium High Contrast" in [l.name for l in []] else "None"
    scene.cycles.max_bounces = 6
    scene.render.film_transparent = False
    scene.render.resolution_x, scene.render.resolution_y = [int(v) for v in os.environ.get("MAV_RES", "1600x1100").split("x")]
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print("PREVIEW_OK", PREVIEW)

os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
if not os.environ.get("MAV_NOEXPORT"):
    bpy.ops.wm.usd_export(filepath=OUT, export_materials=True)
    print("USDZ_OK", OUT, os.path.getsize(OUT))
