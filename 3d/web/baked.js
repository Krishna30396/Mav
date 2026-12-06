// Baked evening lighting (pilot: the living room). Loaded only with ?baked=1 (see the hook at the end of boot() in viewer.js).
//
// Pipeline:
//   1. exportBake(mav)       headless Chrome, tour state 'living': the living-room part of every static mesh is cut out
//                            (in world space, clipped to the room box) and written to a GLB together with the
//                            surrounding geometry, the emitters and every light (scripts/bake_export.mjs drives this).
//   2. scripts/bake_living.py Blender/Cycles: lightmap UVs (UV2), the same lights, diffuse direct + indirect bake,
//                            denoise, one GLB of the room pieces with their UV2 + the lightmap atlases.
//   3. applyBaked(mav)       here: each source mesh is cut at the same box (the room part is removed, the rest stays
//                            real-time), and the baked piece is added beside it with lightMap on UV2 and a material
//                            variant that skips the per-light loops (its direct + bounce light is in the lightmap).
//                            The environment map (diffuse + specular) is kept, so marble and gloss still reflect.
//                            No light is ever removed or hidden (that would recompile every shader).

export const BAKE_DIR = '../build/bake/living';
const ROOM_ID = 'living';
// how far past each wall of the room the cut reaches (m): enough for window / door reveals, less than the thinnest
// wall (0.12 m) for faces on the far side; the east side is open to the dining room, so the cut is tight there.
const MARGIN = { w: 0.25, e: 0.02, n: 0.25, s: 0.25 };

// ------------------------------------------------------------------ shared helpers
export function roomRect(mav, id = ROOM_ID) {
  const r = mav.walk.rooms.find((q) => q.id === id);
  return { id, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, H: 3.0 };
}

function groupKey(mav, o) {
  const named = new Map(Object.entries(mav.groups).map(([k, g]) => [g, k]));
  named.set(mav.interior.ceil, 'ceil'); named.set(mav.interior.group, 'interior');
  for (let p = o.parent; p; p = p.parent) if (named.has(p)) return named.get(p);
  return 'scene';
}
const hex = (c) => (c ? c.getHexString() : '-');
function matSig(m) {
  const src = m.map?.source?.data?.src ? m.map.source.data.src.split('/').pop() : m.map ? 'tex' : '-';
  return [m.type, m.name || '', hex(m.color), (m.roughness ?? 0).toFixed(2), (m.metalness ?? 0).toFixed(2), src, hex(m.emissive), (m.emissiveIntensity ?? 0).toFixed(2)].join(':');
}
function triCount(g) { return Math.round((g.index ? g.index.count : g.attributes.position.count) / 3); }
/** identifies a mesh across page loads (merge order is not deterministic, its contents are) */
export function meshSig(mav, THREE, mesh) {
  const b = new THREE.Box3().setFromObject(mesh, true);
  const r = (v) => Math.round(v * 100);
  return [groupKey(mav, mesh), matSig(mesh.material), triCount(mesh.geometry), r(b.min.x), r(b.min.y), r(b.min.z), r(b.max.x), r(b.max.y), r(b.max.z)].join('|');
}
const visibleChain = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };

/** meshes whose lighting can be baked: opaque, single standard material, not instanced / animated / mirrored */
function bakeable(THREE, m) {
  if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || Array.isArray(m.material)) return false;
  const mt = m.material;
  if (!(mt.isMeshStandardMaterial)) return false;
  if (mt.transparent || mt.opacity < 1 || mt.transmission > 0 || mt.alphaTest > 0 || mt.alphaMap || mt.envMap || mt.visible === false) return false;
  if (m.userData.mirrorFor || m.userData.fixture || m.userData.spin) return false;
  if ((mt.metalness ?? 0) > 0.5) return false;                 // metals have no diffuse: nothing to bake, lamp highlights stay real-time
  if (triCount(m.geometry) > 60000) return false;              // dense foliage stays real-time
  return true;
}

// ------------------------------------------------------------------ clipping (identical at export and at runtime)
function regionOf(rect) {
  return { X0: rect.x0 - MARGIN.w, X1: rect.x1 + MARGIN.e, Z0: -(rect.y1 + MARGIN.n), Z1: -(rect.y0 - MARGIN.s), rect };
}
function flipWinding(g) {
  for (const attr of Object.values(g.attributes)) {
    const n = attr.itemSize, a = attr.array;
    for (let v = 0; v < attr.count; v += 3) for (let k = 0; k < n; k++) { const i1 = (v + 1) * n + k, i2 = (v + 2) * n + k, t = a[i1]; a[i1] = a[i2]; a[i2] = t; }
  }
}
/** world-space, non-indexed copy of a mesh's geometry with front faces kept */
function worldGeom(mesh) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
  g.applyMatrix4(mesh.matrixWorld);
  if (mesh.matrixWorld.determinant() < 0) flipWinding(g);
  return g;
}
/**
 * Split a world-space non-indexed geometry by the room region.
 * Returns { inside, outside } (world space). Every triangle is clipped against the four vertical planes; the
 * inside pieces then drop faces that belong to the far side of a wall (outward-facing beyond the room) and
 * floor / ceiling faces of neighbouring rooms. Pure function of the triangle set (order independent).
 */
