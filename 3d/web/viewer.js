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
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWalk } from './walk.js';
import { createTour } from './tour.js';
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
scene.background = new THREE.Color('#151D16');            // forest-night backdrop (matches the MAV app theme)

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

// ------------------------------------------------------------------ specs
const FINISH = { floor_marble_ivory: 'Ivory marble floor', floor_marble_bath: 'Marble floor', floor_marble: 'Marble floor', floor_marble_crema: 'Crema marble floor',
  floor_marble_pooja: 'Marble floor', floor_wood: 'Engineered oak floor', floor_deck: 'Timber deck', floor_wetk: 'Anti-skid tile floor', floor_utility: 'Anti-skid tile floor',
  floor_tile: 'Vitrified tile floor', floor_tile_matte: 'Vitrified tile floor' };
const ft = (m) => { const inch = Math.round(m / 0.0254); return `${Math.floor(inch / 12)}′${inch % 12}″`; };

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
let walk, tour, interior, decor, decor2, roomMbed, roomSuite, roomKitchen, roomLiving, sun, hemi, bloom, roomRest;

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
    // specs label: name, size in feet and metres, area and floor finish
    const el = document.createElement('div');
    const w = x1 - x0, d = y1 - y0, small = w * d < 9;
    el.className = 'room-label' + (small ? ' sm' : '');
    const name = r.id === 'sitout_s' ? 'Dining sitout' : r.id === 'sitout_w' ? 'Living sitout' : r.name;
    const finish = FINISH[r.floor];
    // the name and two short lines: size + area, and the floor finish (small rooms: just the size)
    el.innerHTML = `<b>${name}</b><span>${ft(w)} × ${ft(d)}${small ? '' : ` · ${Math.round(w * d * 10.764)} sq ft`}</span>` +
      (!small && finish ? `<small>${finish}</small>` : '');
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
  for (const g of [groups.furniture, groups.fitted, groups.fixtures, interior?.group].filter(Boolean)) {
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
  // Evening only: reflections and fill come from a warm, lamp-lit room, never the daytime sky
  // (the sky map put blue clouds in every glossy tile, mirror edge and glass pane).
  const room = new RoomEnvironment();
  room.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.emissive && m.emissiveIntensity > 0) { m.emissive.set('#ffd2a1'); }            // its softboxes become ~2900 K lamps
    else if (m.color) m.color.set(o.geometry.type === 'BoxGeometry' && m.side === THREE.BackSide ? '#8a7a66' : '#6e604f');   // warm walls
  });
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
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
const state = { variant: Q.get('variant') || 'furnished', style: 'raghava',      // the show-flat furnishing is the one built from the brochure
  cut: Q.get('walls') === 'cut', labels: Q.has('specs'), top: Q.has('specs') };          // walls on by default
if (Q.has('clean')) document.body.classList.add('clean');
if (Q.has('app')) document.body.classList.add('in-app');      // inside the MAV iPhone app: room for its close button
function applyState() {
  groups.wallsFull.visible = !state.cut; groups.wallsCut.visible = state.cut;
  groups.openingsFull.visible = !state.cut; groups.openingsCut.visible = state.cut;
  groups.furniture.visible = state.variant === 'furnished';
  groups.labels.visible = state.labels;
  document.querySelectorAll('[data-variant]').forEach((b) => b.setAttribute('aria-checked', b.dataset.variant === state.variant));
  $('#walls').setAttribute('aria-pressed', !state.cut);
  $('#top').setAttribute('aria-pressed', state.top);
  if (interior) interior.ceil.visible = !!tour?.active;
  if (sectionNow !== state.cut) { sectionNow = state.cut; registerClipping(); setSection(state.cut); }
  invalidate(4);
}
let sectionNow = null;
document.querySelectorAll('[data-variant]').forEach((b) => b.onclick = () => { state.variant = b.dataset.variant; applyState(); });
$('#walls').onclick = () => { state.cut = !state.cut; applyState(); };
// Specs: fly to the top view first, then show the labels once the camera has arrived
$('#top').onclick = () => {
  state.top = !state.top;
  state.labels = false;
  applyState();
  flyTo(state.top ? 'top' : 'home', () => { if (state.top) { state.labels = true; applyState(); } });
};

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
function flyTo(name, done) {
  const v = views()[name];
  fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: v.pos, t1: v.target, done };
}

