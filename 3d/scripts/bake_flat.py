# Whole-flat lightmap bake (evening, lamps on), Cycles CPU.
#
#   blender -b --factory-startup --python 3d/scripts/bake_flat.py -- [--out DIR] [--shell-cm 1.0] [--furn-cm 0.8]
#           [--spp-shell 64] [--spp-furn 128] [--max-res 4096] [--quick]
#
# In : 3d/build/bake/flat/src/{scene.glb, manifest.json, tri.bin}   (scripts/bake_export_flat.mjs)
# Out: <out>/{lm_<k>.png, uv.bin, baked.json} (+ raw/*.exr). baked.json is rewritten after every atlas, so a stopped
#      run still leaves the finished atlases usable (the viewer only swaps meshes whose atlas exists).
#
# Units (checked with a calibration bake): Cycles point / spot power P gives irradiance P / (4 pi d^2), so P = 4 pi I
# for a three.js intensity I; three's distance / decay falloff is reproduced exactly with a light node tree.
# The baked value is Cycles' diffuse light pass (direct + indirect) = irradiance / pi; the viewer multiplies by pi.
import bpy, bmesh, json, math, os, sys, time
import numpy as np
from mathutils import Vector
from bpy_extras import bmesh_utils

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default):
    return argv[argv.index(name) + 1] if name in argv else default
QUICK = '--quick' in argv
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'build', 'bake', 'flat'))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.abspath(arg('--out', ROOT))
SHELL_CM = float(arg('--shell-cm', 3.0 if QUICK else 1.0))      # texel size on visible shell faces
FURN_CM = float(arg('--furn-cm', 2.4 if QUICK else 0.8))        # texel size on furniture
SPP_SHELL = int(arg('--spp-shell', 8 if QUICK else 64))
SPP_FURN = int(arg('--spp-furn', 8 if QUICK else 128))
MAX_RES = int(arg('--max-res', 4096))
HIDDEN_SCALE = 1 / 8                                           # linear UV scale for faces never seen from inside
ONLY = arg('--only', '')                                       # e.g. "0,2": bake only these atlases (others from a previous run)
os.makedirs(os.path.join(OUT, 'raw'), exist_ok=True)
T0 = time.time()
def log(*a):
    print(f'[flat {time.time() - T0:7.1f}s]', *a, flush=True)

man = json.load(open(os.path.join(SRC, 'manifest.json')))
TRI = np.fromfile(os.path.join(SRC, 'tri.bin'), dtype=np.uint32)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'scene.glb'))
objs = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
log('imported', len(objs), 'mesh objects')

def T(p):  # three.js world (x, y up, z) -> Blender (x, -z, y)
    return Vector((p[0], -p[2], p[1]))

# ------------------------------------------------------------------ materials
def emission_mat(name, rgb):
    m = bpy.data.materials.new(name)
    nt = m.node_tree if m.node_tree else None
    if nt is None:
        m.use_nodes = True; nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    s = max(rgb) or 1.0
    e.inputs['Color'].default_value = (rgb[0] / s, rgb[1] / s, rgb[2] / s, 1)
    e.inputs['Strength'].default_value = s
    nt.links.new(e.outputs[0], o.inputs['Surface'])
    return m

def set_emission(obj, rgb):
    for slot in obj.material_slots:
        m = slot.material
        if not m or not m.node_tree: continue
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        s = max(rgb) or 1.0
        b.inputs['Emission Color'].default_value = (rgb[0] / s, rgb[1] / s, rgb[2] / s, 1)
        b.inputs['Emission Strength'].default_value = s
        for l in list(b.inputs['Emission Color'].links): m.node_tree.links.remove(l)

emit_cache = {}
for e in man['emitters']:
    o = objs.get(e['name'])
    if not o: continue
    key = tuple(round(v, 3) for v in e['emit'])
    if key not in emit_cache: emit_cache[key] = emission_mat('emit_%d' % len(emit_cache), e['emit'])
    o.data.materials.clear(); o.data.materials.append(emit_cache[key])
for rec in man['targets']:
    o = objs.get(rec['name'])
    if o and rec.get('emit'): set_emission(o, rec['emit'])