export function splitGeometry(THREE, g, reg) {
  const names = Object.keys(g.attributes).sort((a, b) => (a === 'position' ? -1 : b === 'position' ? 1 : a < b ? -1 : 1));
  const attrs = names.map((n) => g.attributes[n]);
  const sizes = attrs.map((a) => a.itemSize), offs = []; let S = 0;
  for (const s of sizes) { offs.push(S); S += s; }
  const nIdx = names.indexOf('normal'), tIdx = names.indexOf('tangent');
  const count = g.attributes.position.count;
  const outIn = [], outOut = [];
  const { X0, X1, Z0, Z1, rect } = reg;
  const planes = [[0, 1, X0], [0, -1, X1], [2, 1, Z0], [2, -1, Z1]];   // keep where sign*(p[ax]-v) >= 0
  const vert = (i) => { const v = new Float64Array(S); for (let a = 0; a < attrs.length; a++) for (let k = 0; k < sizes[a]; k++) v[offs[a] + k] = attrs[a].array[i * sizes[a] + k]; return v; };
  const lerp = (a, b, t) => { const v = new Float64Array(S); for (let k = 0; k < S; k++) v[k] = a[k] + (b[k] - a[k]) * t; return v; };
  const emit = (poly, list) => { for (let k = 1; k + 1 < poly.length; k++) list.push(poly[0], poly[k], poly[k + 1]); };
  const EPS = 1e-6;
  for (let t = 0; t < count; t += 3) {
    let poly = [vert(t), vert(t + 1), vert(t + 2)];
    // geometric face normal
    const a = poly[0], b = poly[1], c = poly[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    for (const [ax, sg, v] of planes) {
      if (!poly.length) break;
      const inP = [], outP = [];
      for (let k = 0; k < poly.length; k++) {
        const P0 = poly[k], P1 = poly[(k + 1) % poly.length];
        const d0 = sg * (P0[ax] - v), d1 = sg * (P1[ax] - v);
        const in0 = d0 >= -EPS, in1 = d1 >= -EPS;
        if (in0) inP.push(P0); else outP.push(P0);
        if (in0 !== in1) { const X = lerp(P0, P1, d0 / (d0 - d1)); inP.push(X); outP.push(X); }
      }
      if (outP.length >= 3) emit(outP, outOut);
      poly = inP.length >= 3 ? inP : [];
    }
    if (!poly.length) continue;
    // centroid of the inside piece
    let cx = 0, cy = 0, cz = 0; for (const p of poly) { cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= poly.length; cy /= poly.length; cz /= poly.length;
    const py = -cz, tol = 0.02;
    const beyondW = cx < rect.x0 - tol, beyondE = cx > rect.x1 + tol, beyondS = py < rect.y0 - tol, beyondN = py > rect.y1 + tol;
    let keep = true;
    if (beyondW || beyondE || beyondS || beyondN) {
      if (Math.abs(ny) > 0.5) keep = !(cy < 0.03 || cy > rect.H - 0.3);       // neighbours' floors / ceilings: no; sills, heads: yes
      else if ((beyondW && nx < -0.5) || (beyondE && nx > 0.5) || (beyondS && nz > 0.5) || (beyondN && nz < -0.5)) keep = false;   // far face of a wall
    }
    emit(poly, keep ? outIn : outOut);
  }
  const build = (verts) => {
    const out = new THREE.BufferGeometry();
    attrs.forEach((src, ai) => {
      const s = sizes[ai], arr = new Float32Array(verts.length * s);
      verts.forEach((v, i) => { for (let k = 0; k < s; k++) arr[i * s + k] = v[offs[ai] + k]; });
      if (ai === nIdx || ai === tIdx) for (let i = 0; i < verts.length; i++) {
        const x = arr[i * s], y = arr[i * s + 1], z = arr[i * s + 2], l = Math.hypot(x, y, z) || 1;
        arr[i * s] = x / l; arr[i * s + 1] = y / l; arr[i * s + 2] = z / l;
      }
      out.setAttribute(names[ai], new THREE.BufferAttribute(arr, s));
    });
    return out;
  };
  return { inside: build(outIn), outside: build(outOut), nIn: outIn.length / 3, nOut: outOut.length / 3 };
}

function candidates(mav, THREE, rect, { visibleOnly }) {
  const reg = regionOf(rect);
  const box = new THREE.Box3(new THREE.Vector3(reg.X0, -0.5, reg.Z0), new THREE.Vector3(reg.X1, rect.H + 0.5, reg.Z1));
  const out = [];
  mav.scene.updateMatrixWorld(true);
  mav.scene.traverse((o) => {
    if (!bakeable(THREE, o)) return;
    if (visibleOnly && !visibleChain(o)) return;
    const b = new THREE.Box3().setFromObject(o, true);
    if (!b.intersectsBox(box)) return;
    out.push(o);
  });
  return { reg, list: out };
}

// ------------------------------------------------------------------ 1. export (driven by scripts/bake_export.mjs)
export async function exportBake(mav, { contextRadius = 5, maxTex = 512 } = {}) {
  const THREE = mav.THREE;
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  // weld identical corners so Blender sees connected surfaces (one UV island per smooth patch, not per triangle)
  const weld = (g) => { const w = mergeVertices(g, 1e-5); return w; };
  const rect = roomRect(mav);
  // the evening tour state in the living room: ceilings + full walls shown, the pool of downlights over this room
  mav.startTour(ROOM_ID); mav.pause(true);
  const adj = (mav.walk.debug.adj[ROOM_ID] || []).map((e) => e.to);
  mav.interior.focus(ROOM_ID, adj); mav.interior.snap();
  mav.scene.updateMatrixWorld(true);

  const { reg, list } = candidates(mav, THREE, rect, { visibleOnly: true });
  const scene = new THREE.Scene();
  const manifest = { room: rect, margin: MARGIN, targets: [], context: [], emitters: [], lights: [], downlights: null };
  const matCache = new Map();
  const ceilLike = (m) => m.isMeshStandardMaterial && m.emissive && m.color && m.emissive.equals(m.color) && m.roughness === 0.92;   // interior.js gypsum (fake-bounce emissive)
  const exportMat = (m) => {
    if (matCache.has(m)) return matCache.get(m);
    let e;
    if (m.isMeshBasicMaterial) e = new THREE.MeshBasicMaterial({ color: m.color.clone(), map: m.map || null, side: THREE.DoubleSide });
    else {
      e = new THREE.MeshStandardMaterial({ color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1), roughness: m.roughness ?? 1, metalness: m.metalness ?? 0,
        map: m.map || null, side: THREE.DoubleSide });
      if (m.alphaTest > 0) { e.alphaTest = m.alphaTest; e.alphaMap = m.alphaMap || null; }
      if (m.emissive && !ceilLike(m) && m.emissiveIntensity > 0) { e.emissive = m.emissive.clone(); e.emissiveIntensity = m.emissiveIntensity; }
    }
    e.name = m.name || m.type;
    matCache.set(m, e);
    return e;
  };
  const emitInfo = (m) => {
    if (m.isMeshBasicMaterial) { const c = m.color; return Math.max(c.r, c.g, c.b) > 1.0 ? [c.r, c.g, c.b] : null; }
    if (m.emissive && !ceilLike(m) && m.emissiveIntensity > 0.05 && Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0) {
      const k = m.emissiveIntensity; return [m.emissive.r * k, m.emissive.g * k, m.emissive.b * k];
    }
    return null;
  };
  const targets = new Set();
  let n = 0;
  // ---- targets: the room part of each bakeable mesh
  for (const mesh of list) {
    const wg = worldGeom(mesh);
    const { inside, outside, nIn, nOut } = splitGeometry(THREE, wg, reg);
    if (!nIn) continue;
    targets.add(mesh);
    const name = `T${String(n++).padStart(4, '0')}`;
    const m = new THREE.Mesh(weld(inside), exportMat(mesh.material)); m.name = name; scene.add(m);
    const em = emitInfo(mesh.material);
    manifest.targets.push({ name, sig: meshSig(mav, THREE, mesh), tris: nIn, group: groupKey(mav, mesh), mat: mesh.material.name || mesh.material.type,
      ceil: ceilLike(mesh.material), emit: em, cast: mesh.castShadow });
    if (nOut) { const c = new THREE.Mesh(outside, exportMat(mesh.material)); c.name = `C${String(manifest.context.length).padStart(5, '0')}`; scene.add(c); manifest.context.push({ name: c.name, emit: em }); }
  }
  // ---- context: everything else visible and opaque nearby (casts shadows, bounces light, emits)
  const cbox = new THREE.Box3(new THREE.Vector3(rect.x0 - contextRadius, -1, -(rect.y1 + contextRadius)), new THREE.Vector3(rect.x1 + contextRadius, rect.H + 1, -(rect.y0 - contextRadius)));
  let ci = 0, ei = 0;
  mav.scene.traverse((o) => {
    if (!o.isMesh || targets.has(o) || !visibleChain(o) || Array.isArray(o.material)) return;
    const mt = o.material;
    if (mt.isShadowMaterial || mt.visible === false || mt.transparent || mt.opacity < 1 || mt.transmission > 0 || o.userData.mirrorFor) return;
    if (!(mt.isMeshStandardMaterial || mt.isMeshBasicMaterial || mt.isMeshLambertMaterial || mt.isMeshPhongMaterial)) return;
    const b = new THREE.Box3().setFromObject(o, true);
    if (!b.intersectsBox(cbox)) return;
    const em = emitInfo(mt);
    const add = (geom) => {
      const isE = !!em;
      const nm = isE ? `E${String(ei++).padStart(5, '0')}` : `C${String(manifest.context.length + ci++).padStart(5, '0')}`;
      const m = new THREE.Mesh(geom, exportMat(mt)); m.name = nm; scene.add(m);
      (isE ? manifest.emitters : manifest.context).push({ name: nm, emit: em });
    };
    if (o.isInstancedMesh) {
      const geoms = []; const mm = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, mm); mm.premultiply(o.matrixWorld);
        const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(mm);
        const c = new THREE.Vector3(); g.computeBoundingBox(); g.boundingBox.getCenter(c);
        if (cbox.containsPoint(c)) geoms.push(g);
      }
      if (geoms.length) for (const g of geoms) add(g);
    } else add(worldGeom(o));
  });

  // ---- lights (world space, three.js units: candela for point / spot, lux-like irradiance for the sun)
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3();
  const near = new THREE.Box3(new THREE.Vector3(reg.X0 - 1, -1, reg.Z0 - 1), new THREE.Vector3(reg.X1 + 1, rect.H + 1, reg.Z1 + 1));
  const poolSet = new Set();
  mav.interior.group.children.forEach((o) => { if (o.isSpotLight) poolSet.add(o); });
  let poolSum = 0;
  mav.scene.traverse((o) => {
    if (!o.isLight || !visibleChain(o) || !(o.intensity > 0)) return;
    o.getWorldPosition(pos);
    const L = { type: o.type, color: [o.color.r, o.color.g, o.color.b], intensity: o.intensity, pos: pos.toArray(), distance: o.distance ?? 0, decay: o.decay ?? 2, cast: o.castShadow };
    if (o.isHemisphereLight) { L.ground = [o.groundColor.r, o.groundColor.g, o.groundColor.b]; manifest.lights.push(L); return; }
    if (o.isDirectionalLight || o.isSpotLight) { o.target.getWorldPosition(tgt); L.target = tgt.toArray(); }
    if (o.isSpotLight) { L.angle = o.angle; L.penumbra = o.penumbra; }
    if (!o.isDirectionalLight) {
      const dist = near.distanceToPoint(pos);
      if (o.distance > 0 && dist > o.distance) return;          // cannot reach the room in real time either
    }
    const inRoom = pos.x > rect.x0 && pos.x < rect.x1 && -pos.z > rect.y0 && -pos.z < rect.y1;
    if (poolSet.has(o) && inRoom) { poolSum += o.intensity; L.replacedByDownlights = true; }
    L.pool = poolSet.has(o);
    manifest.lights.push(L);
  });
  // the pool + key stand in for the room's downlights: bake every downlight, sharing the same total output
  const s = mav.interior.lightSpots[ROOM_ID];
  if (s) {
    const tpl = [...poolSet].find((l) => !l.castShadow);
    manifest.downlights = { pts: s.pts.map(([x, y]) => [x, s.z - 0.03, -y]), each: poolSum / s.pts.length, total: poolSum,
      color: tpl ? [tpl.color.r, tpl.color.g, tpl.color.b] : [1, 0.82, 0.63], angle: tpl?.angle, penumbra: tpl?.penumbra, decay: 2, distance: tpl?.distance };
  }
  manifest.env = { intensity: mav.scene.environmentIntensity, exposure: mav.renderer.toneMappingExposure };
  manifest.counts = { targets: manifest.targets.length, context: manifest.context.length, emitters: manifest.emitters.length };

  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(scene, { binary: true, maxTextureSize: maxTex, onlyVisible: false });
  return { glb, manifest };
}