// fixture picking
const ray = new THREE.Raycaster();
let selected = null, downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  const nd = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(nd, camera);
  // with the walls off, fittings above the cut are not drawn, so they can't be tapped either
  const hit = ray.intersectObjects(fixtureMeshes, false).find((h) => !(state.cut && !tour?.active && h.point.y > CUT_H + 0.02));
  if (tour?.active) { if (hit) select(hit.object); return; }
  if (!hit && state.top && tour) {        // plan view: tap a room to start the tour there
    const f = ray.intersectObjects(floorMeshes, false)[0];
    const r = f && walk.rooms.find((q) => { const x = f.point.x, y = -f.point.z; return x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1; });
    if (r && TOUR_ROOMS.includes(r.id)) { startTour(r.id); return; }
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

// ------------------------------------------------------------------ evening lighting + tour
// Every view is the evening scene with the lamps on. The set of lights never changes between views
// (only where the downlight pool points), so no shader ever recompiles when you switch.
const TOUR_ROOMS = ['drawing', 'tv', 'living', 'sitout_w', 'bed3', 'dining', 'kitchen', 'bed4', 'bed2', 'mbed'];   // entry is the drawing room; ordered for the shortest glide
const TOUR_NAME = { sitout_s: 'Dining sitout', sitout_w: 'Living sitout' };
let saved = null;
const lightMode = 'evening';
function setEvening(inside) {
  // inside (tour): exactly the lamps-on evening look; dollhouse / plan: the same lamps, a little more sky fill so every room reads from above
  // (from above the blue sky map would outweigh the lamps, so the dollhouse gets less sky and a warmer fill)
  scene.environmentIntensity = inside ? 0.18 : 0.12;
  if (inside) { hemi.color.set('#ffe9cf'); hemi.groundColor.set('#d9c4a6'); hemi.intensity = 0.4; }
  else { hemi.color.set('#ffdcb4'); hemi.groundColor.set('#b8946c'); hemi.intensity = 0.85; }
  sun.color.set('#ffcf9a'); sun.intensity = 1.2;
  renderer.toneMappingExposure = inside ? 1.05 : 1.12;
  bloom.enabled = true; bloom.strength = 0.25;
  gtao.blendIntensity = inside ? 1.0 : 0.85;
  interior.setLevel(1);
  roomMbed?.setLevel(1); roomSuite?.setLevel(1); roomKitchen?.setLevel(1); roomLiving?.setLevel(1);
  if (!inside) interior.overview();
  invalidate(30);
}
// On the tour the sun's shadow map is fitted to the room you are in, so its shadows are crisp.
const SUN_EVE = new THREE.Vector3(-0.55, 1.0, 0.65).normalize();
let sunRoom = null;
function aimSun(r) {
  if (r) sunRoom = r;
  if (!sunRoom || !tour?.active) return;
  const c = P((sunRoom.x0 + sunRoom.x1) / 2, (sunRoom.y0 + sunRoom.y1) / 2, 1.2);
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(SUN_EVE, 30);
  const s = Math.max(sunRoom.x1 - sunRoom.x0, sunRoom.y1 - sunRoom.y0) / 2 + 3.5;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 70 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.radius = 1.5;
}
function resetSun() {
  const s = span * 0.62;
  sun.target.position.copy(center); sun.position.copy(center).addScaledVector(SUN_EVE, 40);
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix(); sun.shadow.radius = 3;
}
function startTour(roomId) {
  select(null);
  $('#rooms-sheet').hidden = true;
  tour.start(TOUR_ROOMS, roomId);
}
function enterTour() {
  saved = { cut: state.cut, labels: state.labels, top: state.top };
  state.cut = false; state.labels = false; state.top = false;
  document.body.classList.add('walking');
  applyState();                      // ceilings on (tour.active is already true)
  setEvening(true);
}
function leaveTour() {
  sunRoom = null; resetSun();
  camera.fov = 32; camera.updateProjectionMatrix();
  Object.assign(state, saved || {});
  document.body.classList.remove('walking');
  applyState();
  setEvening(false);
  const v = views()[state.top ? 'top' : 'home'];
  camera.position.copy(v.pos); controls.target.copy(v.target); controls.update();
}
function tourUI() {
  $('#tour-play').textContent = !tour.playing ? (tour.t >= tour.total ? 'Replay' : 'Play') : 'Pause';
}
function buildRoomSheet() {
  const list = $('#rooms-list');
  list.innerHTML = '';
  for (const id of TOUR_ROOMS) {
    const r = walk.rooms.find((q) => q.id === id);
    if (!r) continue;
    const b = document.createElement('button');
    const w = r.x1 - r.x0, d = r.y1 - r.y0;
    b.innerHTML = `<span>${TOUR_NAME[id] || r.name}</span><small>${ft(w)} × ${ft(d)} · ${Math.round(w * d * 10.764)} sq ft</small>`;
    b.onclick = () => startTour(id);
    list.appendChild(b);
  }
}
$('#walk').onclick = () => startTour();
$('#walk-rooms').onclick = () => { $('#rooms-sheet').hidden = !$('#rooms-sheet').hidden; };
$('#rooms-close').onclick = () => { $('#rooms-sheet').hidden = true; };
$('#tour-play').onclick = () => tour.toggle();
$('#walk-exit').onclick = () => { $('#rooms-sheet').hidden = true; tour.exit(); };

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
  applyStyle(state.style); decor?.applyStyle(state.style); decor2?.applyStyle(state.style);   // once: the show-flat finishes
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
  walk = createWalk({ THREE, camera, controls, renderer, plan, P, floorMeshes, focal, blocked, focalHeight: 0.9 });   // room graph + viewpoints
  tour = createTour({ THREE, camera, controls, walk, P, focal, blocked, focalHeight: 0.9,
    onEnter: enterTour, onExit: leaveTour, onState: tourUI,
    onRoom: (r) => {
      $('#walk-room').textContent = TOUR_NAME[r.id] || r.name;
      interior.focus(r.id, walk.debug.adj[r.id].map((e) => e.to));
      aimSun(r);
      roomSuite?.refresh(r.id, renderer, scene);
      roomRest?.refresh(r.id, renderer, scene);
    } });
  performance.mark('rest+walk');
  buildRoomSheet();
  applyState();
  if (Q.get('view') === 'top' || Q.has('specs')) {
    state.top = true; state.labels = true; applyState();
    const t = views().top; camera.position.copy(t.pos); controls.target.copy(t.target); controls.update();
  }
  loadingText.textContent = 'Preparing the tour';
  await prepare();
  if (Q.has('tour')) startTour(Q.get('tour') || undefined);
  $('#loading').classList.add('done');
  setTimeout(() => { $('#loading').hidden = true; }, 700);
  window.__mavReady = true;
  window.webkit?.messageHandlers?.mav?.postMessage({ type: 'ready', ms: Math.round(performance.now()) });   // the MAV app fades the viewer in
  document.title = 'READY';
  window.__mav = { THREE, camera, controls, scene, groups, state, applyState, P, pxToPlan, get walk() { return walk; }, get tour() { return tour; }, startTour, renderer, interior, get stats() { return prepStats; }, get why() { return frameWhy; },
    compileSoon: LEAN ? (list) => { warmQueue.push({ meshes: list }); if (booted) warmUp(); return true; } : null,
    pause: (on, frames = 30) => { paused = !!on; if (!paused) { clock.getDelta(); invalidate(frames); } },   // frames: fresh frames to draw on resume
    // QA: render one frame and return it as a PNG blob (canvas only, no UI)
    capture: () => new Promise((res) => { renderFrame(); renderer.domElement.toBlob(res, 'image/png'); }) };
  // Baked evening lighting (all logic in baked.js): on by default inside the tour; ?baked=0 turns it off entirely.
  if (Q.get('baked') !== '0') (await import('./baked.js')).applyBaked(window.__mav).catch((e) => console.warn('baked lighting failed', e));
}