# unlit (MeshBasicMaterial) non-emitters come in as glTF unlit: make them plain diffuse
for m in bpy.data.materials:
    if not m.node_tree or m.name.startswith('emit_'): continue
    nt = m.node_tree
    if any(n.type == 'LIGHT_PATH' for n in nt.nodes) and not any(n.type == 'BSDF_PRINCIPLED' for n in nt.nodes):
        col = None
        for n in nt.nodes:
            if n.type == 'RGB': col = n.outputs[0].default_value[:]
            if n.type == 'EMISSION' and not n.inputs['Color'].links: col = n.inputs['Color'].default_value[:]
        tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        if col: b.inputs['Base Color'].default_value = col
        if tex: nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.8
        nt.links.new(b.outputs[0], out.inputs['Surface'])

# ------------------------------------------------------------------ lights
def falloff_nodes(ld, decay, cutoff):
    """three.js attenuation: Cycles applies 1/d^2; multiply by d^(2-decay) * saturate(1 - (d/cutoff)^4)^2."""
    ld.use_nodes = True
    nt = ld.node_tree
    em = next(n for n in nt.nodes if n.type == 'EMISSION')
    lf = nt.nodes.new('ShaderNodeLightFalloff'); lf.inputs['Strength'].default_value = 1; lf.inputs['Smooth'].default_value = 0
    def M(op, clamp=False):
        n = nt.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp; return n
    pw = M('POWER'); nt.links.new(lf.outputs['Linear'], pw.inputs[0]); pw.inputs[1].default_value = 2 - decay
    out = pw
    if cutoff > 0:
        r = M('DIVIDE'); nt.links.new(lf.outputs['Linear'], r.inputs[0]); r.inputs[1].default_value = cutoff
        r4 = M('POWER'); nt.links.new(r.outputs[0], r4.inputs[0]); r4.inputs[1].default_value = 4
        sb = M('SUBTRACT', True); sb.inputs[0].default_value = 1; nt.links.new(r4.outputs[0], sb.inputs[1])
        s2 = M('POWER'); nt.links.new(sb.outputs[0], s2.inputs[0]); s2.inputs[1].default_value = 2
        mul = M('MULTIPLY'); nt.links.new(pw.outputs[0], mul.inputs[0]); nt.links.new(s2.outputs[0], mul.inputs[1])
        out = mul
    nt.links.new(out.outputs[0], em.inputs['Strength'])

def add_light(kind, name, pos, color, intensity, target=None, radius=0.05, angle=None, penumbra=0.0, decay=2, cutoff=0, sun_angle=1.0):
    ld = bpy.data.lights.new(name, kind)
    m = max(color)
    ld.color = tuple(c / m for c in color) if m > 1 else tuple(color[:3])
    if kind == 'SUN':
        ld.energy = intensity * (m if m > 1 else 1); ld.angle = math.radians(sun_angle)
    else:
        ld.energy = 4 * math.pi * intensity * (m if m > 1 else 1); ld.shadow_soft_size = radius
        falloff_nodes(ld, decay, cutoff)
    if kind == 'SPOT':
        ld.spot_size = 2 * angle
        ld.spot_blend = max(0.0, min(1.0, (math.cos(angle * (1 - penumbra)) - math.cos(angle)) / max(1e-6, 1 - math.cos(angle))))
    ob = bpy.data.objects.new(name, ld)
    sc.collection.objects.link(ob)
    ob.location = pos
    if target is not None:
        ob.rotation_euler = (target - pos).normalized().to_track_quat('-Z', 'Y').to_euler()
    return ob

nl = 0
for L in man['lights']:
    t = L['type']
    if t == 'DirectionalLight':
        add_light('SUN', 'sun', T(L['pos']), L['color'], L['intensity'], target=T(L['target']))
    elif t == 'PointLight':
        add_light('POINT', 'pt%d' % nl, T(L['pos']), L['color'], L['intensity'], radius=0.06, decay=L['decay'], cutoff=L['distance'])
    elif t == 'SpotLight':
        add_light('SPOT', 'sp%d' % nl, T(L['pos']), L['color'], L['intensity'], target=T(L['target']), radius=0.035,
                  angle=L['angle'], penumbra=L['penumbra'], decay=L['decay'], cutoff=L['distance'])
    nl += 1
D = man['downlight']
for d in man['downlights']:
    for i, p in enumerate(d['pts']):
        pos = T(p)
        add_light('SPOT', 'dl_%s_%d' % (d['room'], i), pos, D['color'], d['each'], target=pos + Vector((0, 0, -1)), radius=0.035,
                  angle=D['angle'], penumbra=D['penumbra'], decay=D['decay'], cutoff=D['distance'] or 0)
        nl += 1
