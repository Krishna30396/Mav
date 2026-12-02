"""
Preview / QA for furniture_lib (Blender 5.x, headless).

    blender -b --factory-startup --python test_furniture.py -- check            # build every kind, tri counts
    blender -b --factory-startup --python test_furniture.py -- 1 [2 3 4] [--samples 16] [--res 800x600]

Scenes: 1 bedroom set, 2 living + dining, 3 kitchen + bath, 4 kid's study + lights.
Writes build/furniture_preview_<n>.png. Real 2k textures from assets/textures are assigned to roles.
"""
import bpy, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import furniture_lib as FL  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, ".."))
ASSETS = os.path.join(ROOT, "assets")
BUILD = os.path.join(ROOT, "build")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["check"]


def opt(name, default):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


SAMPLES = int(opt("--samples", 16))
RES = [int(v) for v in opt("--res", "800x600").split("x")]


# ------------------------------------------------------------------ materials

def tex_file(tid, kind):
    d = os.path.join(ASSETS, "textures", tid)
    if not os.path.isdir(d):
        return None
    for f in sorted(os.listdir(d)):
        fl = f.lower()
        if kind == "diff" and "_diff_" in fl:
            return os.path.join(d, f)
        if kind == "nor" and "nor_gl" in fl:
            return os.path.join(d, f)
        if kind == "rough" and "_rough_" in fl:
            return os.path.join(d, f)
    return None