// ------------------------------------------------------------------ phone performance (same picture, less work)
let frameWhy = '', mirrorRooms = [], mirrorQueue = [], prepStats = null, paused = false, needFrames = 2;
const invalidate = (n = 2) => { needFrames = Math.max(needFrames, n); };
['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'click', 'touchmove'].forEach((ev) => addEventListener(ev, () => { lastInput = performance.now(); invalidate(ev === 'click' || ev === 'pointerup' ? 40 : 20); }, { capture: true, passive: true }));
addEventListener('resize', () => invalidate(10));

function mirrorRefresh(id, force) {
  if (roomSuite?.mirrorRooms.includes(id)) roomSuite.refresh(id, renderer, scene, force);
  else roomRest?.refresh(id, renderer, scene, force);
}
function focusRoom(id) {
  interior.focus(id, (walk?.debug?.adj?.[id] || []).map((e) => e.to));
}
// ?lean (the Android app on phones): the viewer runs in an iframe on the app's own main thread and GPU thread, and this phone has
// no parallel shader compile, so every program compiled before the flat appeared froze the whole app (about 190 programs: up to
// 100 s and ~860 MB with a cold shader cache, and the system killed the app). Lean mode compiles only what the dollhouse needs
// before it appears (~60 programs); the walls-off, off-screen (mirror) and walk-through variants follow in small batches while
// nobody is touching the 3D, with the app drawing frames in between. Same scene, same shaders, same picture.
const LEAN = new URLSearchParams(location.search).has('lean');
let released = false, booted = false, lastInput = 0;
const warmQueue = [];                                     // [{ meshes: [[geometry, material, source mesh]], cut, offscreen }]
const glOf = () => renderer.getContext();
function standIn(list) {
  const stand = new THREE.Scene();
  for (const [g, m, src] of list) {
    const p = src?.isInstancedMesh ? new THREE.InstancedMesh(g, m, src.count) : new THREE.Mesh(g, m);
    if (src?.isInstancedMesh) p.instanceColor = src.instanceColor;
    stand.add(p);
  }
  return stand;
}
function uniqueMeshes() {
  const seen = new Set(), out = [];
  scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.material) return;
    const k = [].concat(o.material).map((m) => m.uuid).join() + '|' + Object.keys(o.geometry.attributes).join() + '|' + !!o.isInstancedMesh + !!o.instanceColor;
    if (!seen.has(k)) { seen.add(k); out.push([o.geometry, o.material, o]); }
  });
  return out;
}
// one small batch, start to finish inside one task: switch to the variant, compile, wait for the driver, switch back,
// so no frame is ever drawn in the switched state
function compileBatch(job, offRT) {
  const before = new Set(renderer.info.programs);
  if (job.cut) setSection(true);
  renderer.setRenderTarget(job.offscreen ? offRT : null);
  renderer.compile(standIn(job.meshes), camera, scene);
  renderer.setRenderTarget(null);
  if (job.cut) setSection(sectionNow);
  const gl = glOf();
  for (const p of renderer.info.programs) if (!before.has(p)) gl.getProgramParameter(p.program, gl.LINK_STATUS);
}
let warming = false;
async function warmUp() {
  if (warming) return; warming = true;
  const offRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  while (warmQueue.length) {
    // never while the 3D is hidden, being turned, flying or touring: those frames come first
    if (paused || fly || tour?.active || performance.now() - lastInput < 1500) { await new Promise((r) => setTimeout(r, 400)); continue; }
    const job = warmQueue[0], take = job.meshes.splice(0, 2);
    if (!job.meshes.length) warmQueue.shift();
    if (take.length) compileBatch({ ...job, meshes: take }, offRT);
    await new Promise((r) => setTimeout(r, 120));
  }
  offRT.dispose(); warming = false;
}
async function compileScene() { await renderer.compileAsync(scene, camera); }
renderer.domElement.addEventListener('webglcontextlost', () => { if (released) location.reload(); });

