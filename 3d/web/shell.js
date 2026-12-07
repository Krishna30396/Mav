// IRIS Tower 1 · Flat D — the shell only: walls, floors, skirting, doors, windows, balcony glass.
// A light, separate entry (shell.html) for the MAV apps: no furniture, decor, lamps, ceilings, tour or buttons,
// just the architectural model and touch controls. The full viewer (index.html / viewer.js) is untouched.
// Geometry and materials are built exactly as viewer.js builds them (same plan, same materials.json, same
// textures), so what remains looks the same; only the furnishing modules are never loaded.
// Plan axes: x east, y north, z up (metres)  →  three: X = x, Y = z, Z = -y.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const ROOT = '..';
const Q = new URLSearchParams(location.search);
const MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 820;
const TEX_RES = MOBILE ? '1k' : '2k';
const TEX_DIR = MOBILE ? 'textures_1k' : 'textures';
// Walls stand at full height (3.0 m) by default; ?cut=1.25 (metres) gives the cut-away section look instead.
const CUT = Q.has('cut') ? Math.max(0.6, +Q.get('cut') || 1.25) : null;
if (Q.has('app')) document.body.classList.add('in-app');

// ------------------------------------------------------------------ renderer / scene
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;                // (r187 folds PCFSoft into PCF; same soft result with shadow.radius)
renderer.shadowMap.autoUpdate = false;               // nothing in the shell moves: draw the shadow map once
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#151D16');       // forest night, same as the app

const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.5, 400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.rotateSpeed = 0.8;
controls.zoomSpeed = 0.9;
controls.panSpeed = 0.9;
controls.screenSpacePanning = true;
controls.minPolarAngle = THREE.MathUtils.degToRad(6);
controls.maxPolarAngle = THREE.MathUtils.degToRad(76);   // never level with or under the floor
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

