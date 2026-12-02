// IRIS Tower 1 · Flat D — real-time viewer.
// Geometry comes only from ../plans/iris_t1_flatD_shell.json (measured from the developer's
// to-scale plan by scripts/make_iris_plan.py) and ../plans/iris_t1_flatD_furnish.json.
// Plan axes: x east, y north, z up (metres)  →  three: X = x, Y = z, Z = -y.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createWalk } from './walk.js';
import { createInterior } from './interior.js';
import { createDecor } from './decor.js';
import { createDecor2 } from './decor2.js';
import { createRoomMbed } from './room_mbed.js';
import { createRoomMsuite } from './room_msuite.js';
import { createRoomKitchen } from './room_kitchen.js';
import { createRoomLiving } from './room_living.js';
import { createRoomRest } from './room_rest.js';
import { mergeStatic, collectTextures } from './optimize.js';

const ROOT = '..';
const MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 820;
const TEX_RES = MOBILE ? '1k' : '2k';
const TEX_DIR = MOBILE ? 'textures_1k' : 'textures';
const CUT_H = 1.25;                       // cut-away wall height (m)
const cutPlanes = [];                     // section plane for furniture when walls are cut
const CUT_PLANE = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT_H + 0.02);
const clipMats = new Set();

const $ = (s) => document.querySelector(s);
const loadingText = $('#loading-text');

// ------------------------------------------------------------------ renderer / scene
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 2 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true;
renderer.localClippingEnabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
Object.assign(labelRenderer.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
stage.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f4f1ec');

const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 300);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
controls.minDistance = 4;
controls.maxDistance = 140;
controls.screenSpacePanning = true;

// ------------------------------------------------------------------ helpers
const P = (x, y, z = 0) => new THREE.Vector3(x, z, -y);

/** Planar UVs in metres from world-space position, per-face dominant axis. */
function worldUV(geom, scale = 1) {
  geom = geom.index ? geom.toNonIndexed() : geom;
  const pos = geom.attributes.position, nor = geom.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geom;
}