log('lights', nl)

w = bpy.data.worlds.new('w'); w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0      # the viewer keeps its own env map + hemi fill
sc.world = w

sc.render.engine = 'CYCLES'
cy = sc.cycles
cy.device = 'CPU'
cy.use_adaptive_sampling = False
cy.max_bounces = 8; cy.diffuse_bounces = 5; cy.glossy_bounces = 2; cy.transmission_bounces = 2; cy.transparent_max_bounces = 8
cy.sample_clamp_indirect = 8.0
cy.caustics_reflective = False; cy.caustics_refractive = False
sc.render.threads_mode = 'AUTO'

# ------------------------------------------------------------------ targets: original corner ids, weld, visibility
rooms = man['rooms']
def in_rooms(bx, by, pad=0.0):
    x, y = bx, by                      # blender (x, y) == plan (x, y)  (three z = -plan y; blender y = -three z)
    return any(r['x0'] - pad <= x <= r['x1'] + pad and r['y0'] - pad <= y <= r['y1'] + pad for r in rooms)

SHELL_GROUPS = {'shell', 'wallsFull', 'openingsFull', 'ceil', 'interior'}
tgt = []
for rec in man['targets']:
    o = objs.get(rec['name'])
    if not o: log('missing target', rec['name']); continue
    me = o.data
    # vertex ids (TEXCOORD_1 -> 2nd UV layer, V flipped by the importer) -> an int corner attribute that survives welding
    uvl = me.uv_layers[1]
    uv = np.zeros(len(me.loops) * 2, np.float32); uvl.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    vid = (np.floor(uv[:, 0]).astype(np.int64) + 4096 * np.floor(1.0 - uv[:, 1]).astype(np.int64)).astype(np.int32)
    a = me.attributes.new('vid', 'INT', 'CORNER'); a.data.foreach_set('value', vid)
    me.uv_layers.remove(uvl)
    # keep the exact shading normals, then weld by position so smooth surfaces become connected UV islands
    n = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n)
    an = me.attributes.new('orig_n', 'FLOAT_VECTOR', 'CORNER'); an.data.foreach_set('vector', n)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(me); bm.free()
    n = np.zeros(len(me.loops) * 3, np.float32); me.attributes['orig_n'].data.foreach_get('vector', n)
    me.normals_split_custom_set(n.reshape(-1, 3).tolist())
    me.attributes.remove(me.attributes['orig_n'])
    me.uv_layers[0].active_render = True
    lm = me.uv_layers.new(name='LM'); me.uv_layers.active = lm
    # faces nobody sees from inside get 1/8 of the texel density
    shell = rec['group'] in SHELL_GROUPS
    hid = np.zeros(len(me.polygons), bool)
    vis_area = hid_area = 0.0
    for p in me.polygons:
        c, nn = p.center, p.normal
        h = False
        if rec['group'] == 'ceil' and nn.z > 0.5: h = True                      # top of the ceiling
        elif shell and nn.z < -0.5 and c.z < 0.2: h = True                       # underside of slabs
        elif rec['group'] in ('wallsFull', 'openingsFull', 'shell', 'interior') and abs(nn.z) < 0.5:
            q = c + nn * 0.1
            h = not in_rooms(q.x, q.y)                                           # wall face looking out of the flat
        elif not shell and nn.z < -0.7 and c.z < 0.25: h = True                  # under furniture
        hid[p.index] = h
        if h: hid_area += p.area
        else: vis_area += p.area
    a = me.attributes.new('hid', 'BOOLEAN', 'FACE'); a.data.foreach_set('value', hid)
    cm = SHELL_CM if shell else FURN_CM
    eff = vis_area + hid_area * HIDDEN_SCALE ** 2
    texels = eff / (cm / 100) ** 2 / 0.7                                         # 0.7: packing efficiency incl. margins
    tgt.append({'rec': rec, 'o': o, 'shell': shell, 'texels': texels, 'vis': vis_area, 'hid': hid_area})
log('targets', len(tgt), 'visible m2 %.0f hidden m2 %.0f' % (sum(t['vis'] for t in tgt), sum(t['hid'] for t in tgt)))