// ------------------------------------------------------------------ helpers (as in viewer.js)
const P = (x, y, z = 0) => new THREE.Vector3(x, z, -y);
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
function planBox(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0);
  g.translate((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
  return g;
}

// ------------------------------------------------------------------ materials (as in viewer.js)
const manager = new THREE.LoadingManager();
const texLoader = new THREE.TextureLoader(manager);
const texCache = new Map();
function tex(id, kind, srgb) {
  const key = `${id}/${kind}`;
  if (texCache.has(key)) return texCache.get(key);
  const t = texLoader.load(`${ROOT}/assets/${TEX_DIR}/${id}/${id}_${kind}_${TEX_RES}.jpg`, () => invalidate(3));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
let MATDEFS = {};
const matCache = new Map();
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
    m = new THREE.MeshStandardMaterial({ roughness: d.roughness ?? 0.6, metalness: d.metallic ?? 0, envMapIntensity: 0.9 });
    if (d.texture) {
      m.map = tex(d.texture, 'diff', true);
      m.normalMap = tex(d.texture, 'nor_gl', false);
      m.normalScale.set(0.8, 0.8);
      m.roughnessMap = tex(d.texture, 'rough', false);
      m.roughness = 1.0 * (d.roughness != null ? Math.min(1, d.roughness * 1.6 + 0.2) : 1);
      m.color = d.tint ? new THREE.Color(...d.tint) : new THREE.Color(1, 1, 1);
    } else {
      m.color = new THREE.Color().setRGB(...(d.color || [0.8, 0.8, 0.8]), THREE.SRGBColorSpace);
      if (d.normal_texture) {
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

// ------------------------------------------------------------------ the shell
let plan;
const shell = new THREE.Group(); shell.name = 'shell';
scene.add(shell);
const center = new THREE.Vector3(), bounds = new THREE.Box3();
const pickable = [];                                  // every shell mesh; userData.surface says what it is

function add(geoms, key, { cast = true, recv = true, surface, order } = {}) {
  if (!geoms.length) return null;
  const m = material(key);
  const mesh = new THREE.Mesh(worldUV(mergeGeometries(geoms), m.userData.scale), m);
  mesh.castShadow = cast; mesh.receiveShadow = recv;
  if (order) mesh.renderOrder = order;
  mesh.name = surface; mesh.userData.surface = surface;
  shell.add(mesh); pickable.push(mesh);
  return mesh;
}

function buildShell() {
  const H = plan.wall_height, top = CUT ?? H;
  // walls: one merged draw
  const walls = [];
  for (const [x0, y0, z0, x1, y1, z1] of plan.wall_boxes) {
    if (z0 >= top) continue;
    walls.push(planBox(x0, y0, z0, x1, y1, Math.min(z1, top)).toNonIndexed());
  }
  add(walls, 'wall_paint', { surface: 'wall' });
  if (CUT) {    // section band on the cut wall tops, as in the full viewer's cut-away
    const caps = [];
    for (const [x0, y0, z0, x1, y1, z1] of plan.wall_boxes) if (z0 < top && z1 >= top - 0.001) caps.push(planBox(x0, y0, top - 0.002, x1, y1, top + 0.004).toNonIndexed());
    const cm = new THREE.Mesh(mergeGeometries(caps), new THREE.MeshStandardMaterial({ color: '#4a433b', roughness: 0.85 }));
    cm.name = 'wall'; cm.userData.surface = 'wall'; shell.add(cm); pickable.push(cm);
  }

  // floors (one draw per finish) and skirting
  const byMat = {};
  for (const r of plan.rooms) {
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    (byMat[r.floor] ||= []).push(planBox(x0, y0, -0.02, x1, y1, r.kind === 'out' ? -0.005 : 0.0).toNonIndexed());
    if (r.kind === 'out') continue;
    let t = 0.012, h = 0.08;
    const touching = (ax, v, lo, hi) => plan.rooms.some((o) => o !== r && o.poly.some((p, i) => {
      const q = o.poly[(i + 1) % o.poly.length];
      return Math.abs(p[ax] - v) < 0.01 && Math.abs(q[ax] - v) < 0.01 &&
        Math.min(Math.max(p[1 - ax], q[1 - ax]), hi) - Math.max(Math.min(p[1 - ax], q[1 - ax]), lo) > 0.3;
    }));
    const mk = r.floor === 'floor_marble_ivory';
    if (mk) { t = 0.016; h = 0.1; }
    const S = byMat[mk ? 'skirting_marble' : 'skirting'] ||= [];
    if (!touching(1, y0, x0, x1)) S.push(planBox(x0, y0, 0, x1, y0 + t, h).toNonIndexed());
    if (!touching(1, y1, x0, x1)) S.push(planBox(x0, y1 - t, 0, x1, y1, h).toNonIndexed());
    if (!touching(0, x0, y0, y1)) S.push(planBox(x0, y0, 0, x0 + t, y1, h).toNonIndexed());
    if (!touching(0, x1, y0, y1)) S.push(planBox(x1 - t, y0, 0, x1, y1, h).toNonIndexed());
  }
  for (const [k, gs] of Object.entries(byMat)) add(gs, k, { cast: false, surface: k.startsWith('skirting') ? 'skirting' : 'floor' });

  // openings: aluminium frames, glass, door leaves (open ~82°), frames and architraves
  const frames = [], glass = [], doors = [], dframes = [];
  for (const o of plan.openings) {
    const [x0, y0, x1, y1] = o.rect;
    const along = o.axis === 'x' ? [x0, x1] : [y0, y1];
    const across = o.axis === 'x' ? [y0, y1] : [x0, x1];
    const mid = (across[0] + across[1]) / 2;
    const z0 = o.z0, z1 = Math.min(o.z1, top);
    if (z0 >= top) continue;
    const B = (a0, a1, c0, c1, zz0, zz1) => (o.axis === 'x' ? planBox(a0, c0, zz0, a1, c1, zz1) : planBox(c0, a0, zz0, c1, a1, zz1)).toNonIndexed();
    const L = along[1] - along[0];
    if (o.kind === 'window' || o.kind === 'vent' || o.kind === 'slider') {
      glass.push(B(along[0], along[1], mid - 0.006, mid + 0.006, z0 + 0.03, z1 - 0.01));
      const f = 0.05, t = 0.07, c = [mid - t / 2, mid + t / 2];
      frames.push(B(along[0], along[0] + f, ...c, z0, z1), B(along[1] - f, along[1], ...c, z0, z1), B(along[0], along[1], ...c, z0, z0 + f));
      if (o.z1 <= top) frames.push(B(along[0], along[1], ...c, z1 - f, z1));
      const panels = Math.max(1, Math.round(L / (o.kind === 'slider' ? 1.2 : 1.0)));
      for (let k = 1; k < panels; k++) { const s = along[0] + (L * k) / panels; frames.push(B(s - 0.025, s + 0.025, ...c, z0, z1)); }
    } else if (o.kind === 'door') {
      const leafH = Math.min(o.z1 - 0.01, top);
      const g = new THREE.BoxGeometry(L - 0.02, leafH, 0.042);
      g.translate((L - 0.02) / 2, leafH / 2, 0);
      const ang = THREE.MathUtils.degToRad(82);
      if (o.axis === 'x') { g.rotateY(-ang); g.translate(along[0] + 0.01, 0, -mid); }
      else { g.rotateY(Math.PI / 2 - ang); g.translate(mid, 0, -(along[0] + 0.01)); }
      doors.push(g.toNonIndexed());
      dframes.push(B(along[0], along[0] + 0.04, across[0], across[1], 0, z1), B(along[1] - 0.04, along[1], across[0], across[1], 0, z1));
      if (o.z1 <= top) dframes.push(B(along[0], along[1], across[0], across[1], o.z1, o.z1 + 0.04));
      const aw = 0.07, ap = 0.015, hd = o.z1 <= top ? o.z1 + aw : z1;
      for (const [c0, c1] of [[across[0] - ap, across[0]], [across[1], across[1] + ap]]) {
        dframes.push(B(along[0] - aw, along[0], c0, c1, 0, hd), B(along[1], along[1] + aw, c0, c1, 0, hd));
        if (o.z1 <= top) dframes.push(B(along[0], along[1], c0, c1, o.z1, o.z1 + aw));
      }
    }
  }
  add(frames, 'aluminium', { surface: 'window' });
  add(glass, 'glass', { cast: false, surface: 'glass', order: 2 });
  add(doors, 'door_wood', { surface: 'door' });
  add(dframes, 'door_frame', { surface: 'door' });

  // balcony glass balustrades + handrails (1.1 m)
  const rg = [], hr = [];
  for (const [x0, y0, x1, y1] of plan.railings) {
    rg.push(planBox(x0, y0, 0, x1, y1, 1.08).toNonIndexed());
    hr.push(planBox(x0 - 0.015, y0 - 0.015, 1.08, x1 + 0.015, y1 + 0.015, 1.11).toNonIndexed());
  }
  add(rg, 'glass', { cast: false, surface: 'railing', order: 2 });
  add(hr, 'aluminium', { recv: false, surface: 'railing' });

  // framing + a soft contact shadow on the backdrop
  bounds.setFromObject(shell); bounds.getCenter(center);
  const size = bounds.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.z);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(span * 1.4, 64), new THREE.ShadowMaterial({ opacity: 0.16 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(center.x, -0.021, center.z); ground.receiveShadow = true;
  scene.add(ground);
  return span;
}

// ------------------------------------------------------------------ light: warm, soft, no lamps
let sun, hemi;
function buildLighting(span) {
  // reflections and fill from a warm room (as the full viewer's evening look), no HDR download
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  room.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.emissive && m.emissiveIntensity > 0) m.emissive.set('#ffd2a1');
    else if (m.color) m.color.set(o.geometry.type === 'BoxGeometry' && m.side === THREE.BackSide ? '#8a7a66' : '#6e604f');
  });
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  pmrem.dispose();
  scene.environmentIntensity = 0.5;

  sun = new THREE.DirectionalLight('#ffe2bd', 2.8);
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
  hemi = new THREE.HemisphereLight('#ffe6c8', '#b8946c', 0.6);
  scene.add(hemi);
}

let composer;
function buildComposer() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.85;
  gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: MOBILE ? 8 : 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: MOBILE ? 8 : 16 });
  composer.addPass(gtao);
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
}