/** Everything the walk-through could need is done here, behind the loading screen, so nothing hitches later:
 *  static meshes merged, mirror reflections taken, every shader compiled and every texture on the GPU. */
async function prepare() {
  const t0 = performance.now();
  // Lamps to their (only) evening level before merging: merged pieces keep the material state they had here.
  setEvening(false);
  // 1. merge static meshes (anything that changes at runtime stays separate)
  // The finish style is fixed now, so style-switched pieces are static too: give identical per-instance material
  // clones one shared material, so they merge like everything else (same pixels, far fewer draw calls).
  const shared = new Map();
  for (const { mesh } of assetSlots) {
    const m = mesh.material, k = [m.name, m.type, m.color?.getHexString(), m.map?.uuid, m.normalMap?.uuid, m.roughness, m.metalness, m.transparent, m.opacity].join('|');
    if (!shared.has(k)) shared.set(k, m); else mesh.material = shared.get(k);
  }
  const exclude = new Set([...fixtureMeshes, ...(decor?.dynamic() || []), ...floorMeshes, ...(roomLiving?.kit?.candleFlames || [])]);
  const merged = mergeStatic(THREE, mergeGeometries, [groups.shell, groups.wallsFull, groups.wallsCut, groups.openingsFull, groups.openingsCut,
    groups.fitted, groups.furniture, groups.fixtures, interior.group, interior.ceil], { exclude });
  registerClipping();
  performance.mark('p:merge');

  const keep = { cut: state.cut };
  // 2. compile every shader variant (walls whole and cut, walk lighting on) and upload every texture
  const vis = [groups.wallsFull, groups.wallsCut, groups.openingsFull, groups.openingsCut, groups.furniture, interior.ceil];
  const was = vis.map((g) => g.visible);
  vis.forEach((g) => { g.visible = true; });
  renderer.shadowMap.autoUpdate = false;                 // shadow maps are redrawn only when asked (see shadowKey)
  if (LEAN) {
    setSection(false); await compileScene();
    const all = uniqueMeshes();
    warmQueue.push({ meshes: all.slice(), cut: true }, { meshes: all.slice(), offscreen: true });
  } else {
    for (const cut of [false, true]) { setSection(cut); await compileScene(); }
    // the mirror captures render off-screen, which needs its own (untone-mapped) shader variants: compile those in parallel too
    const offRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    renderer.setRenderTarget(offRT); setSection(false); await compileScene(); renderer.setRenderTarget(null); offRT.dispose();
  }
  performance.mark(`p:compile:${renderer.info.programs.length}`);
  for (const t of collectTextures(scene)) renderer.initTexture(t);
  // ?lean (phones): every texture is on the GPU now, so let go of the decoded copies the model loader handed over (ImageBitmaps,
  // ~4 MB each): the page no longer holds each texture twice. Nothing uploads them again; a lost GL context reloads the viewer.
  if (LEAN) for (const t of collectTextures(scene)) { const im = t.image; if (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) { im.close(); released = true; } }
  performance.mark('p:textures');
  // 3. mirror reflections for every room that has one, lit the way a visitor first sees it
  mirrorRooms = [...new Set([...(roomSuite?.mirrorRooms || []), ...(roomRest?.mirrorRooms() || [])])];
  setSection(false); interior.ceil.visible = true; groups.wallsCut.visible = groups.openingsCut.visible = false; setEvening(true);
  // (lean: each mirror is captured on the first visit instead, which the tour does anyway, see onRoom)
  if (!LEAN) for (const id of mirrorRooms) { focusRoom(id); interior.snap(); renderer.shadowMap.needsUpdate = true; mirrorRefresh(id, true); }
  mirrorQueue = [];
  performance.mark(`p:mirrors:${renderer.info.programs.length}`);

  // one full frame through every post pass (bloom included) so their shaders exist too
  renderer.shadowMap.needsUpdate = true; composer.render();
  vis.forEach((g, i) => { g.visible = was[i]; });
  performance.mark(`p:frame:${renderer.info.programs.length}`);

  // back to the dollhouse view: same lights, pool spread over the flat
  setEvening(false); interior.snap();
  state.cut = keep.cut; sectionNow = null; applyState();
  renderer.shadowMap.needsUpdate = true; composer.render();
  renderer.shadowMap.needsUpdate = true;
  prepStats = { merged, ms: Math.round(performance.now() - t0), mirrors: mirrorRooms };
  booted = true;
  invalidate(60);
  if (LEAN) setTimeout(warmUp, 1500);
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
  k.push(cutPlanes.length, groups.furniture.visible, interior.ceil.visible, groups.wallsFull.visible, groups.openingsFull.visible, lightMode, state.variant, state.style);
  return k.join(',');
}
// ceiling fans are the only moving things: keep drawing while one can be seen (or, in its room, its shadow)
const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), fanSphere = new THREE.Sphere(), fanBox = new THREE.Box3();
function fansMoving() {
  const fans = decor?.fans; if (!fans?.length || !groups.furniture.visible) return false;
  fanPx = 1e9;                                            // unknown size: treat as large (full frame rate)
  if (tour?.active && decor.fanRooms.includes(tour.room?.id)) return true;
  if (state.cut && !tour?.active) return false;            // cut away with the walls
  pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
  let seen = false; fanPx = 0;
  for (const f of fans) {
    fanBox.setFromObject(f).getBoundingSphere(fanSphere);
    if (!frustum.intersectsSphere(fanSphere)) continue;
    seen = true;
    // radius on screen, in drawing-buffer pixels
    const d = Math.max(0.01, fanSphere.center.distanceTo(camera.position) - fanSphere.radius);
    fanPx = Math.max(fanPx, fanSphere.radius / (d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * renderer.domElement.height / 2);
  }
  return seen;
}
// ?fanstep=N (the Android app on phones): when the slowly turning fans are the only thing that changed, draw a new frame once the
// blade tips have moved N drawing-buffer pixels instead of on every display refresh (at least 10 fps, at most every refresh).
// Small, far fans (the dollhouse) move well under a pixel per refresh, so this skips frames nobody could see; close-up fans run at full rate.
// On a GPU that cannot keep up (a frame takes longer than ~30 ms), fan-only frames also leave it two thirds of its time, so the
// app's own UI, which shares that GPU, keeps drawing. Camera moves, flights and the tour are never held back.
const FAN_STEP = Math.max(0, +new URLSearchParams(location.search).get('fanstep') || 0);
let fanPx = 0, fanWait = 0, gpuCost = 0, renderedLast = false;
function fanFrameDue(dt) {
  if (!FAN_STEP) return true;
  const spin = decor?.fans?.[0]?.userData.spin || 1;
  let every = Math.min(0.1, FAN_STEP / Math.max(1e-6, spin * fanPx));     // seconds per frame for an N-pixel step at the tips
  if (gpuCost > 0.03) every = Math.max(every, 3 * gpuCost);
  fanWait += dt;
  if (fanWait + 0.004 < every) return false;
  fanWait = 0; return true;
}

const clock = new THREE.Clock();
const lastCam = new THREE.Matrix4(), lastProj = new THREE.Matrix4();
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.1);
  if (paused) { renderedLast = false; return; }
  // the wait for this display frame after drawing one is about what that frame cost the GPU (Chrome holds rAF back while it is busy)
  if (renderedLast) { const c = Math.min(raw, 1); gpuCost = gpuCost ? gpuCost * 0.7 + c * 0.3 : c; renderedLast = false; }
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 0.9);
    const k = 1 - Math.pow(1 - fly.t, 3);
    camera.position.lerpVectors(fly.p0, fly.p1, k);
    controls.target.lerpVectors(fly.t0, fly.t1, k);
    if (fly.t >= 1) { const d = fly.done; fly = null; d?.(); }
  }
  if (tour?.active) tour.step(dt); else controls.update();
  decor?.tick(dt);
  const fading = interior?.tick(dt);
  camera.updateMatrixWorld();
  const moved = !camera.matrixWorld.equals(lastCam) || !camera.projectionMatrix.equals(lastProj);
  const fans = fansMoving();
  frameWhy = [moved && 'camera', fly && 'fly', fading && 'lights', fans && 'fans', needFrames > 0 && 'ui'].filter(Boolean).join(' ');
  if (!composer || !(moved || fly || fading || fans || needFrames > 0)) return;   // nothing changed: no GPU work at all
  if (LEAN && !booted) return;                                                     // still building: nothing on screen yet
  // a new fan pose is due once the blade tips have moved a visible step (always, without ?fanstep); only then do the fans alone
  // ask for a frame, or force the shadow maps to be redrawn (a camera move by itself never needs new shadow maps)
  const fanDue = fans && fanFrameDue(dt);
  if (!(moved || fly || fading || needFrames > 0) && !fanDue) return;
  lastCam.copy(camera.matrixWorld); lastProj.copy(camera.projectionMatrix);
  if (needFrames > 0) needFrames--;
  renderFrame(fanDue);
  renderedLast = true;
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