/** Axis-aligned box from plan coordinates. */
function planBox(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0);
  g.translate((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
  return g;
}

// ------------------------------------------------------------------ materials
const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function tex(id, kind, srgb) {
  const key = `${id}/${kind}`;
  if (texCache.has(key)) return texCache.get(key);
  const t = texLoader.load(`${ROOT}/assets/${TEX_DIR}/${id}/${id}_${kind}_${TEX_RES}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

let MATDEFS = {};
const matCache = new Map();
/** Material from plans/materials.json. scale_m is baked into UVs by worldUV(scale). */
function material(key) {
  if (matCache.has(key)) return matCache.get(key);
  const d = MATDEFS[key] || { color: [0.8, 0.8, 0.8] };
  let m;
  if (d.transmission) {
    m = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(...d.color), roughness: d.roughness ?? 0.05, metalness: 0,
      transparent: true, opacity: 0.22, envMapIntensity: 1.2, depthWrite: false, side: THREE.DoubleSide,
    });
  } else {
    m = new THREE.MeshStandardMaterial({
      roughness: d.roughness ?? 0.6, metalness: d.metallic ?? 0, envMapIntensity: 0.9,
    });
    if (d.texture) {
      m.map = tex(d.texture, 'diff', true);
      m.normalMap = tex(d.texture, 'nor_gl', false);
      m.normalScale.set(0.8, 0.8);
      m.roughnessMap = tex(d.texture, 'rough', false);
      m.roughness = 1.0 * (d.roughness != null ? Math.min(1, d.roughness * 1.6 + 0.2) : 1);
      m.color = d.tint ? new THREE.Color(...d.tint) : new THREE.Color(1, 1, 1);
    } else {
      m.color = new THREE.Color().setRGB(...(d.color || [0.8, 0.8, 0.8]), THREE.SRGBColorSpace);
      if (d.normal_texture) {           // paint: flat colour + only the surface relief of a texture
        m.normalMap = tex(d.normal_texture, 'nor_gl', false);
        m.normalScale.set(d.normal_scale ?? 0.4, d.normal_scale ?? 0.4);
      }
    }
  }
  m.name = key;
  m.userData.scale = d.scale_m || 1;
  matCache.set(key, m);
  return m;
}

// ------------------------------------------------------------------ data
async function json(p) { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); }

const groups = {
  shell: new THREE.Group(), wallsFull: new THREE.Group(), wallsCut: new THREE.Group(),
  openingsFull: new THREE.Group(), openingsCut: new THREE.Group(),
  fitted: new THREE.Group(), furniture: new THREE.Group(), fixtures: new THREE.Group(), labels: new THREE.Group(),
};
const root = new THREE.Group();
Object.values(groups).forEach((g) => root.add(g));
scene.add(root);

let plan, furnish, center = new THREE.Vector3(), span = 20;
const floorMeshes = [];
let walk, interior, decor, decor2, roomMbed, roomSuite, roomKitchen, roomLiving, sun, hemi, bloom, roomRest;

function buildShell() {
  const H = plan.wall_height;
  // walls: full height and cut-away versions, merged into one draw call each
  for (const [grp, cut] of [[groups.wallsFull, H], [groups.wallsCut, CUT_H]]) {
    const geoms = [];
    for (const [x0, y0, z0, x1, y1, z1] of plan.wall_boxes) {
      if (z0 >= cut) continue;
      geoms.push(planBox(x0, y0, z0, x1, y1, Math.min(z1, cut)));
    }
    const wm = material('wall_paint');
    const g = worldUV(mergeGeometries(geoms.map((g) => g.toNonIndexed())), wm.userData.scale);
    const mesh = new THREE.Mesh(g, wm);
    mesh.castShadow = mesh.receiveShadow = true;
    grp.add(mesh);
    // wall-top band so cut walls read like an architectural section
    if (cut < H) {
      const caps = [];
      for (const [x0, y0, z0, x1, y1, z1] of plan.wall_boxes) {
        if (z0 < cut && z1 >= cut - 0.001) caps.push(planBox(x0, y0, cut - 0.002, x1, y1, cut + 0.004).toNonIndexed());
      }
      const cm = new THREE.Mesh(mergeGeometries(caps), new THREE.MeshStandardMaterial({ color: '#4a433b', roughness: 0.85 }));
      grp.add(cm);
    }
  }

  // floors
  const byMat = {};
  for (const r of plan.rooms) {
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const g = planBox(x0, y0, -0.02, x1, y1, r.kind === 'out' ? -0.005 : 0.0).toNonIndexed();
    (byMat[r.floor] ||= []).push(g);
    // skirting
    if (r.kind !== 'out') {
      let t = 0.012, h = 0.08;
      // skip edges shared with an adjoining open room (e.g. the living–dining hall)
      const touching = (ax, v, lo, hi) => plan.rooms.some((o) => o !== r && o.poly.some((p, i) => {
        const q = o.poly[(i + 1) % o.poly.length];
        return Math.abs(p[ax] - v) < 0.01 && Math.abs(q[ax] - v) < 0.01 &&
          Math.min(Math.max(p[1 - ax], q[1 - ax]), hi) - Math.max(Math.min(p[1 - ax], q[1 - ax]), lo) > 0.3;
      }));
      const mk = r.floor === 'floor_marble_ivory';
      if (mk) { t = 0.016; h = 0.1; }      // 100 mm marble skirting
      const S = byMat[mk ? 'skirting_marble' : 'skirting'] ||= [];   // marble skirting in the living / dining hall (p30)
      if (!touching(1, y0, x0, x1)) S.push(planBox(x0, y0, 0, x1, y0 + t, h).toNonIndexed());
      if (!touching(1, y1, x0, x1)) S.push(planBox(x0, y1 - t, 0, x1, y1, h).toNonIndexed());
      if (!touching(0, x0, y0, y1)) S.push(planBox(x0, y0, 0, x0 + t, y1, h).toNonIndexed());
      if (!touching(0, x1, y0, y1)) S.push(planBox(x1 - t, y0, 0, x1, y1, h).toNonIndexed());
    }
    // label
    const el = document.createElement('div');
    el.className = 'room-label';
    const w = x1 - x0, d = y1 - y0;
    el.innerHTML = `${r.name}<small>${w.toFixed(1)} × ${d.toFixed(1)} m</small>`;
    const lab = new CSS2DObject(el);
    lab.position.copy(P((x0 + x1) / 2, (y0 + y1) / 2, 0.05));
    if (w * d > 2.2) groups.labels.add(lab);
  }
  for (const [k, gs] of Object.entries(byMat)) {
    const m = material(k);
    const mesh = new THREE.Mesh(worldUV(mergeGeometries(gs), m.userData.scale), m);
    mesh.receiveShadow = true;
    groups.shell.add(mesh);
    if (!k.startsWith('skirting')) floorMeshes.push(mesh);
  }

  // openings: glass, frames, door leaves (full + cut versions)
  for (const [grp, cut] of [[groups.openingsFull, H], [groups.openingsCut, CUT_H]]) {
    const frames = [], glass = [], doors = [], dframes = [];
    for (const o of plan.openings) {
      const [x0, y0, x1, y1] = o.rect;
      const along = o.axis === 'x' ? [x0, x1] : [y0, y1];
      const across = o.axis === 'x' ? [y0, y1] : [x0, x1];
      const mid = (across[0] + across[1]) / 2;
      const z0 = o.z0, z1 = Math.min(o.z1, cut);
      if (z0 >= cut) continue;
      const B = (a0, a1, c0, c1, zz0, zz1) => (o.axis === 'x' ? planBox(a0, c0, zz0, a1, c1, zz1) : planBox(c0, a0, zz0, c1, a1, zz1)).toNonIndexed();
      const L = along[1] - along[0];
      if (o.kind === 'window' || o.kind === 'vent' || o.kind === 'slider') {
        glass.push(B(along[0], along[1], mid - 0.006, mid + 0.006, z0 + 0.03, z1 - 0.01));
        const f = 0.05, t = 0.07;
        const c = [mid - t / 2, mid + t / 2];
        frames.push(B(along[0], along[0] + f, ...c, z0, z1), B(along[1] - f, along[1], ...c, z0, z1), B(along[0], along[1], ...c, z0, z0 + f));
        if (o.z1 <= cut) frames.push(B(along[0], along[1], ...c, z1 - f, z1));
        const panels = Math.max(1, Math.round(L / (o.kind === 'slider' ? 1.2 : 1.0)));
        for (let k = 1; k < panels; k++) { const s = along[0] + (L * k) / panels; frames.push(B(s - 0.025, s + 0.025, ...c, z0, z1)); }
      } else if (o.kind === 'door') {
        // leaf open ~82° into the room, hinged at along[0]
        const leafH = Math.min(o.z1 - 0.01, cut);
        const g = new THREE.BoxGeometry(L - 0.02, leafH, 0.042);
        g.translate((L - 0.02) / 2, leafH / 2, 0);
        const ang = THREE.MathUtils.degToRad(82);
        if (o.axis === 'x') { g.rotateY(-ang); g.translate(along[0] + 0.01, 0, -mid); }
        else { g.rotateY(Math.PI / 2 - ang); g.translate(mid, 0, -(along[0] + 0.01)); }
        doors.push(g.toNonIndexed());
        dframes.push(B(along[0], along[0] + 0.04, across[0], across[1], 0, z1), B(along[1] - 0.04, along[1], across[0], across[1], 0, z1));
        if (o.z1 <= cut) dframes.push(B(along[0], along[1], across[0], across[1], o.z1, o.z1 + 0.04));
        // architraves: 70 mm casing, 15 mm proud, on both wall faces (sides + head)
        const aw = 0.07, ap = 0.015, top = o.z1 <= cut ? o.z1 + aw : z1;
        for (const [c0, c1] of [[across[0] - ap, across[0]], [across[1], across[1] + ap]]) {
          dframes.push(B(along[0] - aw, along[0], c0, c1, 0, top), B(along[1], along[1] + aw, c0, c1, 0, top));
          if (o.z1 <= cut) dframes.push(B(along[0], along[1], c0, c1, o.z1, o.z1 + aw));
        }
      }
    }
    for (const [list, key, shadow] of [[frames, 'aluminium', true], [glass, 'glass', false], [doors, 'door_wood', true], [dframes, 'door_frame', true]]) {
      if (!list.length) continue;
      const m = material(key);
      const mesh = new THREE.Mesh(worldUV(mergeGeometries(list), m.userData.scale), m);
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      if (key === 'glass') mesh.renderOrder = 2;
      grp.add(mesh);
    }
  }
  // balcony glass balustrades + handrails (1.1 m)
  const rg = [], hr = [];
  for (const [x0, y0, x1, y1] of plan.railings) {
    rg.push(planBox(x0, y0, 0, x1, y1, 1.08).toNonIndexed());
    hr.push(planBox(x0 - 0.015, y0 - 0.015, 1.08, x1 + 0.015, y1 + 0.015, 1.11).toNonIndexed());
  }
  const rgm = new THREE.Mesh(mergeGeometries(rg), material('glass')); rgm.renderOrder = 2;
  const hrm = new THREE.Mesh(mergeGeometries(hr), material('aluminium')); hrm.castShadow = true;
  groups.shell.add(rgm, hrm);

  // framing
  const box = new THREE.Box3().setFromObject(groups.wallsFull);
  box.getCenter(center);
  const size = box.getSize(new THREE.Vector3());
  span = Math.max(size.x, size.z);
  // ground plane that catches the shadow of the building
  const ground = new THREE.Mesh(new THREE.CircleGeometry(span * 1.4, 64), new THREE.ShadowMaterial({ opacity: 0.12 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(center.x, -0.021, center.z); ground.receiveShadow = true;
  scene.add(ground);
}

// ------------------------------------------------------------------ furniture
const gltf = new GLTFLoader();
const modelCache = new Map();
function loadModel(url) {
  if (!modelCache.has(url)) {
    modelCache.set(url, gltf.loadAsync(url).then((g) => {
      const obj = g.scene;
      obj.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material) o.material.envMapIntensity = 0.9; } });
      // origin at floor centre
      const b = new THREE.Box3().setFromObject(obj);
      const c = b.getCenter(new THREE.Vector3());
      obj.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
      const wrap = new THREE.Group(); wrap.add(obj);
      return wrap;
    }).catch((e) => { console.warn('model failed', url, e); return null; }));
  }
  return modelCache.get(url);
}
const pxToPlan = (px) => {
  const f = furnish.px_frame;
  return [(px[0] - f.x0) / f.scale, (f.y0 - px[1]) / f.scale];
};
const ASSET_FILE = (id) => `${ROOT}/assets/${MOBILE ? 'models_1k' : 'models'}/${id}/${id}_2k.gltf`;
const KIND_FILE = (item) => `${ROOT}/build/kinds/${item.id}.glb`;

// role materials for procedural pieces ('role:<name>' material names inside the GLB)
const roleSlots = [];
function applyStyle(styleKey) {
  const st = furnish.styles[styleKey] || furnish.styles.raghava;
  const roles = st.roles;
  for (const { mesh, role, item } of roleSlots) {
    if (mesh.userData.lockMat) continue;          // e.g. patterned carpets keep their own material
    const key = item?.style_roles?.[styleKey]?.[role] || roles[role];
    if (!key) continue;
    const m = material(key);
    mesh.material = m;
    // GLB UVs are in metres; divide by this material's texture size
    const uvM = mesh.geometry.userData.uvMetres;
    if (uvM) {
      const uv = mesh.geometry.attributes.uv, s = m.userData.scale || 1;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uvM[i * 2] / s, uvM[i * 2 + 1] / s);
      uv.needsUpdate = true;
    }
  }
  // re-tint photo-scanned assets for this style (e.g. grey upholstery on the show-flat chairs)
  const tints = st.asset_tints || {};
  for (const { mesh, asset } of assetSlots) {
    const c = tints[asset];
    const flat = typeof c === 'string' && c.startsWith('flat:');      // solid upholstery colour
    // keep wood/metal parts (light or metallic) as scanned; recolour only the dark upholstery
    const upholstery = !/leg|wood|frame|metal|base/i.test(mesh.material.name || '');
    mesh.material.map = flat && upholstery ? null : mesh.userData.origMap;
    mesh.material.color.copy(c && (!flat || upholstery) ? new THREE.Color(flat ? c.slice(5) : c) : mesh.userData.origColor);
    mesh.material.needsUpdate = true;
  }
}
const assetSlots = [];

async function buildFurniture() {
  const jobs = furnish.furniture.filter((i) => !i.skip).map(async (item) => {
    const url = item.kind ? KIND_FILE(item) : ASSET_FILE(item.asset);
    const src = await loadModel(url);
    if (!src) return;
    const inst = src.clone(true);
    if (item.kind) {
      inst.traverse((o) => {
        if (o.isMesh && o.material?.name?.startsWith('role:')) {
          const role = o.material.name.slice(5);
          o.geometry = o.geometry.clone();
          const uv = o.geometry.attributes.uv;
          if (uv) o.geometry.userData.uvMetres = Float32Array.from(uv.array);
          o.castShadow = o.receiveShadow = true;
          roleSlots.push({ mesh: o, role, item });
        }
      });
    }
    if (!item.kind) {
      inst.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.userData.origColor = o.material.color.clone();
          o.userData.origMap = o.material.map;
          assetSlots.push({ mesh: o, asset: item.asset });
        }
      });
    }
    const [x, y] = pxToPlan(item.px);
    inst.position.copy(P(x, y, item.z || 0));
    inst.rotation.y = THREE.MathUtils.degToRad(item.rot || 0);
    if (item.scale) inst.scale.setScalar(item.scale);
    inst.name = item.id;
    (item.fixed ? groups.fitted : groups.furniture).add(inst);
  });
  await Promise.all(jobs);
  registerClipping();
}
function registerClipping() {
  for (const g of [groups.furniture, groups.fitted]) {
    g.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) { m.clippingPlanes = cutPlanes; m.clipShadows = true; m.side = THREE.DoubleSide; clipMats.add(m); }
    });
  }
}
function setSection(on) {
  cutPlanes.length = 0;
  if (on) cutPlanes.push(CUT_PLANE);
  clipMats.forEach((m) => { m.needsUpdate = true; });
}

// ------------------------------------------------------------------ fixtures (tappable)
const fixtureMeshes = [];
const hiMat = new THREE.MeshStandardMaterial({ color: '#d79f47', emissive: '#d79f47', emissiveIntensity: 1.2, roughness: 0.3 });
function buildFixtures() {
  const H = plan.wall_height;
  for (const fx of furnish.fixtures) {
    const [x, y] = pxToPlan(fx.px);
    let mesh;
    const base = new THREE.MeshStandardMaterial({ color: '#f5f3ef', emissive: '#fff4e0', emissiveIntensity: 0.25, roughness: 0.35 });
    if (fx.model) {
      // real lamp model hung from the ceiling; every mesh in it is tappable
      const holder = new THREE.Group();
      holder.position.copy(P(x, y, 0));
      groups.fixtures.add(holder);
      loadModel(ASSET_FILE(fx.model)).then((src) => {
        if (!src) return;
        const lamp = src.clone(true);
        const b = new THREE.Box3().setFromObject(lamp);
        const h = b.max.y - b.min.y;
        const drop = Math.min(h, H - (fx.z || 2.1));
        const sc = drop / h;
        lamp.scale.setScalar(Math.max(sc, 0.6));
        lamp.position.y = H - h * Math.max(sc, 0.6);
        lamp.traverse((o) => {
          if (o.isMesh) {
            o.material = o.material.clone();
            o.userData.fixture = fx; o.userData.base = o.material;
            fixtureMeshes.push(o);
          }
        });
        holder.add(lamp);
      });
      continue;
    }
    if (fx.proxy) {
      // the visible lamp is built by a room module (room_living.js); this is its invisible tap target, lit when selected
      base.visible = false;
      mesh = new THREE.Mesh(new THREE.BoxGeometry(fx.w || 0.4, 0.1, fx.d || 0.4), base);
      mesh.position.copy(P(x, y, fx.z || 2));
    } else if (fx.type === 'pendant') {
      const z = fx.z || H - 0.9, r = fx.r || 0.22;
      const g = new THREE.CylinderGeometry(r, r * 1.05, 0.22, 48, 1, true);
      mesh = new THREE.Mesh(g, base);
      mesh.material.side = THREE.DoubleSide;
      mesh.position.copy(P(x, y, z));
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, H - z), new THREE.MeshStandardMaterial({ color: '#111' }));
      cord.position.copy(P(x, y, (H + z) / 2 + 0.11));
      groups.fixtures.add(cord);
    } else {
      // flush LED panel: thin aluminium frame with a lit diffuser (still the tappable fixture)
      base.color.set('#f3f0ea'); base.emissive.set('#ffe2b8'); base.emissiveIntensity = 0.35; base.roughness = 0.6;
      mesh = new THREE.Mesh(new THREE.BoxGeometry(fx.w || 0.6, 0.012, fx.d || 0.6), base);
      mesh.position.copy(P(x, y, H - 0.006));
    }
    mesh.userData.fixture = fx;
    mesh.userData.base = base;
    groups.fixtures.add(mesh);
    fixtureMeshes.push(mesh);
  }
}

// ------------------------------------------------------------------ lighting
async function buildLighting() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const hdr = await new HDRLoader().loadAsync(`${ROOT}/assets/hdris/kloofendal_48d_partly_cloudy_puresky_2k.hdr`);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.95;
  hdr.dispose();

  sun = new THREE.DirectionalLight('#fff1dc', 3.2);
  const dir = new THREE.Vector3(-0.55, 1.0, 0.65).normalize();
  sun.position.copy(center).addScaledVector(dir, 40);
  sun.target.position.copy(center);
  sun.castShadow = true;
  const s = span * 0.62;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.mapSize.set(MOBILE ? 2048 : 4096, MOBILE ? 2048 : 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  hemi = new THREE.HemisphereLight('#fbf8f2', '#b9ab98', 0.35);
  scene.add(hemi);
}

// ------------------------------------------------------------------ post-processing
let composer, gtao;
function buildComposer() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.85;
  gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: MOBILE ? 8 : 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: MOBILE ? 8 : 16 });
  composer.addPass(gtao);
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.25, 0.35, 2.6);   // only true emitters bloom
  bloom.enabled = false;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
}

// ------------------------------------------------------------------ UI state
const Q = new URLSearchParams(location.search);
const state = { variant: Q.get('variant') || 'furnished', style: Q.get('style') || 'raghava',
  cut: Q.get('walls') !== 'full', labels: false, top: false };
if (Q.has('clean')) document.body.classList.add('clean');
if (Q.has('app')) document.body.classList.add('in-app');      // inside the MAV iPhone app: room for its close button
function applyState() {
  groups.wallsFull.visible = !state.cut; groups.wallsCut.visible = state.cut;
  groups.openingsFull.visible = !state.cut; groups.openingsCut.visible = state.cut;
  groups.furniture.visible = state.variant === 'furnished';
  groups.labels.visible = state.labels;
  document.querySelectorAll('[data-variant]').forEach((b) => b.setAttribute('aria-checked', b.dataset.variant === state.variant));
  document.querySelectorAll('[data-style]').forEach((b) => b.setAttribute('aria-checked', b.dataset.style === state.style));
  $('#styles').classList.toggle('hidden', state.variant !== 'furnished');
  $('#walls').setAttribute('aria-pressed', state.cut);
  $('#labels').setAttribute('aria-pressed', state.labels);
  $('#top').setAttribute('aria-pressed', state.top);
  applyStyle(state.style);
  decor?.applyStyle(state.style);
  decor2?.applyStyle(state.style);
  registerClipping();
  setSection(state.cut);
}
document.querySelectorAll('[data-variant]').forEach((b) => b.onclick = () => { state.variant = b.dataset.variant; applyState(); });
document.querySelectorAll('[data-style]').forEach((b) => b.onclick = () => { state.style = b.dataset.style; applyState(); });
$('#walls').onclick = () => { state.cut = !state.cut; applyState(); };
$('#labels').onclick = () => { state.labels = !state.labels; applyState(); };
$('#top').onclick = () => { state.top = !state.top; applyState(); flyTo(state.top ? 'top' : 'home'); };

// camera moves
let fly = null;
function views() {
  // distance that fits the whole flat in the current viewport (portrait phones need more)
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const fit = (span * 0.62) / Math.tan(fov / 2) / Math.min(1, camera.aspect * 1.15);
  const d = fit * 0.92;
  return {
    home: { pos: center.clone().add(new THREE.Vector3(d * 0.5, d * 0.72, d * 0.56)), target: center.clone() },
    top: { pos: center.clone().add(new THREE.Vector3(0, fit * 1.02, 0.02)), target: center.clone() },
  };
}
function flyTo(name) {
  const v = views()[name];
  fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: v.pos, t1: v.target };
}

// fixture picking
const ray = new THREE.Raycaster();
let selected = null, downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  const nd = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(nd, camera);
  const hit = ray.intersectObjects(fixtureMeshes, false)[0];
  if (walk?.active) { if (hit) select(hit.object); return; }
  if (!hit && state.top && walk) {        // plan view: tap a room to walk into it
    const f = ray.intersectObjects(floorMeshes, false)[0];
    const r = f && walk.rooms.find((q) => { const x = f.point.x, y = -f.point.z; return x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1; });
    if (r) { startWalk(r.id); return; }
  }
  select(hit ? hit.object : null);
});
function select(mesh) {
  if (selected) selected.material = selected.userData.base;
  selected = mesh;
  const card = $('#card');
  if (!mesh) { card.hidden = true; return; }
  mesh.material = hiMat;
  const fx = mesh.userData.fixture;
  $('#card-room').textContent = fx.room;
  $('#card-name').textContent = fx.name;
  card.hidden = false;
}
$('#card-close').onclick = () => select(null);
$('#card-report').onclick = () => {
  const fx = selected?.userData.fixture;
  if (!fx) return;
  // when embedded in the MAV app, hand the fixture to native code
  window.webkit?.messageHandlers?.mav?.postMessage({ type: 'report', fixture: fx });
  window.parent?.postMessage({ type: 'mav-report', fixture: fx }, '*');
  $('#card-report').textContent = 'Sent to MAV';
  setTimeout(() => { $('#card-report').textContent = 'Report a problem'; }, 1800);
};

// ------------------------------------------------------------------ walk-through
const WALK_ROOMS = ['drawing', 'tv', 'living', 'dining', 'kitchen', 'wetk', 'mbed', 'mcloset', 'mtoilet', 'bed2', 'bed3', 'bed4', 'sitout_s', 'sitout_w', 'pooja', 'utility'];
let saved = null;
let lightMode = 'day';
/** Day: sunlight through the windows + soft sky, artificial light almost off. Evening: warm downlights + cove. */
function setLight(mode) {
  lightMode = mode;
  if (mode === 'day') {
    // late-afternoon sun does the work: low, warm, crisp shadows; sky fill kept low so rooms keep their shade
    scene.environmentIntensity = 0.2;
    hemi.color.set('#fff1de'); hemi.groundColor.set('#bfae96'); hemi.intensity = 0.45;
    sun.color.set('#ffd9a6'); sun.intensity = 12.0;
    renderer.toneMappingExposure = 1.08;
    bloom.strength = 0.08;
    interior.setLevel(0);
    roomMbed?.setLevel(0); roomSuite?.setLevel(0); roomKitchen?.setLevel(0); roomLiving?.setLevel(0);
  } else {
    scene.environmentIntensity = 0.18;
    hemi.color.set('#ffe9cf'); hemi.groundColor.set('#d9c4a6'); hemi.intensity = 0.4;
    sun.color.set('#ffcf9a'); sun.intensity = 1.2;
    renderer.toneMappingExposure = 1.05;
    bloom.strength = 0.25;
    interior.setLevel(1);
    roomMbed?.setLevel(1); roomSuite?.setLevel(1); roomKitchen?.setLevel(1); roomLiving?.setLevel(1);
  }
  aimSun();
  if (mirrorRooms.length) mirrorQueue = [...mirrorRooms];   // reflections follow the new light, one room per frame
  invalidate(90);
  const b = document.querySelector('#walk-light');
  if (b) b.textContent = mode === 'day' ? 'Evening' : 'Day';
}
// In walk mode the sun's shadow map is fitted to the room you are in, so its shadows are crisp.
const SUN_DAY = new THREE.Vector3(-0.71, 0.5, 0.49).normalize();     // ~4 pm: low sun from the west-south-west
const SUN_EVE = new THREE.Vector3(-0.55, 1.0, 0.65).normalize();
let sunRoom = null;
function aimSun(r) {
  if (r) sunRoom = r;
  if (!sunRoom || !walk?.active) return;
  const c = P((sunRoom.x0 + sunRoom.x1) / 2, (sunRoom.y0 + sunRoom.y1) / 2, 1.2);
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(lightMode === 'day' ? SUN_DAY : SUN_EVE, 30);
  const s = Math.max(sunRoom.x1 - sunRoom.x0, sunRoom.y1 - sunRoom.y0) / 2 + 3.5;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 70 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.radius = 1.5;
}
function resetSun() {
  const dir = new THREE.Vector3(-0.55, 1.0, 0.65).normalize(), s = span * 0.62;
  sun.target.position.copy(center); sun.position.copy(center).addScaledVector(dir, 40);
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix(); sun.shadow.radius = 3;
}
function startWalk(roomId) {
  select(null);
  $('#rooms-sheet').hidden = true;
  walk.walkTo(roomId);
}
function enterWalk() {
  saved = { cut: state.cut, labels: state.labels, top: state.top };
  state.cut = false; state.labels = false; state.top = false;
  applyState();
  interior.group.visible = true;
  setLight(lightMode);
  bloom.enabled = true;
  gtao.blendIntensity = 1.0;
  document.body.classList.add('walking');
}
function leaveWalk() {
  interior.group.visible = false;
  sunRoom = null; resetSun();
  scene.environmentIntensity = 0.95; hemi.color.set('#fbf8f2'); hemi.groundColor.set('#b9ab98'); hemi.intensity = 0.35; sun.intensity = 3.2;
  renderer.toneMappingExposure = 1.25; bloom.enabled = false; gtao.blendIntensity = 0.85;
  camera.fov = 32; camera.updateProjectionMatrix();
  Object.assign(state, saved || {});
  applyState();
  document.body.classList.remove('walking');
  const v = views().home;
  camera.position.copy(v.pos); controls.target.copy(v.target); controls.update();
}
function buildRoomSheet() {
  const list = $('#rooms-list');
  list.innerHTML = '';
  for (const id of WALK_ROOMS) {
    const r = walk.rooms.find((q) => q.id === id);
    if (!r) continue;
    const b = document.createElement('button');
    const w = (r.x1 - r.x0).toFixed(1), d = (r.y1 - r.y0).toFixed(1);
    b.innerHTML = `<span>${id === 'sitout_s' ? 'Dining sitout' : id === 'sitout_w' ? 'Living sitout' : r.name}</span><small>${w} × ${d} m</small>`;
    b.onclick = () => startWalk(id);
    list.appendChild(b);
  }
}
$('#walk').onclick = () => { $('#rooms-sheet').hidden = !$('#rooms-sheet').hidden; };
$('#walk-rooms').onclick = () => { $('#rooms-sheet').hidden = !$('#rooms-sheet').hidden; };
$('#rooms-close').onclick = () => { $('#rooms-sheet').hidden = true; };
$('#walk-skip').onclick = () => walk.skip();
$('#walk-light').onclick = () => setLight(lightMode === 'day' ? 'evening' : 'day');
$('#walk-exit').onclick = () => { $('#rooms-sheet').hidden = true; walk.exit(); };

// ------------------------------------------------------------------ boot
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); labelRenderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
});

async function boot() {
  [plan, furnish, { materials: MATDEFS }] = await Promise.all([
    json(`${ROOT}/plans/iris_t1_flatD_shell.json`),
    json(`${ROOT}/plans/iris_t1_flatD_furnish.json`),
    json(`${ROOT}/plans/materials.json`),
  ]);
  performance.mark('plans');
  loadingText.textContent = 'Building the flat';
  buildShell();
  buildFixtures();
  performance.mark('shell');
  await buildLighting();
  const v = views().home;
  camera.position.copy(v.pos); controls.target.copy(v.target);
  if (Q.has('cam')) {   // x,y,z,tx,ty,tz in plan metres + vertical fov (deg): matches the Blender stills
    const [x, y, z, tx, ty, tz, fov] = Q.get('cam').split(',').map(Number);
    camera.position.copy(P(x, y, z)); controls.target.copy(P(tx, ty, tz));
    camera.fov = fov; camera.updateProjectionMatrix();
  }
  controls.update();
  performance.mark('lighting');
  buildComposer();
  applyState();
  loadingText.textContent = 'Furnishing';
  performance.mark('composer');
  await buildFurniture();
  loadingText.textContent = 'Finishing touches';
  decor = createDecor({ THREE, P, groups, furnish, plan, pxToPlan, loadModel, ASSET_FILE, material, RoundedBoxGeometry, ROOT });
  performance.mark('furniture+decor0');
  await decor.ready;
  decor2 = createDecor2({ THREE, groups, furnish, plan, ROOT, RoundedBoxGeometry });
  performance.mark('decor');
  roomMbed = createRoomMbed({ THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan });
  performance.mark('mbed');
  roomSuite = createRoomMsuite({ THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan, mats: roomMbed.mats });
  performance.mark('msuite');
  roomKitchen = createRoomKitchen({ THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan, mats: roomMbed.mats });
  performance.mark('rooms1');
  performance.mark('kitchen');
  interior = createInterior({ THREE, plan, P, planBox, mergeGeometries, material, worldUV });
  roomLiving = createRoomLiving({ THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan, mats: roomMbed.mats });
  performance.mark('living');
  roomRest = createRoomRest({ THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan }, roomLiving.kit);
  interior.group.add(roomMbed.lights, roomSuite.lights, roomKitchen.lights, roomLiving.lights);
  scene.add(interior.group);
  registerClipping();
  // focal piece per room: arrival frames the room around it
  const FOCAL = { tv: 'tv_unit', living: 'living_sofa_s', dining: 'dining_table', drawing: 'drawing_table', kitchen: 'kitchen_island', wetk: 'wetk_run', utility: 'utility_washer',
    mbed: 'mbed_bed', mcloset: 'closet_m_wardrobe_1', mtoilet: 'mtoilet_vanity', bed2: 'bed2_bed', bed3: 'bed3_bed', bed4: 'kids_bed_1', sitout_s: 'sitout_s_table', sitout_w: 'sitout_w_sofa' };
  const focal = {};
  for (const [room, id] of Object.entries(FOCAL)) { const it = furnish.furniture.find((i) => i.id === id); if (it) focal[room] = pxToPlan(it.px); }
  // keep stand points out of tall furniture footprints
  const tall = [];
  [groups.furniture, groups.fitted].forEach((g) => g.children.forEach((o) => {
    const b = new THREE.Box3().setFromObject(o);
    if (b.max.y - b.min.y > 0.7 && b.min.y < 1.2) tall.push([b.min.x - 0.35, -b.max.z - 0.35, b.max.x + 0.35, -b.min.z + 0.35]);   // overhead pieces (pendant, drying rack) don't block
  }));
  const blocked = (x, y) => tall.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
  walk = createWalk({ THREE, camera, controls, renderer, plan, P, floorMeshes, focal, blocked, focalHeight: 0.9,
    onEnter: enterWalk, onExit: leaveWalk,
    onRoom: (r) => {
      $('#walk-room').textContent = r.kind === 'out' ? (r.id === 'sitout_s' ? 'Dining sitout' : r.name) : r.name;
      interior.focus(r.id, walk.debug.adj[r.id].map((e) => e.to));
      aimSun(r);
      roomSuite?.refresh(r.id, renderer, scene);
      roomRest?.refresh(r.id, renderer, scene);
    } });
  performance.mark('rest+walk');
  buildRoomSheet();
  applyState();
  if (Q.get('walk')) { startWalk(Q.get('walk')); if (Q.has('instant')) walk.skip(); }
  if (Q.get('view') === 'top') {
    state.top = true; applyState();
    const t = views().top; camera.position.copy(t.pos); controls.target.copy(t.target); controls.update();
  }
  loadingText.textContent = 'Preparing the walk-through';
  await prepare();
  $('#loading').classList.add('done');
  setTimeout(() => { $('#loading').hidden = true; }, 700);
  window.__mavReady = true;
  window.webkit?.messageHandlers?.mav?.postMessage({ type: 'ready', ms: Math.round(performance.now()) });   // the MAV app fades the viewer in
  document.title = 'READY';
  window.__mav = { THREE, camera, controls, scene, groups, state, applyState, P, pxToPlan, get walk() { return walk; }, startWalk, renderer, interior, get stats() { return prepStats; }, get why() { return frameWhy; },
    pause: (on) => { paused = !!on; if (!paused) { clock.getDelta(); invalidate(30); } },
    // QA: render one frame and return it as a PNG blob (canvas only, no UI)
    capture: () => new Promise((res) => { renderFrame(); renderer.domElement.toBlob(res, 'image/png'); }) };
}

// ------------------------------------------------------------------ phone performance (same picture, less work)
let frameWhy = '', mirrorRooms = [], mirrorQueue = [], prepStats = null, paused = false, needFrames = 2;
const invalidate = (n = 2) => { needFrames = Math.max(needFrames, n); };
['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'click', 'touchmove'].forEach((ev) => addEventListener(ev, () => invalidate(ev === 'click' || ev === 'pointerup' ? 40 : 20), { capture: true, passive: true }));
addEventListener('resize', () => invalidate(10));

function mirrorRefresh(id, force) {
  if (roomSuite?.mirrorRooms.includes(id)) roomSuite.refresh(id, renderer, scene, force);
  else roomRest?.refresh(id, renderer, scene, force);
}
function focusRoom(id) {
  interior.focus(id, (walk?.debug?.adj?.[id] || []).map((e) => e.to));
}
/** Everything the walk-through could need is done here, behind the loading screen, so nothing hitches later:
 *  static meshes merged, mirror reflections taken, every shader compiled and every texture on the GPU. */
async function prepare() {
  const t0 = performance.now();
  // 1. merge static meshes (anything that changes at runtime stays separate)
  const exclude = new Set([...fixtureMeshes, ...roleSlots.map((r) => r.mesh), ...assetSlots.map((a) => a.mesh),
    ...(decor?.dynamic() || []), ...floorMeshes, ...(roomLiving?.kit?.candleFlames || [])]);
  const merged = mergeStatic(THREE, mergeGeometries, [groups.shell, groups.wallsFull, groups.wallsCut, groups.openingsFull, groups.openingsCut,
    groups.fitted, groups.furniture, groups.fixtures, interior.group], { exclude });
  registerClipping();
  performance.mark('p:merge');

  const keep = { env: scene.environmentIntensity, hc: hemi.color.clone(), hg: hemi.groundColor.clone(), hi: hemi.intensity, sc: sun.color.clone(), si: sun.intensity,
    ex: renderer.toneMappingExposure, bs: bloom.strength, cut: state.cut, iv: interior.group.visible };
  // 2. compile every shader variant (walls whole and cut, walk lighting on) and upload every texture
  const vis = [groups.wallsFull, groups.wallsCut, groups.openingsFull, groups.openingsCut, groups.furniture, interior.group];
  const was = vis.map((g) => g.visible);
  vis.forEach((g) => { g.visible = true; });
  renderer.shadowMap.autoUpdate = false;                 // shadow maps are redrawn only when asked (see shadowKey)
  for (const cut of [false, true]) { setSection(cut); await renderer.compileAsync(scene, camera); }
  // the mirror captures render off-screen, which needs its own (untone-mapped) shader variants: compile those in parallel too
  const offRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  renderer.setRenderTarget(offRT); setSection(false); await renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); offRT.dispose();
  performance.mark('p:compile');
  for (const t of collectTextures(scene)) renderer.initTexture(t);
  performance.mark('p:textures');
  // 3. mirror reflections for every room that has one, lit the way a visitor first sees it
  mirrorRooms = [...new Set([...(roomSuite?.mirrorRooms || []), ...(roomRest?.mirrorRooms() || [])])];
  setSection(false); interior.group.visible = true; groups.wallsCut.visible = groups.openingsCut.visible = false; setLight(lightMode);
  for (const id of mirrorRooms) { focusRoom(id); interior.snap(); renderer.shadowMap.needsUpdate = true; mirrorRefresh(id, true); }
  mirrorQueue = [];
  performance.mark('p:mirrors');

  // one full frame through every post pass (bloom included) so their shaders exist too
  const bl = bloom.enabled; bloom.enabled = true; renderer.shadowMap.needsUpdate = true; composer.render(); bloom.enabled = bl;
  vis.forEach((g, i) => { g.visible = was[i]; });
  performance.mark('p:frame');

  // back to the orbit view's lighting
  interior.group.visible = keep.iv; scene.environmentIntensity = keep.env; hemi.color.copy(keep.hc); hemi.groundColor.copy(keep.hg); hemi.intensity = keep.hi;
  sun.color.copy(keep.sc); sun.intensity = keep.si; renderer.toneMappingExposure = keep.ex; bloom.strength = keep.bs;
  state.cut = keep.cut; applyState();
  renderer.shadowMap.needsUpdate = true; composer.render();
  renderer.shadowMap.needsUpdate = true;
  prepStats = { merged, ms: Math.round(performance.now() - t0), mirrors: mirrorRooms };
  invalidate(60);
}

// shadows: redraw the shadow maps only when a shadow-casting light moves or what is visible changes
let shadowLights = null, lastShadowKey = '';
function shadowKey() {
  shadowLights ||= (() => { const a = []; scene.traverse((o) => { if (o.isLight && o.castShadow) a.push(o); }); return a; })();
  const k = [];
  for (const l of shadowLights) {
    const p = l.position, t = l.target?.position, c = l.shadow.camera;
    k.push(p.x, p.y, p.z, t?.x, t?.y, t?.z, c.left, c.top, c.far, l.shadow.radius, l.intensity > 0, l.visible);
  }
  k.push(cutPlanes.length, groups.furniture.visible, interior.group.visible, groups.wallsFull.visible, groups.openingsFull.visible, lightMode, state.variant, state.style);
  return k.join(',');
}
// ceiling fans are the only moving things: keep drawing while one can be seen (or, in its room, its shadow)
const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), fanSphere = new THREE.Sphere(), fanBox = new THREE.Box3();
function fansMoving() {
  const fans = decor?.fans; if (!fans?.length || !groups.furniture.visible) return false;
  if (walk?.active && decor.fanRooms.includes(walk.room?.id)) return true;
  if (state.cut && !walk?.active) return false;            // cut away with the walls
  pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
  return fans.some((f) => { fanBox.setFromObject(f).getBoundingSphere(fanSphere); return frustum.intersectsSphere(fanSphere); });
}

const clock = new THREE.Clock();
const lastCam = new THREE.Matrix4(), lastProj = new THREE.Matrix4();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (paused) return;
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 0.9);
    const k = 1 - Math.pow(1 - fly.t, 3);
    camera.position.lerpVectors(fly.p0, fly.p1, k);
    controls.target.lerpVectors(fly.t0, fly.t1, k);
    if (fly.t >= 1) fly = null;
  }
  if (walk?.active) walk.step(dt); else controls.update();
  decor?.tick(dt);
  const fading = interior?.tick(dt);
  if (mirrorQueue.length && walk) {                      // after Day / Evening: one reflection per frame
    const id = mirrorQueue.shift(), here = walk.room?.id;
    focusRoom(id); interior.snap(); renderer.shadowMap.needsUpdate = true; mirrorRefresh(id, true);
    if (here) { focusRoom(here); interior.snap(); }
    lastShadowKey = ''; invalidate(2);
  }
  camera.updateMatrixWorld();
  const moved = !camera.matrixWorld.equals(lastCam) || !camera.projectionMatrix.equals(lastProj);
  const fans = fansMoving();
  frameWhy = [moved && 'camera', fly && 'fly', fading && 'lights', fans && 'fans', needFrames > 0 && 'ui'].filter(Boolean).join(' ');
  if (!composer || !(moved || fly || fading || fans || needFrames > 0)) return;   // nothing changed: no GPU work at all
  lastCam.copy(camera.matrixWorld); lastProj.copy(camera.projectionMatrix);
  if (needFrames > 0) needFrames--;
  renderFrame(fans);
});
function renderFrame(force) {
  if (renderer.shadowMap.autoUpdate === false) {
    const k = shadowKey();
    if (k !== lastShadowKey || force) { renderer.shadowMap.needsUpdate = true; lastShadowKey = k; }
  }
  composer.render();
  labelRenderer.render(scene, camera);
}

boot().catch((e) => { loadingText.textContent = 'Could not load: ' + e.message; console.error(e); });
