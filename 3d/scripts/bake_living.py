# Step 2 of the lightmap pilot: bake the living room's evening lighting with Cycles.
#
#   blender -b --factory-startup --python 3d/scripts/bake_living.py -- [--samples 256] [--res 4096,4096,4096] [--quick]
#
# In : 3d/build/bake/living/src/{scene.glb, manifest.json}   (scripts/bake_export.mjs)
# Out: 3d/build/bake/living/{living_baked.glb, lm_0.png .. lm_2.png, baked.json} + raw/lm_*.exr
#
# Units. three.js (physically based, r155+): point / spot intensity I is candela-like, irradiance E = I / d^decay
# (times a smooth cutoff at `distance`); diffuse radiance = albedo / pi * E. Cycles: a point light of power P W gives
# E = P / (4 pi d^2). So P = 4 pi I, corrected for three's non-physical decay (1.4 / 1.6) at a 2 m reference distance.
# Sun: Cycles strength = three DirectionalLight intensity (irradiance). Emission strength 1 = radiance 1 in both.
# Baked value = Cycles diffuse light pass (direct + indirect, no colour) = E / pi; three wants irradiance, so the
# viewer multiplies by pi (lightMapIntensity = scale * pi).
import bpy, bmesh, json, math, os, sys, time
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default):
    return argv[argv.index(name) + 1] if name in argv else default
QUICK = '--quick' in argv
SAMPLES = int(arg('--samples', 32 if QUICK else 256))
RES = [int(v) for v in arg('--res', '1024,1024,1024' if QUICK else '2048,2048,2048').split(',')]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'build', 'bake', 'living'))
OUT = os.path.abspath(arg('--out', ROOT))
SRC = os.path.join(ROOT, 'src')
os.makedirs(os.path.join(OUT, 'raw'), exist_ok=True)
T0 = time.time()
def log(*a):
    print(f'[bake {time.time() - T0:7.1f}s]', *a, flush=True)

man = json.load(open(os.path.join(SRC, 'manifest.json')))

# ------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, 'scene.glb'))
objs = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
log('imported', len(objs), 'mesh objects')
# glTF nodes come in unparented and already in world space (the export used identity transforms)

def T(p):  # three.js world (x, y up, z) -> Blender (x, -z, y)
    return Vector((p[0], -p[2], p[1]))

# ---- materials: emitters get a plain emission shader with their exact radiance
def emission_mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    s = max(rgb) or 1.0
    e.inputs['Color'].default_value = (rgb[0] / s, rgb[1] / s, rgb[2] / s, 1)
    e.inputs['Strength'].default_value = s
    nt.links.new(e.outputs[0], o.inputs['Surface'])
    return m

def set_emission(obj, rgb):
    """Standard material with an emissive term: add it on the Principled BSDF (keeps the diffuse part)."""
    for slot in obj.material_slots:
        m = slot.material
        if not m or not m.use_nodes: continue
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
for rec in man['targets'] + man['context']:
    o = objs.get(rec['name'])
    if o and rec.get('emit'): set_emission(o, rec['emit'])

# unlit (MeshBasicMaterial) non-emitters come in as an emission trick from glTF unlit: make them plain diffuse
for m in bpy.data.materials:
    if not m.use_nodes or m.name.startswith('emit_'): continue
    nt = m.node_tree
    if any(n.type == 'LIGHT_PATH' for n in nt.nodes) and not any(n.type == 'BSDF_PRINCIPLED' for n in nt.nodes):
        col = None
        for n in nt.nodes:
            if n.type in ('RGB',): col = n.outputs[0].default_value[:]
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
    """Exact three.js attenuation on a Cycles light: Cycles applies 1/d^2 itself, the node multiplies by
    d^(2-decay) * saturate(1 - (d/cutoff)^4)^2 (Light Falloff 'Linear' with strength 1 = d)."""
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

def watts(I):
    return 4 * math.pi * I          # E = P / (4 pi d^2) in Cycles (verified by a calibration bake)

def add_light(kind, name, pos, color, energy, target=None, radius=0.05, spot=None, blend=None, angle=None, decay=2, cutoff=0):
    ld = bpy.data.lights.new(name, kind)
    ld.color = color[:3] if max(color) <= 1 else tuple(c / max(color) for c in color)
    ld.energy = energy
    if kind in ('POINT', 'SPOT'): ld.shadow_soft_size = radius
    if kind == 'SPOT':
        # three: smoothstep(cos a, cos(a(1-p)), cos t); Cycles: smoothstep over (1 - cos a) * blend above cos a
        a = spot / 2
        ld.spot_size = spot
        ld.spot_blend = max(0.0, min(1.0, (math.cos(a * (1 - blend)) - math.cos(a)) / max(1e-6, 1 - math.cos(a))))
    if kind == 'SUN': ld.angle = angle
    else: falloff_nodes(ld, decay, cutoff)
    ob = bpy.data.objects.new(name, ld)
    sc.collection.objects.link(ob)
    ob.location = pos
    if target is not None:
        d = (target - pos).normalized()
        ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return ob