# ------------------------------------------------------------------ atlases: first-fit decreasing, by kind
CAP = MAX_RES * MAX_RES
atlases = []
for kind in ('shell', 'furn'):
    items = sorted([t for t in tgt if t['shell'] == (kind == 'shell')], key=lambda t: -t['texels'])
    bins = []
    for t in items:
        need = min(t['texels'], CAP)
        if t['texels'] > CAP: log('  WARNING', t['rec']['name'], t['rec']['mat'], 'needs %.1fM texels, clamped' % (t['texels'] / 1e6))
        b = next((b for b in bins if b['used'] + need <= CAP), None)
        if not b: b = {'kind': kind, 'used': 0, 'items': []}; bins.append(b)
        b['used'] += need; b['items'].append(t)
    for b in bins:
        res = MAX_RES
        while res > 512 and b['used'] <= (res // 2) ** 2: res //= 2
        b['res'] = res
        b['spp'] = SPP_SHELL if kind == 'shell' else SPP_FURN
        atlases.append(b)
for i, b in enumerate(atlases):
    for t in b['items']: t['atlas'] = i
    log('atlas', i, b['kind'], b['res'], 'px', len(b['items']), 'meshes', '%.1fM texels wanted' % (b['used'] / 1e6), b['spp'], 'spp')

# ------------------------------------------------------------------ unwrap + pack
def unwrap(b):
    objects = [t['o'] for t in b['items']]
    res = b['res']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    # shrink islands that are (mostly) hidden faces
    n_isl = 0
    for o in objects:
        bm = bmesh.from_edit_mesh(o.data)
        uv = bm.faces.layers.int.get('hid') if False else None
        hid = bm.faces.layers.bool.get('hid')
        luv = bm.loops.layers.uv['LM']
        for isl in bmesh_utils.bmesh_linked_uv_islands(bm, luv):
            n_isl += 1
            ah = sum(f.calc_area() for f in isl if f[hid]); at = sum(f.calc_area() for f in isl)
            if at > 0 and ah / at > 0.5:
                cs = [l[luv].uv.copy() for f in isl for l in f.loops]
                cx = sum(c.x for c in cs) / len(cs); cyy = sum(c.y for c in cs) / len(cs)
                for f in isl:
                    for l in f.loops:
                        u = l[luv].uv; l[luv].uv = ((u.x - cx) * HIDDEN_SCALE + cx, (u.y - cyy) * HIDDEN_SCALE + cyy)
        bmesh.update_edit_mesh(o.data)
    margin = (6.0 if b['kind'] == 'shell' else 3.0) / res     # furniture has ~20k small islands: margins would eat the atlas
    shape = 'AABB' if n_isl > 6000 else 'CONCAVE' if n_isl < 1500 else 'CONVEX'
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method=shape)
    bpy.ops.object.mode_set(mode='OBJECT')
    log('  unwrapped atlas', b['index'], n_isl, 'islands', shape)

# ------------------------------------------------------------------ bake + denoise (normal / albedo guided) + encode
def set_bake_image(objects, img):
    objects = objects[:1] if False else objects
    mats = set()
    for o in objects:
        for s in o.material_slots:
            if s.material: mats.add(s.material)
    for m in mats:
        if not m.node_tree: m.use_nodes = True
        nt = m.node_tree
        n = nt.nodes.get('__lm') or nt.nodes.new('ShaderNodeTexImage')
        n.name = '__lm'; n.image = img
        nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

def bake_pass(b, kind, spp):
    objects = [b['obj']]
    res = b['res']
    img = bpy.data.images.new('%s_%d' % (kind, b['index']), res, res, float_buffer=True, alpha=True)
    img.generated_color = (0, 0, 0, 0)
    set_bake_image(objects, img)
    cy.samples = spp
    t = time.time()
    if kind == 'lm':
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES', uv_layer='LM')
    else:
        bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', margin=8, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES', uv_layer='LM')
    log('  baked', kind, 'atlas', b['index'], res, 'px', spp, 'spp', '%.1fs' % (time.time() - t))
    return np.array(img.pixels[:], dtype=np.float32).reshape(res, res, 4), img