// ------------------------------------------------------------------ camera: frame the whole flat, keep it in reach
// From above, at an angle, from the side of the sitouts and balconies (as the full viewer's home view). The exact
// turn is chosen per screen: within ±40° of that side, the one that lets the flat fill a portrait phone the most.
const HOME_POLAR = THREE.MathUtils.degToRad(+(Q.get('tilt') || 48)), HOME_AZ = Math.atan2(0.5, 0.56);
const HOME_DIR = new THREE.Vector3();
let homeDist = 40;
function boxCorners() {
  const corners = [];
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) corners.push(new THREE.Vector3(x, y, z));
  return corners;
}
// where the flat's corners land on screen, seen from dir at distance d, looking at tgt: the vertical middle of them (NDC)
function screenMiddleY(dir, tgt, d) {
  const cam = camera.clone(); cam.position.copy(tgt).addScaledVector(dir, d); cam.lookAt(tgt); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  let lo = Infinity, hi = -Infinity;
  for (const c of boxCorners()) { const y = c.clone().project(cam).y; lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return (lo + hi) / 2;
}
function fitDistance(dir, tgt = center) {
  // smallest distance at which every corner of the flat sits inside the screen with a margin (works for portrait)
  const corners = boxCorners();
  const cam = camera.clone();
  const inside = (d) => {
    cam.position.copy(tgt).addScaledVector(dir, d); cam.lookAt(tgt); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    return corners.every((c) => { const p = c.clone().project(cam); return Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.86 && p.z < 1; });
  };
  let lo = 2, hi = 400;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (inside(m)) hi = m; else lo = m; }
  return hi;
}
function frameHome() {
  homeDist = Infinity;
  const dir = new THREE.Vector3();
  for (let a = -40; a <= 40; a += 4) {
    dir.setFromSphericalCoords(1, HOME_POLAR, HOME_AZ + THREE.MathUtils.degToRad(a));
    const d = fitDistance(dir);
    if (d < homeDist - 0.5) { homeDist = d; HOME_DIR.copy(dir); }
  }
  // Centre the flat vertically on the screen. Looking down at an angle, the near side of the flat projects larger than the far
  // side, so aiming at the box's centre leaves it off-centre (low, with empty sky above, on a tall phone). Slide the point
  // looked at along the ground, toward or away from the eye, until the flat's top and bottom edges are equally far from the
  // screen's edges; then fit the distance again around that point.
  // The start view sits ~12% closer than the snug fit, with the flat's middle at 46% of the screen's height (NDC y +0.08).
  const CLOSE = 0.88, AIM_Y = 0.08;
  const tgt = center.clone(), fwd = new THREE.Vector3(-HOME_DIR.x, 0, -HOME_DIR.z).normalize();
  for (let k = 0; k < 8; k++) {
    const d = fitDistance(HOME_DIR, tgt) * CLOSE, cy = screenMiddleY(HOME_DIR, tgt, d) - AIM_Y;
    if (Math.abs(cy) < 0.004) break;
    const step = 0.25, slope = (screenMiddleY(HOME_DIR, tgt.clone().addScaledVector(fwd, step), d) - AIM_Y - cy) / step;
    if (!slope) break;
    tgt.addScaledVector(fwd, -cy / slope);
    tgt.x = THREE.MathUtils.clamp(tgt.x, bounds.min.x, bounds.max.x); tgt.z = THREE.MathUtils.clamp(tgt.z, bounds.min.z, bounds.max.z);
  }
  homeDist = fitDistance(HOME_DIR, tgt) * CLOSE;
  controls.target.copy(tgt);
  camera.position.copy(tgt).addScaledVector(HOME_DIR, homeDist);
  controls.minDistance = 9;                              // close enough to read one room, never inside a wall
  controls.maxDistance = homeDist * 1.5;                 // the flat never shrinks to a speck
  controls.update();
  invalidate(4);
}
// panning can't carry the flat off screen: the point being looked at stays over the flat, at floor level
const clampBox = new THREE.Box3();
const prevTarget = new THREE.Vector3();
controls.addEventListener('change', () => {
  const t = controls.target;
  const c = t.clone().clamp(clampBox.min, clampBox.max);
  if (!c.equals(t)) { const d = c.sub(t); t.add(d); camera.position.add(d); }
  prevTarget.copy(t);
  invalidate(2);
});