nl = 0
for L in man['lights']:
    t = L['type']
    col = L['color']
    if t == 'HemisphereLight':
        continue                       # its job (fake bounce) is done by real bounce light now
    if L.get('replacedByDownlights'):
        continue
    if t == 'DirectionalLight':
        p, q = T(L['pos']), T(L['target'])
        add_light('SUN', 'sun', p, col, L['intensity'], target=q, angle=math.radians(1.0)); nl += 1
    elif t == 'PointLight':
        add_light('POINT', 'pt%d' % nl, T(L['pos']), col, watts(L['intensity']), radius=0.06, decay=L['decay'], cutoff=L['distance']); nl += 1
    elif t == 'SpotLight':
        add_light('SPOT', 'sp%d' % nl, T(L['pos']), col, watts(L['intensity']), target=T(L['target']),
                  radius=0.035, spot=2 * L['angle'], blend=L['penumbra'], decay=L['decay'], cutoff=L['distance']); nl += 1
dl = man.get('downlights')
if dl:
    for i, p in enumerate(dl['pts']):
        pos = T(p)
        add_light('SPOT', 'dl%d' % i, pos, dl['color'], watts(dl['each']), target=pos + Vector((0, 0, -1)),
                  radius=0.035, spot=2 * dl['angle'], blend=dl['penumbra'], decay=2, cutoff=dl['distance'] or 0)
    nl += len(dl['pts'])
log('lights', nl)

# world: black (the viewer keeps its environment map for diffuse + specular, unchanged)
w = bpy.data.worlds.new('w'); w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
sc.world = w

# ------------------------------------------------------------------ cycles
sc.render.engine = 'CYCLES'
cy = sc.cycles
cy.device = 'CPU'
cy.samples = SAMPLES
cy.use_adaptive_sampling = False
cy.max_bounces = 8; cy.diffuse_bounces = 5; cy.glossy_bounces = 2; cy.transmission_bounces = 2; cy.transparent_max_bounces = 8
cy.sample_clamp_indirect = 8.0
cy.caustics_reflective = False; cy.caustics_refractive = False
sc.render.threads_mode = 'AUTO'

# ------------------------------------------------------------------ lightmap UVs
def weld(me):
    """The export is non-indexed-ish (normals / UV seams split corners), so smart UV would make one island per face.
    Weld by position only for the lightmap unwrap, keeping the exact per-corner shading normals."""
    n = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n)
    a = me.attributes.new('orig_n', 'FLOAT_VECTOR', 'CORNER'); a.data.foreach_set('vector', n)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(me); bm.free()
    n = np.zeros(len(me.loops) * 3, np.float32); me.attributes['orig_n'].data.foreach_get('vector', n)
    me.normals_split_custom_set(n.reshape(-1, 3).tolist())
    me.attributes.remove(me.attributes['orig_n'])

ATLAS_OF = {'shell': 0, 'wallsFull': 1, 'openingsFull': 1, 'ceil': 1, 'interior': 1}
atlases = [[], [], []]
for rec in man['targets']:
    o = objs.get(rec['name'])
    if not o: log('missing target', rec['name']); continue
    me = o.data
    weld(me)
    # very dense small pieces (a sculpted pot, carved detail) would shatter into thousands of tiny islands:
    # they stay real-time (still cast shadows / bounce light here as context)
    area = sum(p.area for p in me.polygons)
    if len(me.polygons) > 300 and len(me.polygons) / max(area, 1e-6) > 4000:
        log('  real-time (dense)', rec['name'], rec['mat'], len(me.polygons), 'faces', '%.2f m2' % area); continue
    a = ATLAS_OF.get(rec['group'], 2)
    rec['atlas'] = a
    atlases[a].append(o)
    if len(me.uv_layers) == 0: me.uv_layers.new(name='UVMap')
    me.uv_layers[0].active_render = True
    lm = me.uv_layers.new(name='LM')
    me.uv_layers.active = lm
log('atlas sizes', [len(a) for a in atlases])

def unwrap(objects, res):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    margin = 4.0 / res
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE' if len(objects) < 60 else 'AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    # report how much of the atlas the islands fill
    import bmesh as _bm
    from bpy_extras import bmesh_utils
    n_isl = 0
    for o in objects:
        bm = _bm.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv['LM']
        n_isl += len(bmesh_utils.bmesh_linked_uv_islands(bm, uv)); bm.free()
    log('  islands', n_isl)

for i, objects in enumerate(atlases):
    if objects:
        t = time.time(); unwrap(objects, RES[i]); log('unwrapped atlas', i, len(objects), 'objects', '%.1fs' % (time.time() - t))