// ------------------------------------------------------------------ 3. runtime
function bakedVariant(THREE, src, lightMap, intensity, isCeil) {
  const m = src.clone();
  m.clippingPlanes = src.clippingPlanes;                 // keep the shared section-plane array (clone() would copy it)
  m.lightMap = lightMap; m.lightMapIntensity = intensity;
  if (isCeil) m.emissiveIntensity = 0;                    // its emissive stood in for bounce light, which is now baked
  // glossy surfaces (polished marble, lacquer): diffuse comes from the lightmap, but the lamps' specular highlights
  // stay real-time (they move with the eye, a lightmap cannot hold them); matte surfaces drop the light loops entirely.
  const glossy = (src.roughness ?? 1) < 0.45;
  m.onBeforeCompile = (sh) => {
    // the hemisphere fill stays (one cheap term, no loop): it keeps the neutral sky-ish fill of the real-time look;
    // the lightmap gain (baked.json / ?bakegain) is calibrated against it so the room's brightness matches
    const begin = THREE.ShaderChunk.lights_fragment_begin;
    const pre = glossy
      ? `#undef RE_Direct
ReflectedLight mavRL;
#define RE_Direct(a, b, c, d, e, f, g) { mavRL = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0)); RE_Direct_Physical(a, b, c, d, e, f, mavRL); g.directSpecular += mavRL.directSpecular; }
`
      : `#undef RE_Direct
#undef RE_Direct_RectArea
`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', pre + begin);
  };
  m.customProgramCacheKey = () => (glossy ? 'mav-baked-gloss-1' : 'mav-baked-1');
  m.name = (src.name || '') + ' (baked)';
  return m;
}