// ------------------------------------------------------------------ "where did she tap": room + surface (for reporting a problem later)
const rooms = [];      // { id, name, x0, y0, x1, y1 } in plan metres
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function roomAt(x, y) {
  // smallest room whose rectangle holds the point (closets and toilets sit beside, not inside, others; smallest wins on shared edges)
  let best = null;
  for (const r of rooms) if (x >= r.x0 - 0.06 && x <= r.x1 + 0.06 && y >= r.y0 - 0.06 && y <= r.y1 + 0.06) {
    const a = (r.x1 - r.x0) * (r.y1 - r.y0);
    if (!best || a < best.a) best = { ...r, a };
  }
  return best && { id: best.id, name: best.name };
}
function pick(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickable, false)[0];
  if (!hit) return null;
  // step back off the surface toward the eye, so a wall hit counts for the room she is looking into
  const p = hit.point.clone().addScaledVector(ray.ray.direction, hit.object.userData.surface === 'floor' ? 0 : -0.15);
  return { surface: hit.object.userData.surface, room: roomAt(p.x, -p.z), point: [+hit.point.x.toFixed(2), +(-hit.point.z).toFixed(2), +hit.point.y.toFixed(2)] };
}
// a tap that hits nothing: one quiet line for 1.5 s, where the app's own help line sits
let missEl = null, missT = 0;
function missHint() {
  if (!missEl) {
    missEl = document.createElement('div'); missEl.textContent = 'Tap a wall, window or floor'; missEl.setAttribute('role', 'status');
    missEl.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(34px + env(safe-area-inset-bottom,0px));text-align:center;font:12.5px/16px -apple-system,"SF Pro Text","Segoe UI",system-ui,sans-serif;color:#A9A493;opacity:0;transition:opacity .35s;pointer-events:none;z-index:3';
    document.body.appendChild(missEl);
  }
  missEl.style.opacity = '1'; clearTimeout(missT); missT = setTimeout(() => { missEl.style.opacity = '0'; }, 1500);
}
let downAt = null, touched = false;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY, e.timeStamp]; touched = true; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6 || e.timeStamp - downAt[2] > 400) return;
  const hit = pick(e.clientX, e.clientY);
  if (!hit) { missHint(); return; }
  // nothing is shown here; the app may use it (C1: "Report a problem here")
  window.webkit?.messageHandlers?.mav?.postMessage({ type: 'tap', ...hit });
  if (window.parent !== window) window.parent.postMessage({ type: 'mav-tap', ...hit }, '*');
});