# ------------------------------------------------------------------ bake
def bake_atlas(i, objects, res):
    img = bpy.data.images.new('lm_%d' % i, res, res, float_buffer=True, alpha=True)
    img.generated_color = (0, 0, 0, 0)
    mats = set()
    for o in objects:
        for s in o.material_slots:
            if s.material: mats.add(s.material)
    for m in mats:
        m.use_nodes = True
        nt = m.node_tree
        n = nt.nodes.get('__lm') or nt.nodes.new('ShaderNodeTexImage')
        n.name = '__lm'; n.image = img
        nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    t = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, margin_type='EXTEND', use_clear=True,
                        target='IMAGE_TEXTURES', uv_layer='LM')
    log('baked atlas', i, res, 'px', SAMPLES, 'spp', '%.1fs' % (time.time() - t))
    img.filepath_raw = os.path.join(OUT, 'raw', 'lm_%d_noisy.exr' % i); img.file_format = 'OPEN_EXR'; img.save()
    return img

def denoise(img):
    """OIDN through the compositor (image in -> denoise -> render out)."""
    res = img.size[0]
    dsc = bpy.data.scenes.new('dn')
    tree = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
    dsc.compositing_node_group = tree
    ni = tree.nodes.new('CompositorNodeImage'); ni.image = img
    dn = tree.nodes.new('CompositorNodeDenoise')
    dn.inputs['HDR'].default_value = True
    try: dn.inputs['Quality'].default_value = 'High'
    except Exception: pass
    out = tree.nodes.new('NodeGroupOutput')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    tree.links.new(ni.outputs['Image'], dn.inputs['Image']); tree.links.new(dn.outputs['Image'], out.inputs[0])
    dsc.render.engine = 'BLENDER_WORKBENCH'
    dsc.render.resolution_x = res; dsc.render.resolution_y = res; dsc.render.resolution_percentage = 100
    dsc.render.image_settings.file_format = 'OPEN_EXR'
    dsc.render.image_settings.color_depth = '32'
    path = os.path.join(OUT, 'raw', img.name + '_dn.exr')
    dsc.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True, scene=dsc.name)
    log('denoised', img.name, '%.1fs' % (time.time() - t))
    r = bpy.data.images.load(path, check_existing=False)
    return np.array(r.pixels[:], dtype=np.float32).reshape(res, res, 4)

def encode(i, img, den):
    """8-bit sRGB-encoded (L / scale), dithered; texels outside every island are filled from the denoised margin."""
    res = img.size[0]
    raw = np.array(img.pixels[:], dtype=np.float32).reshape(res, res, 4)
    cov = raw[..., 3] > 0.5                                # the bake writes alpha 1 on island texels (+ margin)
    L = np.maximum(den[..., :3], 0)
    mx = L.max(axis=2)
    scale = float(np.percentile(mx[cov], 99.98)) if cov.any() else 1.0
    scale = max(scale, 1e-4)
    v = np.clip(L / scale, 0, 1)
    s = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    rng = np.random.default_rng(7)
    s = s + (rng.random(s.shape, dtype=np.float32) - 0.5) / 255.0
    s = np.clip(np.round(s * 255.0) / 255.0, 0, 1)
    rgba = np.concatenate([s, np.ones((res, res, 1), np.float32)], axis=2)
    out = bpy.data.images.new('lm8_%d' % i, res, res, alpha=False, float_buffer=False)
    out.colorspace_settings.name = 'sRGB'
    out.pixels.foreach_set(rgba.ravel())
    out.filepath_raw = os.path.join(OUT, 'lm_%d.png' % i); out.file_format = 'PNG'
    out.save()
    clipped = float((mx[cov] > scale).mean()) if cov.any() else 0
    log('encoded atlas', i, 'scale %.4f' % scale, 'clipped %.3f%%' % (100 * clipped), 'coverage %.1f%%' % (100 * cov.mean()))
    return scale

info = {'glb': 'living_baked.glb', 'atlases': [], 'targets': [], 'gain': 1.0, 'samples': SAMPLES}
for i, objects in enumerate(atlases):
    if not objects:
        info['atlases'].append(None); continue
    img = bake_atlas(i, objects, RES[i])
    den = denoise(img)
    scale = encode(i, img, den)
    info['atlases'].append({'file': 'lm_%d.png' % i, 'res': RES[i], 'scale': scale})
for rec in man['targets']:
    if 'atlas' in rec:
        info['targets'].append({k: rec[k] for k in ('name', 'sig', 'atlas', 'ceil', 'group')})

# ------------------------------------------------------------------ export the room pieces with both UV sets
bpy.ops.object.select_all(action='DESELECT')
for objects in atlases:
    for o in objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, info['glb']), export_format='GLB', use_selection=True, export_materials='NONE',
                          export_texcoords=True, export_normals=True, export_yup=True, export_apply=False, export_vertex_color='ACTIVE')
json.dump(info, open(os.path.join(OUT, 'baked.json'), 'w'), indent=1)
log('done; total %.1f min' % ((time.time() - T0) / 60))