/** Entry point (viewer.js hook). Default: the whole-flat bake; ?baked=<folder> loads ../build/bake/<folder> instead. */
export async function applyBaked(mav, { dir } = {}) {
  const qv = new URLSearchParams(location.search).get('baked');
  dir = dir || (qv && qv !== '1' && /^[\w-]+$/.test(qv) ? `../build/bake/${qv}` : FLAT_DIR);
  const info = await (await fetch(`${dir}/baked.json`)).json();
  return info.version === 2 ? applyFlat(mav, dir, info) : applyBakedPilot(mav, dir, info);
}

async function applyBakedPilot(mav, dir, info) {
  const THREE = mav.THREE, t0 = performance.now();
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync(`${dir}/${info.glb}`);
  const tl = new THREE.TextureLoader();
  const maps = await Promise.all(info.atlases.map((a) => tl.loadAsync(`${dir}/${a.file}`).then((t) => {
    t.flipY = false; t.channel = 1; t.colorSpace = THREE.SRGBColorSpace;      // sRGB-encoded (L / scale): decoded to linear by the GPU
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(8, mav.renderer.capabilities.getMaxAnisotropy());
    return t;
  })));
  const pieces = new Map();
  gltf.scene.traverse((o) => { if (o.isMesh) pieces.set(o.name, o); });

  const rect = roomRect(mav);
  const { reg, list } = candidates(mav, THREE, rect, { visibleOnly: false });
  const bySig = new Map(info.targets.map((t) => [t.sig, t]));
  const gq = Number(new URLSearchParams(location.search).get('bakegain'));
  const gain = gq > 0 ? gq : (info.gain ?? 1);
  const swaps = [];       // { mesh, orig, rest, baked }
  const used = new Set();
  let missing = 0;
  for (const mesh of list) {
    const sig = meshSig(mav, THREE, mesh);
    const t = bySig.get(sig);
    if (!t || used.has(sig)) continue;
    const piece = pieces.get(t.name);
    if (!piece) { missing++; continue; }
    used.add(sig);
    const { outside, nOut } = splitGeometry(THREE, worldGeom(mesh), reg);
    // back to the mesh's own space
    const inv = mesh.matrixWorld.clone().invert();
    outside.applyMatrix4(inv); if (inv.determinant() < 0) flipWinding(outside);
    outside.computeBoundingBox(); outside.computeBoundingSphere();
    const a = info.atlases[t.atlas];
    const mat = bakedVariant(THREE, mesh.material, maps[t.atlas], a.scale * Math.PI * gain, t.ceil);
    mat.userData.lmBase = a.scale * Math.PI;
    const geo = piece.geometry;
    if (!geo.attributes.uv1) { console.warn('baked piece without uv1', t.name); continue; }
    const baked = new THREE.Mesh(geo, mat);
    // pieces are in world space: undo the parent's transform
    mesh.parent.updateMatrixWorld(true);
    baked.matrixAutoUpdate = false;
    baked.matrix.copy(mesh.parent.matrixWorld).invert();
    baked.castShadow = mesh.castShadow; baked.receiveShadow = false;
    baked.name = 'baked:' + t.name;
    baked.renderOrder = mesh.renderOrder;
    mesh.parent.add(baked);
    const orig = mesh.geometry;
    mesh.geometry = nOut ? outside : new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
    swaps.push({ mesh, orig, rest: mesh.geometry, baked, furniture: t.group === 'furniture' });
  }

  // "As handed over" hides the furniture: the shell was baked furnished, so it goes back to real-time lighting
  const fg = mav.groups.furniture; let fv = fg.visible;
  const setFurnished = (on) => {
    for (const s of swaps) { s.mesh.geometry = on ? s.rest : s.orig; s.baked.visible = on; }
    mav.renderer.shadowMap.needsUpdate = true;
  };
  Object.defineProperty(fg, 'visible', { configurable: true, get: () => fv, set: (v) => { if (v !== fv) { fv = v; setFurnished(v); } else fv = v; } });
  setFurnished(fv);

  // lights whose whole reach is inside the baked room light nothing real-time any more: intensity 0 (count unchanged)
  const zeroed = [];
  const pos = new THREE.Vector3();
  mav.scene.traverse((o) => {
    if (!(o.isPointLight || o.isSpotLight) || !(o.distance > 0)) return;
    if (mav.interior.group.children.includes(o)) return;          // the downlight pool follows the visitor through every room
    o.getWorldPosition(pos);
    const r = o.distance;
    if (pos.x - r >= reg.X0 && pos.x + r <= reg.X1 && pos.z - r >= reg.Z0 && pos.z + r <= reg.Z1) { o.intensity = 0; zeroed.push(o); }
  });

  // compile the new program variant now (ceilings / full walls are hidden in the dollhouse view)
  const vis = [mav.interior.ceil, mav.groups.wallsFull, mav.groups.openingsFull];
  const was = vis.map((g) => g.visible); vis.forEach((g) => { g.visible = true; });
  await mav.renderer.compileAsync(mav.scene, mav.camera);
  vis.forEach((g, i) => { g.visible = was[i]; });
  mav.renderer.shadowMap.needsUpdate = true;
  mav.applyState();
  const stats = { replaced: swaps.length, expected: info.targets.length, missing, zeroedLights: zeroed.length, ms: Math.round(performance.now() - t0) };
  // QA hooks: A/B in the same page (same camera, same GPU state) and live gain calibration
  window.__mavBakedSet = (on) => { fv = fg.visible; setFurnished(on && fv); };
  window.__mavBakedGain = (g) => { for (const s of swaps) s.baked.material.lightMapIntensity = s.baked.material.userData.lmBase * g; };
  stats.gain = gain;
  window.__mavBaked = stats;
  console.log('[baked]', JSON.stringify(stats));
  return stats;
}