def pbr(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, tex=None, size=(1.0, 1.0), tint=None, desat=False,
        nstr=0.6, coat=0.0, transmission=0.0, alpha=1.0, emit=0.0, rough_mul=1.0):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*[c ** 2.2 for c in color], 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.05
    if transmission:
        b.inputs["Transmission Weight"].default_value = transmission
        b.inputs["Alpha"].default_value = alpha
    if emit:
        b.inputs["Emission Color"].default_value = (1, 0.95, 0.85, 1)
        b.inputs["Emission Strength"].default_value = emit
    if tex and tex_file(tex, "diff"):
        uv = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1 / size[0], 1 / size[1], 1)
        nt.links.new(uv.outputs["UV"], mp.inputs["Vector"])

        def img(kind, noncolor):
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(tex_file(tex, kind), check_existing=True)
            if noncolor:
                t.image.colorspace_settings.name = "Non-Color"
            nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
            return t

        d = img("diff", False)
        out = d.outputs["Color"]
        if desat or tint:
            hs = nt.nodes.new("ShaderNodeHueSaturation")
            hs.inputs["Saturation"].default_value = 0.0 if desat else 1.0
            nt.links.new(out, hs.inputs["Color"])
            out = hs.outputs["Color"]
            if tint:
                vm = nt.nodes.new("ShaderNodeVectorMath")
                vm.operation = "MULTIPLY"
                nt.links.new(out, vm.inputs[0])
                vm.inputs[1].default_value = [c ** 2.2 * 1.6 for c in tint]
                out = vm.outputs["Vector"]
        nt.links.new(out, b.inputs["Base Color"])
        if tex_file(tex, "rough"):
            r = img("rough", True)
            if rough_mul != 1.0:
                mm = nt.nodes.new("ShaderNodeMath")
                mm.operation = "MULTIPLY"
                mm.inputs[1].default_value = rough_mul
                nt.links.new(r.outputs["Color"], mm.inputs[0])
                nt.links.new(mm.outputs[0], b.inputs["Roughness"])
            else:
                nt.links.new(r.outputs["Color"], b.inputs["Roughness"])
        if tex_file(tex, "nor"):
            n = img("nor", True)
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = nstr
            nt.links.new(n.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def make_mats():
    walnut = pbr("walnut", tex="american_walnut_veneer", size=(1.0, 1.0), rough_mul=0.8, tint=(0.62, 0.42, 0.28), desat=True)
    oak = pbr("oak", tex="white_oak_veneer", size=(0.5, 0.5))
    marble = pbr("marble", tex="marble_01", size=(1.5, 1.5), coat=0.4, rough_mul=0.5)
    boucle = pbr("boucle", tex="wool_boucle", size=(0.31, 0.39), tint=(0.86, 0.82, 0.75), desat=True, nstr=1.0)
    linen_w = pbr("linen_white", tex="rough_linen", size=(0.27, 0.27), tint=(0.95, 0.94, 0.91), desat=True, nstr=0.5)
    linen_t = pbr("linen_taupe", tex="rough_linen", size=(0.27, 0.27), tint=(0.70, 0.63, 0.55), desat=True, nstr=0.8)
    linen_c = pbr("linen_curtain", tex="rough_linen", size=(0.27, 0.27), tint=(0.90, 0.87, 0.81), desat=True, nstr=0.4)
    herring = pbr("herringbone", tex="poly_wool_herringbone", size=(0.27, 0.28), tint=(0.62, 0.40, 0.28), desat=True, nstr=0.8)
    rugm = pbr("rug", tex="poly_wool_herringbone", size=(0.54, 0.56), tint=(0.80, 0.77, 0.72), desat=True, nstr=1.0)
    leather = pbr("leather", tex="leather_white", size=(0.3, 0.3), tint=(0.78, 0.72, 0.64), desat=True)
    terrazzo = pbr("terrazzo", tex="terrazzo_tiles", size=(2.0, 2.0), coat=0.3)
    brass = pbr("brass", (0.80, 0.64, 0.40), 0.28, 1.0)
    black = pbr("black_metal", (0.06, 0.06, 0.06), 0.4, 1.0)
    chrome = pbr("chrome", (0.93, 0.93, 0.93), 0.06, 1.0)
    steel = pbr("steel", (0.78, 0.78, 0.77), 0.22, 1.0)
    lacquer = pbr("lacquer_sage", (0.62, 0.64, 0.58), 0.45)
    carcass = pbr("carcass", (0.86, 0.85, 0.82), 0.6)
    ceramic = pbr("ceramic", (0.95, 0.95, 0.94), 0.1, coat=0.6)
    glass = pbr("glass", (0.95, 0.98, 0.98), 0.0, transmission=1.0, alpha=0.35)
    gblack = pbr("glass_black", (0.01, 0.01, 0.012), 0.04, coat=1.0)
    mirror = pbr("mirror", (0.97, 0.97, 0.97), 0.0, 1.0)
    shade = pbr("shade", tex="rough_linen", size=(0.27, 0.27), tint=(0.93, 0.89, 0.80), desat=True, nstr=0.3)
    return {
        "frame": walnut, "headboard": linen_t, "mattress": linen_w, "bedding": linen_w, "pillow": linen_w,
        "pillow_front": pbr("linen_sand", tex="rough_linen", size=(0.27, 0.27), tint=(0.80, 0.72, 0.62), desat=True, nstr=0.8), "throw": herring,
        "wood": walnut, "metal": brass, "carcass": carcass, "door": oak, "handle": black,
        "upholstery": pbr("linen_greige", tex="rough_linen", size=(0.27, 0.27), tint=(0.80, 0.76, 0.70), desat=True, nstr=0.9), "legs": black, "top": terrazzo, "base": black, "rug": rugm, "shade": shade,
        "screen": gblack, "fabric": linen_c, "track": steel, "front": pbr("white_matte", (0.92, 0.91, 0.88), 0.5),
        "cabinet": lacquer, "worktop": marble, "glass_black": gblack, "cast_iron": black,
        "ceramic": ceramic, "glass": glass, "chrome": chrome, "profile": black, "mirror": mirror,
        "trim": pbr("trim", (0.95, 0.95, 0.95), 0.4), "lens": pbr("lens", (1, 1, 1), 0.3, emit=3.0),
        "diffuser": pbr("diffuser", (1, 1, 1), 0.3, emit=3.0), "shell": pbr("refl", (0.9, 0.9, 0.9), 0.15, 1.0),
        "_kitchen_metal": steel, "_leather": leather, "_terrazzo": terrazzo,
    }


# ------------------------------------------------------------------ scene

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def place(kind, params, mats, loc, rot=0.0):
    ob = FL.build(kind, params, mats)
    ob.location = loc
    ob.rotation_euler[2] = math.radians(rot)
    return ob


def stage(floor_mat, wall_y=None, wall_x=None, wall_mat=None, size=14):
    me = bpy.data.meshes.new("floor")
    s = size / 2
    me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    me.uv_layers.new()
    for i, (u, v) in enumerate([(-s, -s), (s, -s), (s, s), (-s, s)]):
        me.uv_layers[0].data[i].uv = (u, v)
    ob = bpy.data.objects.new("floor", me)
    ob.data.materials.append(floor_mat)
    bpy.context.scene.collection.objects.link(ob)
    wm = wall_mat or pbr("wall", (0.93, 0.92, 0.89), 0.8)
    if wall_y is not None:
        w = bpy.data.meshes.new("wall")
        w.from_pydata([(-s, wall_y, 0), (-s, wall_y, 3.2), (s, wall_y, 3.2), (s, wall_y, 0)], [], [(0, 1, 2, 3)])
        wo = bpy.data.objects.new("wall", w)
        wo.data.materials.append(wm)
        bpy.context.scene.collection.objects.link(wo)
    if wall_x is not None:
        w = bpy.data.meshes.new("wall2")
        w.from_pydata([(wall_x, -s, 0), (wall_x, s, 0), (wall_x, s, 3.2), (wall_x, -s, 3.2)], [], [(0, 1, 2, 3)])
        wo = bpy.data.objects.new("wall2", w)
        wo.data.materials.append(wm)
        bpy.context.scene.collection.objects.link(wo)


def lights_and_render(cam_loc, target, out, lens=30, area_at=(0, -1.5, 3.4), area_size=4.0, energy=380):
    sc = bpy.context.scene
    world = bpy.data.worlds.new("W")
    sc.world = world
    nt = world.node_tree
    hd = os.path.join(ASSETS, "hdris")
    hdr = next((os.path.join(hd, f) for f in os.listdir(hd) if f.endswith(".hdr")), None) if os.path.isdir(hd) else None
    bg = nt.nodes.get("Background")
    if hdr:
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(hdr)
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.45
    L = bpy.data.lights.new("Area", "AREA")
    L.energy = energy
    L.size = area_size
    L.color = (1.0, 0.96, 0.9)
    lo = bpy.data.objects.new("Area", L)
    lo.location = area_at
    lo.rotation_euler = (Vector(target) - Vector(area_at)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(lo)
    F = bpy.data.lights.new("Fill", "AREA")
    F.energy = energy * 0.35
    F.size = 3.0
    fo = bpy.data.objects.new("Fill", F)
    fo.location = (Vector(cam_loc) + Vector((0, 0, 0.8)))
    fo.rotation_euler = (Vector(target) - fo.location).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(fo)
    if "--cam" in ARGS:   # debug close-up: --cam x,y,z,tx,ty,tz,lens  (writes <out>_close.png)
        v = [float(t) for t in opt("--cam", "").split(",")]
        cam_loc, target, lens = v[0:3], v[3:6], (v[6] if len(v) > 6 else 40)
        out = out.replace(".png", "_close.png")
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    cam.location = cam_loc
    cam.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.render.resolution_x, sc.render.resolution_y = RES
    sc.view_settings.exposure = -0.4
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("PREVIEW_OK", out)


def scene1(M):
    stage(pbr("oak_floor", tex="oak_wood_planks", size=(1.2, 1.2)), wall_y=1.2)
    bed = FL.build("bed", {"size": "king"}, M)
    L = bed.dimensions.y
    bed.location = (0, 1.2 - L / 2, 0)
    for sx in (-1, 1):
        place("bedside_table", {}, M, (sx * 1.28, 1.2 - 0.21, 0))
    place("rug", {"width": 3.0, "depth": 2.2}, M, (0, 1.2 - L / 2 - 0.35, 0))
    place("wardrobe", {"width": 1.8, "doors": 4}, M, (-2.75, 1.2 - 0.3, 0))
    place("curtains", {"width": 2.0, "height": 2.7}, M, (2.75, 1.2 - 0.07, 0))
    place("floor_lamp", {"style": "tripod"}, M, (1.9, 0.1, 0))
    lights_and_render((2.6, -3.6, 1.55), (-0.2, 0.2, 0.55), os.path.join(BUILD, "furniture_preview_1.png"), lens=26)


def scene2(M):
    stage(pbr("marble_floor", tex="marble_01", size=(1.5, 1.5), coat=0.2), wall_y=1.6)
    sec = FL.build("sectional_sofa", {"width": 2.8, "depth": 1.8}, M)
    sec.location = (-1.6, 1.6 - 0.9, 0)
    place("rug", {"width": 2.8, "depth": 2.0}, M, (-1.4, -0.4, 0))
    place("floor_lamp", {"style": "arc"}, M, (-3.25, 0.9, 0), rot=0)
    dmats = dict(M)
    place("dining_table", {"seats": 6}, dmats, (1.9, -0.2, 0))
    place("pendant_linear", {"width": 1.2, "ceiling": 3.0}, M, (1.9, -0.2, 0))
    place("tv_unit", {"width": 2.0}, M, (1.9, 1.6 - 0.21, 0))
    lights_and_render((1.2, -4.6, 1.6), (-0.3, 0.3, 0.6), os.path.join(BUILD, "furniture_preview_2.png"), lens=24)


def scene3(M):
    stage(pbr("tiles_floor", tex="interior_tiles", size=(1.9, 1.9)), wall_y=1.2)
    km = dict(M)
    km["metal"] = M["_kitchen_metal"]
    place("kitchen_run", {"length": 3.6, "has_sink_at": 1.0, "has_hob_at": 2.2, "uppers": True, "tall_unit": True},
          km, (-2.0, 1.2 - 0.3, 0))
    place("vanity_basin", {"width": 0.9}, M, (0.95, 1.2 - 0.25, 0))
    place("towel_rail", {"width": 0.6}, M, (0.95 + 0.85, 1.2, 0))
    place("wc_wallhung", {}, M, (2.25, 1.2 - 0.26, 0))
    place("shower_enclosure", {"width": 1.0, "depth": 0.9}, M, (3.4, 1.2 - 0.45, 0))
    lights_and_render((1.6, -4.3, 1.7), (0.8, 0.6, 0.95), os.path.join(BUILD, "furniture_preview_3.png"), lens=20)


def scene4(M):
    stage(pbr("oak_floor", tex="oak_wood_planks", size=(1.2, 1.2)), wall_y=1.0)
    place("study_desk", {"width": 1.2}, M, (-0.6, 1.0 - 0.3, 0))
    place("study_chair", {}, M, (-0.4, 0.15, 0), rot=170)
    place("bookshelf", {}, M, (0.75, 1.0 - 0.16, 0))
    place("sofa_3seat", {"width": 2.2}, M, (2.8, 1.0 - 0.475, 0))
    for x in (-0.6, 0.75):
        place("downlight", {"ceiling": 2.6}, M, (x, 0.0, 0))
    lights_and_render((1.0, -3.4, 1.5), (0.6, 0.6, 0.6), os.path.join(BUILD, "furniture_preview_4.png"), lens=24)


CHECK = [("bed", {"size": "king"}), ("bed", {"size": "queen"}), ("bed", {"size": "single"}),
         ("bedside_table", {}), ("wardrobe", {"width": 2.4, "doors": 4}), ("wardrobe", {"width": 1.8, "handle": "recessed"}),
         ("sectional_sofa", {"width": 3.0, "depth": 2.2}), ("sofa_3seat", {"width": 2.2}),
         ("dining_table", {"seats": 6}), ("dining_table", {"seats": 8, "base": "pedestal"}), ("rug", {}),
         ("floor_lamp", {}), ("floor_lamp", {"style": "tripod"}), ("tv_unit", {}), ("tv_panel", {}),
         ("curtains", {"width": 2.4}), ("study_desk", {}), ("study_chair", {}), ("bookshelf", {}),
         ("kitchen_run", {"length": 3.6, "has_sink_at": 1.0, "has_hob_at": 2.2, "uppers": True, "tall_unit": True}),
         ("kitchen_run", {"length": 2.8, "uppers": True, "tall_unit": True}),
         ("wc_wallhung", {}), ("vanity_basin", {"width": 0.9}), ("shower_enclosure", {}), ("towel_rail", {}),
         ("downlight", {}), ("pendant_linear", {})]


def check():
    reset()
    rows = []
    for kind, prm in CHECK:
        ob = FL.build(kind, prm, {})
        me = ob.data
        bad = me.validate(verbose=False)
        d = ob.dimensions
        rows.append((kind, prm, FL.tri_count(ob), tuple(round(v, 3) for v in d), bad))
        bpy.data.objects.remove(ob)
    for r in rows:
        print("TRIS %-18s %-55s %6d  dims=%s%s" % (r[0], str(r[1])[:55], r[2], r[3], "  INVALID-FIXED" if r[4] else ""))


if __name__ == "__main__":
    os.makedirs(BUILD, exist_ok=True)
    if "check" in ARGS:
        check()
    else:
        for n in [a for a in ARGS if a in ("1", "2", "3", "4")]:
            reset()
            {"1": scene1, "2": scene2, "3": scene3, "4": scene4}[n](make_mats())
