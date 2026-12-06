// Interior layer for walk mode: ceilings, false-ceiling coves, recessed downlights, and a fixed
// pool of warm lights that follows the visitor (fixed count → no shader recompiles while walking).

const WARM = 0xffd2a1;        // ~2900 K
const COVE_ROOMS = ['living', 'dining', 'drawing', 'mbed', 'mcloset', 'tv', 'bed2', 'bed3', 'bed4'];
const WINDOWLESS = ['mcloset', 'mtoilet', 'kitchen', 'pooja', 'store'];   // dry kitchen only borrows light from the dining opening        // no daylight: their lights stay on in Day mode
const BATH_CEIL = /toilet|powder/;                 // bathrooms have a false ceiling 400 mm down   // gypsum false ceilings (brochure)

export function createInterior(ctx) {
  const { THREE, plan, P, planBox, mergeGeometries, material } = ctx;
  const H = plan.wall_height;
  const group = new THREE.Group();
  // everything at ceiling level: shown on the tour, hidden in the dollhouse / plan views (lights stay in `group`, so the light count never changes)
  const ceilG = new THREE.Group();
  group.add(ceilG);

  const STRIP_ON = new THREE.Color(1.0, 0.72, 0.42).multiplyScalar(4.0);
  const LENS_ON = new THREE.Color(1.0, 0.8, 0.55).multiplyScalar(7);
  const glowStrip = new THREE.MeshBasicMaterial({ color: STRIP_ON.clone() });
  let level = 1;                       // 1 = evening (lights on), ~0.12 = daytime (lights barely on)
  const rooms = plan.rooms.filter((r) => r.kind !== 'out').map((r) => {
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    return { ...r, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });

  // ------------------------------------------------------------ ceilings (+ cove trays)
  // white gypsum: the real-time renderer has little floor-to-ceiling bounce, so a faint emissive stands in for it (else it reads grey)
  const CEIL_C = new THREE.Color().setRGB(0.955, 0.95, 0.935, THREE.SRGBColorSpace);
  const ceilMat = new THREE.MeshStandardMaterial({ color: CEIL_C, roughness: 0.92, emissive: CEIL_C, emissiveIntensity: 0.3 });
  const ceil = [], tray = [], strip = [], reveal = [];
  const lightSpots = {};          // room id → plan points of downlights
  for (const r of rooms) {
    const cove = COVE_ROOMS.includes(r.id);
    ceil.push(planBox(r.x0, r.y0, H, r.x1, r.y1, H + 0.12).toNonIndexed());
    if (cove) {
      // 450 mm perimeter band dropped 250 mm, LED strip hidden on its inner lip
      const b = 0.45, drop = 0.25, z0 = H - drop;
      tray.push(
        planBox(r.x0, r.y0, z0, r.x1, r.y0 + b, H).toNonIndexed(), planBox(r.x0, r.y1 - b, z0, r.x1, r.y1, H).toNonIndexed(),
        planBox(r.x0, r.y0 + b, z0, r.x0 + b, r.y1 - b, H).toNonIndexed(), planBox(r.x1 - b, r.y0 + b, z0, r.x1, r.y1 - b, H).toNonIndexed());
      // 12 mm shadow-gap reveal where the boxing meets the wall
      const g = 0.012;
      reveal.push(planBox(r.x0, r.y0, z0 - 0.001, r.x1, r.y0 + g, z0 + 0.02).toNonIndexed(), planBox(r.x0, r.y1 - g, z0 - 0.001, r.x1, r.y1, z0 + 0.02).toNonIndexed(),
        planBox(r.x0, r.y0, z0 - 0.001, r.x0 + g, r.y1, z0 + 0.02).toNonIndexed(), planBox(r.x1 - g, r.y0, z0 - 0.001, r.x1, r.y1, z0 + 0.02).toNonIndexed());
      const s = 0.02, zz = z0 + 0.02;
      strip.push(
        planBox(r.x0 + b, r.y0 + b - s, zz, r.x1 - b, r.y0 + b, zz + 0.012).toNonIndexed(),
        planBox(r.x0 + b, r.y1 - b, zz, r.x1 - b, r.y1 - b + s, zz + 0.012).toNonIndexed(),
        planBox(r.x0 + b - s, r.y0 + b, zz, r.x0 + b, r.y1 - b, zz + 0.012).toNonIndexed(),
        planBox(r.x1 - b, r.y0 + b, zz, r.x1 - b + s, r.y1 - b, zz + 0.012).toNonIndexed());
    }
    // downlight grid ~1.4 m, 0.6 m off the walls (in the tray band for cove rooms)
    const inset = cove ? 0.22 : 0.6;
    const w = r.x1 - r.x0, d = r.y1 - r.y0;
    const nx = Math.max(1, Math.round((w - inset * 2) / 1.5) + (cove ? 1 : 0));
    const ny = Math.max(1, Math.round((d - inset * 2) / 1.5) + (cove ? 1 : 0));
    const pts = [];
    if (cove) {            // along the tray, all round
      for (let i = 0; i < nx; i++) {
        const x = r.x0 + inset + ((w - inset * 2) * (i + 0.5)) / nx;
        pts.push([x, r.y0 + inset], [x, r.y1 - inset]);
      }
      for (let j = 0; j < ny; j++) {
        const y = r.y0 + inset + ((d - inset * 2) * (j + 0.5)) / ny;
        pts.push([r.x0 + inset, y], [r.x1 - inset, y]);
      }
    } else if (w * d < 4) {
      pts.push([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2]);
    } else {
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        pts.push([r.x0 + inset + ((w - inset * 2) * (i + 0.5)) / nx, r.y0 + inset + ((d - inset * 2) * (j + 0.5)) / ny]);
      }
    }
    lightSpots[r.id] = { pts, z: cove ? H - 0.25 : BATH_CEIL.test(r.id) ? H - 0.4 : H, cove, area: w * d };
  }
  const cm = new THREE.Mesh(mergeGeometries(ceil), ceilMat);
  cm.receiveShadow = true; cm.castShadow = true;
  ceilG.add(cm);
  if (tray.length) {
    const tm = new THREE.Mesh(mergeGeometries(tray), ceilMat);
    tm.castShadow = tm.receiveShadow = true;
    ceilG.add(tm);
    glowStrip.color.copy(STRIP_ON);
    ceilG.add(new THREE.Mesh(mergeGeometries(strip), glowStrip));
    ceilG.add(new THREE.Mesh(mergeGeometries(reveal), new THREE.MeshBasicMaterial({ color: 0x3a3632 })));
  }

  // ------------------------------------------------------------ downlight trims (instanced)
  const all = Object.values(lightSpots).flatMap((s) => s.pts.map((p) => [p[0], p[1], s.z]));
  const trimGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.012, 24);
  const lensGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.014, 24);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ec, roughness: 0.35, metalness: 0.2 });
  const lensMat = new THREE.MeshBasicMaterial({ color: LENS_ON.clone() });
  const trims = new THREE.InstancedMesh(trimGeo, trimMat, all.length);
  const lenses = new THREE.InstancedMesh(lensGeo, lensMat, all.length);
  const m4 = new THREE.Matrix4();
  all.forEach(([x, y, z], i) => {
    m4.makeTranslation(...P(x, y, z - 0.004).toArray()); trims.setMatrixAt(i, m4);
    m4.makeTranslation(...P(x, y, z - 0.008).toArray()); lenses.setMatrixAt(i, m4);
  });
  ceilG.add(trims, lenses);

  // ------------------------------------------------------------ light pool
  // 8 spot lights aimed straight down: soft pools on floors and walls like real downlights.
  const POOL = 8;
  const pool = [];
  for (let i = 0; i < POOL; i++) {
    const L = new THREE.SpotLight(WARM, 0, 9, THREE.MathUtils.degToRad(62), 0.75, 2);
    L.castShadow = false;
    L.target.position.set(0, 0, 0);
    group.add(L, L.target);
    pool.push(L);
  }
  // one shadow-casting key light that sits over the room you're in, so furniture grounds properly
  const key = new THREE.SpotLight(WARM, 0, 12, THREE.MathUtils.degToRad(70), 0.9, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0006;
  key.shadow.radius = 6;
  group.add(key, key.target);

  /** Re-aim the pool at the visitor's room and its neighbours. */
  function focus(roomId, neighbours = []) {
    const order = [roomId, ...neighbours.filter((n) => lightSpots[n] && n !== roomId)];
    let k = 0;
    for (const id of order) {
      const s = lightSpots[id];
      if (!s) continue;
      // spread: take every n-th downlight so the pool covers the whole room evenly
      const take = id === roomId ? Math.min(5, Math.max(1, Math.round(s.area / 6))) : 1;
      // light output follows floor area (lux target), so small rooms don't blow out
      const dens = Math.min(1, Math.max(0.28, s.area / 30));
      const stepN = Math.max(1, Math.floor(s.pts.length / take));
      for (let i = 0; i < s.pts.length && k < POOL; i += stepN) {
        const [x, y] = s.pts[i];
        const L = pool[k++];
        place(L, P(x, y, s.z - 0.03), P(x, y, 0));
        L.userData.goal = (id === roomId ? 40 : 22) * dens * (s.cove ? 1.1 : 1) * (WINDOWLESS.includes(id) ? Math.max(level, 0.75) : level);
        if (id !== roomId && take === 1) break;
      }
    }
    for (; k < POOL; k++) pool[k].userData.goal = 0;
    const r = rooms.find((q) => q.id === roomId);
    if (r) {
      place(key, P((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, H - 0.05), P((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0));
      key.userData.goal = (WINDOWLESS.includes(roomId) ? Math.max(level, 0.75) : level) * 28 * Math.min(1, Math.max(0.3, ((r.x1 - r.x0) * (r.y1 - r.y0)) / 30));
    }
  }
  // Lights ease to their new level instead of snapping when you cross into a room (or switch Day / Evening).
  // A light that has to move to a new downlight fades up from dark at its new spot.
  const fadeLights = [...pool, key];
  fadeLights.forEach((L) => { L.userData.goal = 0; });
  function place(L, pos, tgt) {
    if (L.position.distanceToSquared(pos) > 1e-4) L.intensity = 0;
    L.position.copy(pos); L.target.position.copy(tgt);
  }
  /** advance the fades; returns true while any light is still changing */
  function tick(dt) {
    const a = 1 - Math.exp(-dt / 0.18);
    let busy = false;
    for (const L of fadeLights) {
      const g = L.userData.goal, d = g - L.intensity;
      if (Math.abs(d) <= Math.max(0.002, g * 0.004)) { L.intensity = g; continue; }
      L.intensity += d * a; busy = true;
    }
    return busy;
  }
  /** jump straight to the goal levels (loading, reflections, stills) */
  function snap() { for (const L of fadeLights) L.intensity = L.userData.goal; }

  // ------------------------------------------------------------ brochure specifications
  const openings = plan.openings;
  const thin = (horiz, a, b, v, d, z0, z1) =>
    horiz ? planBox(a, Math.min(v, v + d), z0, b, Math.max(v, v + d), z1) : planBox(Math.min(v, v + d), a, z0, Math.max(v, v + d), b, z1);
  /** wall segments along one room edge, split around the doors / windows in that wall */
  function edgeSegments(r, side) {
    const horiz = side === 'n' || side === 's';
    const v = side === 'n' ? r.y1 : side === 's' ? r.y0 : side === 'e' ? r.x1 : r.x0;
    const lo = horiz ? r.x0 : r.y0, hi = horiz ? r.x1 : r.y1;
    const cuts = [];
    for (const o of openings) {
      const [ox0, oy0, ox1, oy1] = o.rect;
      if (horiz && o.axis === 'x' && v >= oy0 - 0.05 && v <= oy1 + 0.05) cuts.push([ox0, ox1, o]);
      if (!horiz && o.axis === 'y' && v >= ox0 - 0.05 && v <= ox1 + 0.05) cuts.push([oy0, oy1, o]);
    }
    cuts.sort((p, q) => p[0] - q[0]);
    const segs = []; let s0 = lo;
    for (const [a, b, o] of cuts) {
      if (b <= lo || a >= hi) continue;
      if (a > s0) segs.push([s0, a, null]);
      segs.push([Math.max(a, lo), Math.min(b, hi), o]);
      s0 = Math.max(s0, b);
    }
    if (s0 < hi) segs.push([s0, hi, null]);
    return { horiz, v, segs };
  }
  function clad(r, sides, top, mat, inset = 0.008) {
    const out = [];
    for (const side of sides) {
      const { horiz, v, segs } = edgeSegments(r, side);
      const d = (side === 'n' || side === 'e') ? -inset : inset;
      for (const [a, b, o] of segs) {
        if (!o) { out.push(thin(horiz, a, b, v, d, 0, top)); continue; }
        if (o.kind === 'window' || o.kind === 'vent') {          // clad below the sill and above the head
          if (o.z0 > 0.02) out.push(thin(horiz, a, b, v, d, 0, Math.min(o.z0, top)));
          if (o.z1 < top) out.push(thin(horiz, a, b, v, d, o.z1, top));
        } else if (o.z1 < top) {
          out.push(thin(horiz, a, b, v, d, o.z1, top));          // above the door head only
        }
      }
    }
    if (out.length) {
      const mm = material(mat);
      const m = new THREE.Mesh(ctx.worldUV(mergeGeometries(out.map((g) => g.toNonIndexed())), mm.userData.scale), mm);
      m.receiveShadow = true; group.add(m);
    }
  }
  const R = (id) => rooms.find((q) => q.id === id);
  // Master toilet: imported marble on all walls. Other toilets: one marble feature wall + large-format tiles.
  // Master toilet (brochure): large-format grey / charcoal porcelain, 1200 x 600 stacked.
  // Wall faces sit up to 10 mm inside the room outline here, so the cladding is 20 mm proud of it.
  if (R('mtoilet')) {
    clad(R('mtoilet'), ['n', 'e'], H - 0.4, 'tile_charcoal_wall', 0.02);   // vanity wall + shower / WC wall
    clad(R('mtoilet'), ['s', 'w'], H - 0.4, 'tile_grey_wall', 0.02);
  }
  for (const [id, feature] of [['toilet4', 'w'], ['toilet3', 's'], ['toilet2', 's'], ['powder', 'n']]) {
    const r = R(id); if (!r) continue;
    clad(r, [feature], H - 0.4, 'marble_clad');
    clad(r, ['n', 's', 'e', 'w'].filter((x) => x !== feature), H - 0.4, 'tile_large');
  }
  // Utility: glazed vitrified tile dado up to 3 ft
  // Utility (brochure): glazed vitrified wall tiles up to 3 ft. Wet kitchen: glazed tile dado to door-head height.
  if (R('utility')) clad(R('utility'), ['n', 's', 'e', 'w'], 0.915, 'tile_wetk_wall', 0.012);
  if (R('wetk')) clad(R('wetk'), ['n', 's', 'e', 'w'], 2.1, 'tile_wetk_wall', 0.012);
  if (R('maidtoi')) clad(R('maidtoi'), ['n', 's', 'e', 'w'], 2.1, 'tile_dado', 0.012);   // maid toilet: glazed tile dado
  // Bathroom false ceiling at 2.6 m (services boxed in)
  for (const id of ['mtoilet', 'toilet4', 'toilet3', 'toilet2', 'powder']) {
    const r = R(id); if (!r) continue;
    ceilG.add(new THREE.Mesh(planBox(r.x0, r.y0, H - 0.4, r.x1, r.y1, H - 0.38), ceilMat));
  }

  // VRV ducted air-conditioning: slim linear supply grilles in each habitable room's false ceiling
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.5, metalness: 0.3 });
  const slotMat = new THREE.MeshBasicMaterial({ color: 0x2a2a2a });
  const ac = [], slots = [], sprinklers = [];
  for (const r of rooms) {
    if (!/^(living|dining|drawing|tv|bed\d|mbed|kitchen)$/.test(r.id)) continue;
    const cove = COVE_ROOMS.includes(r.id), z = cove ? H - 0.25 : H;
    const L = Math.min(1.5, (r.x1 - r.x0) * 0.4), y = r.y1 - (cove ? 0.3 : 0.5), cx = (r.x0 + r.x1) / 2;
    ac.push(planBox(cx - L / 2, y - 0.07, z - 0.012, cx + L / 2, y + 0.07, z).toNonIndexed());
    for (let k = 0; k < 4; k++) slots.push(planBox(cx - L / 2 + 0.03, y - 0.055 + k * 0.03, z - 0.0135, cx + L / 2 - 0.03, y - 0.045 + k * 0.03, z - 0.012).toNonIndexed());
    // fire sprinklers (brochure: sprinklers in all flats), about one per 9 m²
    const n = Math.max(1, Math.round(((r.x1 - r.x0) * (r.y1 - r.y0)) / 9));
    for (let i = 0; i < n; i++) sprinklers.push([r.x0 + ((r.x1 - r.x0) * (i + 0.5)) / n, (r.y0 + r.y1) / 2 + 0.35, H]);
  }
  ceilG.add(new THREE.Mesh(mergeGeometries(ac), grilleMat), new THREE.Mesh(mergeGeometries(slots), slotMat));
  const spr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.012, 0.035, 12),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 0.8, roughness: 0.3 }), sprinklers.length);
  sprinklers.forEach(([x, y, z], i) => { m4.makeTranslation(...P(x, y, z - 0.018).toArray()); spr.setMatrixAt(i, m4); });
  ceilG.add(spr);

  // Home automation: black-glass touch panel beside every room door (lights, AC, curtains, dimmer)
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.08, metalness: 0.2 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.75, 1.0).multiplyScalar(1.4) });
  const panels = [], glows = [];
  for (const o of openings) {
    if (o.kind !== 'door' && o.kind !== 'opening') continue;
    const [x0, y0, x1, y1] = o.rect;
    const horiz = o.axis === 'x';
    const along = horiz ? [x0, x1] : [y0, y1], across = horiz ? [y0, y1] : [x0, x1];
    const a = along[1] + 0.16;
    for (const [face, d] of [[across[0], -0.01], [across[1], 0.01]]) {
      panels.push(thin(horiz, a, a + 0.09, face, d, 1.14, 1.26).toNonIndexed());
      glows.push(thin(horiz, a + 0.03, a + 0.06, face, d * 1.1, 1.22, 1.225).toNonIndexed());
    }
  }
  if (panels.length) group.add(new THREE.Mesh(mergeGeometries(panels), panelMat), new THREE.Mesh(mergeGeometries(glows), glowMat));

  // Main door: smart lock on the teak shutter, and a smart video door phone inside the foyer
  const md = openings.find((o) => o.id === 'main_door');
  if (md) {
    const [, y0, x1] = md.rect;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.03), panelMat);
    lock.position.copy(P(x1 - 0.12, y0 - 0.02, 1.05));
    const vdp = new THREE.Group();
    vdp.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.02), panelMat));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.11), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.45, 0.55) }));
    scr.position.z = 0.0105; vdp.add(scr);
    vdp.position.copy(P(x1 + 0.45, y0 - 0.012, 1.5));
    vdp.rotation.y = Math.PI;
    group.add(lock, vdp);
  }

  let lastFocus = null;
  const focusRaw = focus;
  function setLevel(k) {
    level = k;
    ceilMat.emissiveIntensity = k > 0 ? 0.14 : 0.3;
    glowStrip.color.copy(STRIP_ON).multiplyScalar(k > 0 ? k : 0.04);
    lensMat.color.copy(LENS_ON).multiplyScalar(k > 0 ? k : 0.11);
    if (lastFocus) focusRaw(...lastFocus);
  }
  /** Dollhouse / plan view: the pool spreads one downlight over each of the biggest rooms (all lamps on, evening). */
  function overview() {
    lastFocus = null;
    const big = rooms.filter((r) => lightSpots[r.id]).sort((p, q) => lightSpots[q.id].area - lightSpots[p.id].area);
    let k = 0;
    for (const r of big) {
      if (k >= POOL) break;
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, s = lightSpots[r.id];
      place(pool[k], P(cx, cy, s.z - 0.03), P(cx, cy, 0));
      pool[k++].userData.goal = 70 * Math.min(1, Math.max(0.4, s.area / 30)) * level;   // seen from above: pools must read as lamplight
    }
    for (; k < POOL; k++) pool[k].userData.goal = 0;
    const lv = rooms.find((q) => q.id === 'living') || big[0];
    place(key, P((lv.x0 + lv.x1) / 2, (lv.y0 + lv.y1) / 2, H - 0.05), P((lv.x0 + lv.x1) / 2, (lv.y0 + lv.y1) / 2, 0));
    key.userData.goal = 45 * level;
  }
  return { group, ceil: ceilG, focus: (...a) => { lastFocus = a; focusRaw(...a); }, overview, setLevel, lightSpots, tick, snap };
}