// ------------------------------------------------------------------ QA: inventory (scripts/bake_probe.mjs)
export function inventory(mav) {
  const THREE = mav.THREE, list = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  mav.scene.traverse((o) => {
    if (!bakeable(THREE, o) || !visibleChain(o)) return;
    const g = o.geometry, p = g.attributes.position, idx = g.index;
    let area = 0, ck = 0;
    const n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(p, i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(p, i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(p, i2).applyMatrix4(o.matrixWorld);
      area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
      if (i < 3000) ck = (ck * 31 + Math.round((a.x + a.y * 3 + a.z * 7) * 1000)) % 1000000007;
    }
    list.push({ sig: meshSig(mav, THREE, o), group: groupKey(mav, o), mat: o.material.name || '', tris: n / 3, verts: p.count, area: +area.toFixed(3), ck,
      attrs: Object.keys(g.attributes).join(','), gloss: (o.material.roughness ?? 1) < 0.45 });
  });
  return { list };
}

// ================================================================== whole flat (v2)
// One Blender scene for the whole flat, one consistent "lamps on" evening. Each bakeable mesh is swapped 1:1 at
// runtime (same geometry, plus a lightmap UV set and a lightmap material), so no draw calls are added.
// Shipped data: baked.json + uv.bin (Uint16 u,v per triangle corner, in the mesh's own triangle order) + lightmaps.
export const FLAT_DIR = '../build/bake/flat';
const DENSE = (tris, area) => tris > 300 && tris / Math.max(area, 1e-6) > 4000;   // sculpted / tufted pieces stay real-time

function meshArea(THREE, o) {
  const g = o.geometry, p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let area = 0;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
    b.fromBufferAttribute(p, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld);
    c.fromBufferAttribute(p, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return area;
}
/** order-sensitive checksum of the first 1000 triangles (local-space positions: independent of where the mesh sits) */
function triCk(g) {
  const p = g.attributes.position, idx = g.index, n = Math.min(3000, idx ? idx.count : p.count);
  let ck = 0;
  for (let i = 0; i < n; i++) { const v = idx ? idx.getX(i) : i; ck = (ck * 31 + Math.round((p.getX(v) + p.getY(v) * 3 + p.getZ(v) * 7) * 1000)) % 1000000007; }
  return ck;
}
function flatTargets(mav, THREE, visibleOnly) {
  const out = [];
  mav.scene.updateMatrixWorld(true);
  mav.scene.traverse((o) => {
    if (!bakeable(THREE, o)) return;
    if (visibleOnly && !visibleChain(o)) return;
    out.push(o);
  });
  return out;
}

function okMap(t) {
  const im = t && t.image;
  if (!im) return null;
  const ok = (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement && im.naturalWidth > 0) || (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap)
    || (typeof HTMLCanvasElement !== 'undefined' && im instanceof HTMLCanvasElement) || (typeof OffscreenCanvas !== 'undefined' && im instanceof OffscreenCanvas);
  return ok ? t : null;
}
export async function exportFlat(mav, { maxTex = 256 } = {}) {
  const THREE = mav.THREE;
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const I = mav.interior;
  mav.startTour('living'); mav.pause(true);
  // ---- every room's downlights at the output the tour gives that room when you stand in it
  const rooms = mav.walk.rooms.map((r) => ({ id: r.id, name: r.name, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }));
  const poolLights = I.group.children.filter((o) => o.isSpotLight);
  const tpl = poolLights.find((l) => !l.castShadow);
  const downlights = [];
  const pos = new THREE.Vector3();
  for (const [id, s] of Object.entries(I.lightSpots)) {
    const r = rooms.find((q) => q.id === id);
    if (!r || !s.pts.length) continue;
    I.focus(id, []); I.snap();
    let total = 0;
    for (const L of poolLights) { L.getWorldPosition(pos); if (L.intensity > 0 && pos.x > r.x0 - 0.05 && pos.x < r.x1 + 0.05 && -pos.z > r.y0 - 0.05 && -pos.z < r.y1 + 0.05) total += L.intensity; }
    downlights.push({ room: id, pts: s.pts.map(([x, y]) => [x, s.z - 0.03, -y]), each: total / s.pts.length, total });
  }
  const adj = (mav.walk.debug.adj.living || []).map((e) => e.to);
  I.focus('living', adj); I.snap();
  mav.scene.updateMatrixWorld(true);

  const ceilLike = (m) => m.isMeshStandardMaterial && m.emissive && m.color && m.emissive.equals(m.color) && m.roughness === 0.92;
  const matCache = new Map();
  const exportMat = (m) => {
    if (matCache.has(m)) return matCache.get(m);
    let e;
    if (m.isMeshBasicMaterial) e = new THREE.MeshBasicMaterial({ color: m.color.clone(), map: okMap(m.map), side: THREE.DoubleSide, vertexColors: !!m.vertexColors });
    else {
      e = new THREE.MeshStandardMaterial({ color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1), roughness: m.roughness ?? 1, metalness: m.metalness ?? 0,
        map: okMap(m.map), side: THREE.DoubleSide, vertexColors: !!m.vertexColors });
      if (m.emissive && !ceilLike(m) && m.emissiveIntensity > 0) { e.emissive = m.emissive.clone(); e.emissiveIntensity = m.emissiveIntensity; }
    }
    e.name = m.name || m.type;
    matCache.set(m, e);
    return e;
  };
  const emitInfo = (m) => {
    if (m.isMeshBasicMaterial) { const c = m.color; return Math.max(c.r, c.g, c.b) > 1.0 ? [c.r, c.g, c.b] : null; }
    if (m.emissive && !ceilLike(m) && m.emissiveIntensity > 0.05 && Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0) {
      const k = m.emissiveIntensity; return [m.emissive.r * k, m.emissive.g * k, m.emissive.b * k];
    }
    return null;
  };
  const worldIndexed = (mesh) => {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color']) if (mesh.geometry.attributes[k]) g.setAttribute(k, mesh.geometry.attributes[k].clone());
    if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone());
    g.applyMatrix4(mesh.matrixWorld);
    if (mesh.matrixWorld.determinant() < 0) {
      if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
      else flipWinding(g);
    }
    return g;
  };

  const scene = new THREE.Scene();
  const manifest = { rooms, downlights, lights: [], targets: [], context: [], emitters: [], dense: [],
    downlight: tpl ? { color: [tpl.color.r, tpl.color.g, tpl.color.b], angle: tpl.angle, penumbra: tpl.penumbra, distance: tpl.distance, decay: tpl.decay } : null };
  const triChunks = []; let triOff = 0;
  const targets = new Set();
  let n = 0;
  for (const mesh of flatTargets(mav, THREE, true)) {
    const area = meshArea(THREE, mesh), tris = (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3;
    if (DENSE(tris, area)) { manifest.dense.push({ sig: meshSig(mav, THREE, mesh), tris, area }); continue; }
    targets.add(mesh);
    const g = worldIndexed(mesh);
    // vertex ids ride along as a second UV set so the bake can be written back in this mesh's own triangle order
    const vc = g.attributes.position.count, id = new Float32Array(vc * 2);
    for (let v = 0; v < vc; v++) { id[v * 2] = (v % 4096) + 0.5; id[v * 2 + 1] = Math.floor(v / 4096) + 0.5; }
    g.setAttribute('uv1', new THREE.BufferAttribute(id, 2));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vc * 2), 2));
    const name = `T${String(n++).padStart(4, '0')}`;
    const m = new THREE.Mesh(g, exportMat(mesh.material)); m.name = name; scene.add(m);
    const idx = mesh.geometry.index ? new Uint32Array(mesh.geometry.index.array) : null;
    if (idx) triChunks.push(idx);
    manifest.targets.push({ name, sig: meshSig(mav, THREE, mesh), tris, verts: vc, area: +area.toFixed(3), ck: triCk(mesh.geometry), group: groupKey(mav, mesh),
      mat: mesh.material.name || mesh.material.type, ceil: ceilLike(mesh.material), gloss: (mesh.material.roughness ?? 1) < 0.45, emit: emitInfo(mesh.material),
      idxOff: idx ? triOff : -1 });
    if (idx) triOff += idx.length;
  }
  // ---- context: every other visible opaque surface (shadows, bounce, emitters)
  let ci = 0, ei = 0;
  mav.scene.traverse((o) => {
    if (!o.isMesh || targets.has(o) || !visibleChain(o) || Array.isArray(o.material)) return;
    const mt = o.material;
    if (mt.isShadowMaterial || mt.visible === false || mt.transparent || mt.opacity < 1 || mt.transmission > 0 || o.userData.mirrorFor) return;
    if (!(mt.isMeshStandardMaterial || mt.isMeshBasicMaterial || mt.isMeshLambertMaterial || mt.isMeshPhongMaterial || mt.isMeshPhysicalMaterial)) return;
    const em = emitInfo(mt);
    const add = (geom) => {
      for (const k of Object.keys(geom.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geom.deleteAttribute(k);
      const nm = em ? `E${String(ei++).padStart(5, '0')}` : `C${String(ci++).padStart(5, '0')}`;
      const m = new THREE.Mesh(geom, exportMat(mt)); m.name = nm; scene.add(m);
      (em ? manifest.emitters : manifest.context).push({ name: nm, emit: em });
    };
    if (o.isInstancedMesh) {
      const mm = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mm); mm.premultiply(o.matrixWorld); const g = o.geometry.clone(); g.applyMatrix4(mm); add(g); }
    } else add(worldIndexed(o));
  });
  // ---- lights (the downlight pool + key are replaced by every room's downlights above)
  const tgt = new THREE.Vector3();
  mav.scene.traverse((o) => {
    if (!o.isLight || !visibleChain(o) || !(o.intensity > 0) || poolLights.includes(o)) return;
    o.getWorldPosition(pos);
    const L = { type: o.type, color: [o.color.r, o.color.g, o.color.b], intensity: o.intensity, pos: pos.toArray(), distance: o.distance ?? 0, decay: o.decay ?? 2 };
    if (o.isHemisphereLight) return;                                  // stays real-time (one cheap term, kept by the baked shader)
    if (o.isDirectionalLight || o.isSpotLight) { o.target.getWorldPosition(tgt); L.target = tgt.toArray(); }
    if (o.isSpotLight) { L.angle = o.angle; L.penumbra = o.penumbra; }
    manifest.lights.push(L);
  });
  manifest.counts = { targets: manifest.targets.length, context: manifest.context.length, emitters: manifest.emitters.length, dense: manifest.dense.length, lights: manifest.lights.length, downlightRooms: downlights.length };
  const tri = new Uint32Array(triOff); let o2 = 0; for (const c of triChunks) { tri.set(c, o2); o2 += c.length; }
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: maxTex, onlyVisible: false });
  return { glb, manifest, tri: tri.buffer };
}