def denoise(b, lm, nrm):
    """OIDN through the compositor with normal + albedo guides (keeps creases / edges sharp, cleans flat areas)."""
    res = b['res']
    def mk(name, arr):
        im = bpy.data.images.new(name, res, res, float_buffer=True, alpha=True)
        im.pixels.foreach_set(arr.astype(np.float32).ravel()); return im
    n = nrm.copy(); n[..., :3] = n[..., :3] * 2 - 1; n[..., 3] = 1
    alb = np.ones_like(lm);
    i_lm, i_n, i_a = mk('dn_lm', lm), mk('dn_n', n), mk('dn_a', alb)
    dsc = bpy.data.scenes.new('dn_%d' % b['index'])
    tree = bpy.data.node_groups.new('dn_%d' % b['index'], 'CompositorNodeTree')
    dsc.compositing_node_group = tree
    nodes = [tree.nodes.new('CompositorNodeImage') for _ in range(3)]
    for nd, im in zip(nodes, (i_lm, i_n, i_a)): nd.image = im
    dn = tree.nodes.new('CompositorNodeDenoise')
    try: dn.inputs['HDR'].default_value = True
    except Exception: pass
    try: dn.inputs['Quality'].default_value = 'High'
    except Exception: pass
    out = tree.nodes.new('NodeGroupOutput')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    tree.links.new(nodes[0].outputs['Image'], dn.inputs['Image'])
    tree.links.new(nodes[1].outputs['Image'], dn.inputs['Normal'])
    tree.links.new(nodes[2].outputs['Image'], dn.inputs['Albedo'])
    tree.links.new(dn.outputs['Image'], out.inputs[0])
    dsc.render.engine = 'BLENDER_WORKBENCH'
    dsc.render.resolution_x = res; dsc.render.resolution_y = res; dsc.render.resolution_percentage = 100
    dsc.render.image_settings.file_format = 'OPEN_EXR'; dsc.render.image_settings.color_depth = '32'
    path = os.path.join(OUT, 'raw', 'lm_%d_dn.exr' % b['index'])
    dsc.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True, scene=dsc.name)
    log('  denoised atlas', b['index'], '%.1fs' % (time.time() - t))
    r = bpy.data.images.load(path, check_existing=False)
    return np.array(r.pixels[:], dtype=np.float32).reshape(res, res, 4)

def encode(b, raw, den):
    res = b['res']
    cov = raw[..., 3] > 0.5
    L = np.maximum(den[..., :3], 0)
    mx = L.max(axis=2)
    scale = float(np.percentile(mx[cov], 99.98)) if cov.any() else 1.0
    scale = max(scale, 1e-4)
    v = np.clip(L / scale, 0, 1)
    s = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    rng = np.random.default_rng(7)
    s = s + (rng.random(s.shape, dtype=np.float32) - 0.5) / 255.0
    s = np.clip(np.round(s * 255.0), 0, 255).astype(np.uint8)
    s = s[::-1]                                                     # blender rows are bottom-up; files are top-down
    import zlib, struct
    def png(path, rgb):
        h, w, _ = rgb.shape
        raw_ = b''.join(b'\x00' + rgb[y].tobytes() for y in range(h))
        def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
        with open(path, 'wb') as f:
            f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw_, 9)) + chunk(b'IEND', b''))
    png(os.path.join(OUT, 'lm_%d.png' % b['index']), s)
    log('  encoded atlas', b['index'], 'scale %.4f' % scale, 'coverage %.1f%%' % (100 * cov.mean()))
    return scale