// ------------------------------------------------------------------ draw only when something changed
let needFrames = 2, paused = false, ready = false;
const invalidate = (n = 2) => { needFrames = Math.max(needFrames, n); };
renderer.setAnimationLoop(() => {
  if (paused || !composer) return;
  controls.update();                                  // damping; fires 'change' (→ invalidate) while moving
  if (needFrames <= 0) return;
  needFrames--;
  composer.render();
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer?.setSize(innerWidth, innerHeight);
  if (ready && !touched) frameHome();          // the hero changed size before she turned it: frame the whole flat again
  invalidate(4);
});

async function json(p) { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); }

async function boot() {
  let mats;
  [plan, { materials: mats }] = await Promise.all([json(`${ROOT}/plans/iris_t1_flatD_shell.json`), json(`${ROOT}/plans/materials.json`)]);
  MATDEFS = mats;
  for (const r of plan.rooms) {
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    const name = r.id === 'sitout_s' ? 'Dining sitout' : r.id === 'sitout_w' ? 'Living sitout' : r.name;
    rooms.push({ id: r.id, name, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  }
  const span = buildShell();
  clampBox.set(new THREE.Vector3(bounds.min.x, 0, bounds.min.z), new THREE.Vector3(bounds.max.x, 1.5, bounds.max.z));
  buildLighting(span);
  buildComposer();
  frameHome();
  // all textures in, every shader compiled, the one shadow map drawn: then show it (no pop-in, no hitch on first touch)
  await new Promise((res) => { if (manager.itemsLoaded >= manager.itemsTotal && manager.itemsTotal > 0) res(); else manager.onLoad = res; });
  for (const t of texCache.values()) renderer.initTexture(t);
  await renderer.compileAsync(scene, camera);
  renderer.shadowMap.needsUpdate = true;
  composer.render();
  invalidate(4);
  ready = true;
  document.body.classList.add('ready');
  window.__mavReady = true;
  window.webkit?.messageHandlers?.mav?.postMessage({ type: 'ready', ms: Math.round(performance.now()) });
}

window.__mav = {
  THREE, camera, controls, scene, renderer, P, rooms, pick, roomAt, home: frameHome,
  get ready() { return ready; },
  pause: (on, frames = 4) => { paused = !!on; if (!paused) invalidate(frames); },
  capture: () => new Promise((res) => { composer.render(); renderer.domElement.toBlob(res, 'image/png'); }),
};
boot().catch((e) => { console.error(e); document.body.classList.add('failed'); });