/** Whole-flat runtime: each baked mesh gets (a) a copy of its geometry with the lightmap UVs as uv1 (vertices are
 *  split only where the lightmap needs a seam) and (b) a lightmap material variant. Both are swapped in while you are
 *  inside (tour / walk) with the flat furnished; the dollhouse, plan and "As handed over" keep the real-time look,
 *  so the flat is always lit one consistent way. No light is added, removed or hidden; no draw call is added. */
async function applyFlat(mav, dir, info) {
  const THREE = mav.THREE, t0 = performance.now();
  const [uvBuf, maps] = await Promise.all([
    fetch(`${dir}/uv.bin`).then((r) => r.arrayBuffer()),
    Promise.all(info.atlases.map((a) => !a ? null : new THREE.TextureLoader().loadAsync(`${dir}/${a.file}`).then((t) => {
      t.flipY = false; t.channel = 1; t.colorSpace = THREE.SRGBColorSpace;   // sRGB-encoded (L / scale), decoded to linear by the GPU
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = Math.min(8, mav.renderer.capabilities.getMaxAnisotropy());
      return t;
    }))),
  ]);
  const UV = new Uint16Array(uvBuf);
  const gq = Number(new URLSearchParams(location.search).get('bakegain'));
  const gain = gq > 0 ? gq : (info.gain ?? 1);
  const bySig = new Map(info.targets.map((t) => [t.sig, t]));
  const swaps = [];
  let skipped = 0;
  for (const mesh of flatTargets(mav, THREE, false)) {
    const t = bySig.get(meshSig(mav, THREE, mesh));
    if (!t || !maps[t.atlas]) continue;
    const g = mesh.geometry, idx = g.index;
    const nt = (idx ? idx.count : g.attributes.position.count) / 3;
    if (nt !== t.tris || triCk(g) !== t.ck) { skipped++; continue; }       // not the geometry that was baked: stays real-time
    // split vertices only where two corners of one vertex need different lightmap UVs
    const nv = g.attributes.position.count;
    const first = new Int32Array(nv).fill(-1), firstKey = new Uint32Array(nv);
    const extra = new Map();
    const src = [], uvs = [];
    const index = new Uint32Array(nt * 3);
    for (let c = 0; c < nt * 3; c++) {
      const v = idx ? idx.getX(c) : c, u = UV[t.off + c * 2], w = UV[t.off + c * 2 + 1], key = (u << 16) | w;
      let ni;
      if (first[v] < 0) { ni = src.length; first[v] = ni; firstKey[v] = key >>> 0; src.push(v); uvs.push(u, w); }
      else if (firstKey[v] === (key >>> 0)) ni = first[v];
      else {
        const k2 = v * 4294967296 + (key >>> 0);
        ni = extra.get(k2);
        if (ni === undefined) { ni = src.length; extra.set(k2, ni); src.push(v); uvs.push(u, w); }
      }
      index[c] = ni;
    }
    const bg = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const n = a.itemSize, arr = new a.array.constructor(src.length * n);
      for (let i = 0; i < src.length; i++) for (let k = 0; k < n; k++) arr[i * n + k] = a.array[src[i] * n + k];
      bg.setAttribute(name, new THREE.BufferAttribute(arr, n, a.normalized));
    }
    bg.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(uvs), 2, true));
    bg.setIndex(new THREE.BufferAttribute(src.length > 65535 ? index : new Uint16Array(index), 1));
    bg.groups = g.groups.slice(); bg.boundingBox = g.boundingBox; bg.boundingSphere = g.boundingSphere;
    if (!bg.boundingSphere) bg.computeBoundingSphere();
    const a = info.atlases[t.atlas];
    const mat = bakedVariant(THREE, mesh.material, maps[t.atlas], a.scale * Math.PI * gain, t.ceil);
    mat.userData.lmBase = a.scale * Math.PI;
    swaps.push({ mesh, rt: [g, mesh.material], bk: [bg, mat] });
  }
  // baked only inside (tour / walk) and only furnished: the flat was baked furnished, in its evening tour state
  let on = null, force = null;
  const want = () => (force ?? true) && !!mav.tour?.active && mav.groups.furniture.visible !== false;
  const set = (v) => {
    if (v === on) return;
    const was = on;
    on = v;
    for (const s of swaps) { const [geo, mat] = v ? s.bk : s.rt; s.mesh.geometry = geo; s.mesh.material = mat; }
    // leaving the tour: give back the lightmaps' GPU memory (3 x 4096², ~256 MB with mipmaps) and the baked geometry copies;
    // they upload again from the decoded images the next time the tour starts
    if (was === true && !v) { for (const t of maps) t?.dispose(); for (const s of swaps) s.bk[0].dispose(); }
    mav.renderer.shadowMap.needsUpdate = true;
    dispatchEvent(new Event('resize'));                       // ask the viewer for a fresh frame
  };
  // compile the baked programs now, behind whatever is on screen (no hitch when the tour starts). They are compiled on stand-in
  // meshes, not swapped into the live scene: a frame drawn while they were swapped in uploaded all three lightmaps to the GPU
  // in the dollhouse view, where they are never shown.
  // (phones, ?lean: queued with the viewer's other background compiles, a couple of programs at a time)
  if (!mav.compileSoon?.(swaps.map((s) => [s.bk[0], s.bk[1], s.mesh]))) {
    const stand = new THREE.Scene();
    for (const s of swaps) {
      const [bg, mat] = s.bk, m = s.mesh;
      const p = m.isInstancedMesh ? new THREE.InstancedMesh(bg, mat, m.count) : new THREE.Mesh(bg, mat);
      p.castShadow = m.castShadow; p.receiveShadow = m.receiveShadow; p.layers.mask = m.layers.mask;
      stand.add(p);
    }
    await mav.renderer.compileAsync(stand, mav.camera, mav.scene);
    stand.clear();
  }
  const tick = () => { set(want()); requestAnimationFrame(tick); };
  tick();
  window.__mavBakedSet = (v) => { force = v ? null : false; set(want()); };
  window.__mavBakedGain = (k) => { for (const s of swaps) s.bk[1].lightMapIntensity = s.bk[1].userData.lmBase * k; };
  const stats = { version: 2, replaced: swaps.length, expected: info.targets.length, skipped, gain, ms: Math.round(performance.now() - t0) };
  window.__mavBaked = stats;
  console.log('[baked]', JSON.stringify(stats));
  return stats;
}