# ------------------------------------------------------------------ write-back: LM UV per corner, in the viewer's triangle order
uv_parts = {}
def collect_uv(t):
    rec, o = t['rec'], t['o']
    me = o.data
    nt = rec['tris']
    vid = np.zeros(len(me.loops), np.int32); me.attributes['vid'].data.foreach_get('value', vid)
    luv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers['LM'].data.foreach_get('uv', luv); luv = luv.reshape(-1, 2)
    ls = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', ls)
    lt = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', lt)
    # the viewer's triangles (vertex triples), in order
    if rec['idxOff'] >= 0: ref = TRI[rec['idxOff']: rec['idxOff'] + nt * 3].reshape(-1, 3).astype(np.int64)
    else: ref = np.arange(nt * 3, dtype=np.int64).reshape(-1, 3)
    def key(a, b_, c):
        # rotation-normalised triple (winding kept)
        if a <= b_ and a <= c: return (a, b_, c)
        if b_ <= a and b_ <= c: return (b_, c, a)
        return (c, a, b_)
    lut = {}
    for p in range(len(ls)):
        if lt[p] != 3: continue
        s0 = ls[p]
        k = key(int(vid[s0]), int(vid[s0 + 1]), int(vid[s0 + 2]))
        uvs = luv[s0:s0 + 3]
        r = (k[0], k[1], k[2])
        # reorder the uvs to the normalised order
        order = [int(vid[s0]), int(vid[s0 + 1]), int(vid[s0 + 2])]
        rot = order.index(k[0])
        uvs = np.roll(uvs, -rot, axis=0)
        lut.setdefault(r, []).append(uvs)
    out = np.zeros((nt, 3, 2), np.float32)
    miss = 0
    for i in range(nt):
        a, b_, c = int(ref[i, 0]), int(ref[i, 1]), int(ref[i, 2])
        k = key(a, b_, c)
        lst = lut.get(k)
        if not lst: miss += 1; continue
        uvs = lst.pop() if len(lst) > 1 else lst[0]
        rot = [a, b_, c].index(k[0])
        out[i] = np.roll(uvs, rot, axis=0)
    out[..., 1] = 1.0 - out[..., 1]                                  # glTF / three convention (texture flipY = false)
    q = np.clip(np.round(out * 65535), 0, 65535).astype(np.uint16)
    return q.ravel(), miss

def write_outputs(done):
    info = {'version': 2, 'atlases': [], 'targets': [], 'gain': 1.0, 'shellCm': SHELL_CM, 'furnCm': FURN_CM}
    blobs = []; off = 0
    for b in atlases:
        if b['index'] not in done: info['atlases'].append(None); continue
        info['atlases'].append({'file': 'lm_%d.png' % b['index'], 'res': b['res'], 'scale': b['scale'], 'spp': b['spp'], 'kind': b['kind']})
        for t in b['items']:
            q, miss = uv_parts[t['rec']['name']]
            rec = t['rec']
            info['targets'].append({'sig': rec['sig'], 'tris': rec['tris'], 'ck': rec['ck'], 'atlas': b['index'], 'off': off, 'ceil': rec['ceil'],
                                    'group': rec['group'], 'mat': rec['mat'], 'miss': miss})
            blobs.append(q.tobytes()); off += q.size
    with open(os.path.join(OUT, 'uv.bin'), 'wb') as f:
        for x in blobs: f.write(x)
    json.dump(info, open(os.path.join(OUT, 'baked.json'), 'w'), indent=1)

prev = {}
if ONLY and os.path.exists(os.path.join(OUT, 'baked.json')):
    pj = json.load(open(os.path.join(OUT, 'baked.json')))
    prev = {i: a for i, a in enumerate(pj['atlases']) if a}
only = {int(x) for x in ONLY.split(',')} if ONLY else None

for i, b in enumerate(atlases): b['index'] = i
for b in atlases:
    t = time.time(); unwrap(b)
for b in atlases:
    for t in b['items']:
        uv_parts[t['rec']['name']] = collect_uv(t)
miss_total = sum(v[1] for v in uv_parts.values())
log('uv write-back ready; triangles without a match: %d' % miss_total)
# one object per atlas: Cycles' bake has a large fixed cost per selected object (hundreds of objects = many minutes)
for b in atlases:
    objects = [t['o'] for t in b['items']]
    if len(objects) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects: o.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
    b['obj'] = objects[0]
log('joined targets into %d bake objects' % len(atlases))

done = set()
for b in atlases:
    if only is not None and b['index'] not in only:
        if b['index'] in prev: b['scale'] = prev[b['index']]['scale']; done.add(b['index'])
        continue
    t0 = time.time()
    nrm, _ = bake_pass(b, 'nrm', 1)
    lm, img = bake_pass(b, 'lm', b['spp'])
    img.filepath_raw = os.path.join(OUT, 'raw', 'lm_%d_noisy.exr' % b['index']); img.file_format = 'OPEN_EXR'; img.save()
    den = denoise(b, lm, nrm)
    b['scale'] = encode(b, lm, den)
    done.add(b['index'])
    write_outputs(done)
    log('ATLAS DONE', b['index'], b['kind'], b['res'], '%.1f min' % ((time.time() - t0) / 60))
log('done; total %.1f min' % ((time.time() - T0) / 60))
