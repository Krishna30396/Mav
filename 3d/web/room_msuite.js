// Master suite, continuing the master bedroom's brochure look into the walk-in closet and the master toilet:
// pale oak joinery with warm LED profiles, bronze-glass display bays, an island under a lattice pendant,
// lime-plaster vanity wall, floating fluted-oak vanity with backlit round mirrors, walk-in shower in marble.
// Same oak floor and the same shadow-gap ceiling detail as the bedroom. Plan metres (x east, y north, z up).

export function createRoomMsuite(ctx) {
  const { THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan, mats } = ctx;
  const R = (id) => { const r = plan.rooms.find((q) => q.id === id); if (!r) return null;
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  const C = R('mcloset'), T = R('mtoilet');
  const lights = new THREE.Group();
  if (!C || !T) return { lights, setLevel() {}, refresh() {} };
  const H = plan.wall_height;

  let seed = 11;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shade = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
  const put = (o, name) => { o.name = name; groups.furniture.add(shade(o)); return o; };
  const box = (w, h, d, mat, x, y, z, parent) => { const m = new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d), mat.userData?.scale ?? 1), mat);
    m.position.set(x, y, z); parent?.add(m); return m; };
  const rbox = (w, h, d, r, mat) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
  const planBoxes = (list, mat) => new THREE.Mesh(worldUV(mergeGeometries(list.map((b) => planBox(...b).toNonIndexed())), mat.userData?.scale ?? 1), mat);

  const { plasterMat, drumMat, velvet, walnut, oak, linen, charcoal, blackMetal, brass, ceramic, driedMat, leafMat } = mats;
  const stone = material('marble_white');
  const trayStone = material('floor_stone_grey');
  const dark = new THREE.MeshBasicMaterial({ color: 0x1a1816 });
  const LED = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(2.2) });
  const bronze = new THREE.MeshPhysicalMaterial({ color: 0x6b5440, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const clearGlass = new THREE.MeshPhysicalMaterial({ color: 0xeef6f4, roughness: 0.02, transparent: true, opacity: 0.07, envMapIntensity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const cloth = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95, normalMap: linen.normalMap });
  const PALETTE = [0xe9e4da, 0xcfc6b8, 0x8c8278, 0x3f4448, 0x1f2328, 0xb59b7a, 0xf4f1ea, 0x5b6670, 0x9a5c45, 0xd8d2c8];
  const clothMats = PALETTE.map(cloth);

  // ================================================================ WALK-IN CLOSET
  const RH = H - 0.25, D = 0.6;                     // joinery runs up to the false-ceiling band
  function garment(h, mat) {
    const s = new THREE.Shape();
    s.moveTo(-0.05, 0); s.lineTo(-0.2, -0.07); s.lineTo(-0.215, -h); s.lineTo(0.215, -h); s.lineTo(0.2, -0.07); s.lineTo(0.05, 0); s.lineTo(-0.05, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    g.rotateY(Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.4), walnut); hanger.position.y = -0.03;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0025, 6, 16, Math.PI * 1.4), brass); hook.rotation.y = Math.PI / 2; hook.position.y = 0.0;
    const g2 = new THREE.Group(); g2.add(m, hanger, hook); return g2;
  }
  function rail(parent, w, y, z) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, w - 0.04, 16), brass);
    r.rotation.z = Math.PI / 2; r.position.set(w / 2, y, z); parent.add(r);
  }
  function hangRow(parent, w, y, hMin, hMax) {
    const n = Math.floor((w - 0.08) / 0.055);
    for (let i = 0; i < n; i++) {
      const g = garment(hMin + rnd() * (hMax - hMin), clothMats[(rnd() * clothMats.length) | 0]);
      g.position.set(0.05 + i * 0.055 + rnd() * 0.01, y, D / 2); g.rotation.y = (rnd() - 0.5) * 0.15; parent.add(g);
    }
  }
  function shelf(parent, w, y, led = true) {
    box(w - 0.036, 0.022, D - 0.03, oak, w / 2, y, (D - 0.03) / 2, parent);
    if (led) box(w - 0.06, 0.006, 0.012, LED, w / 2, y - 0.014, D - 0.06, parent);
  }
  function stack(parent, x, y, n) {
    for (let k = 0; k < n; k++) {
      const m = rbox(0.3, 0.05, 0.27, 0.018, clothMats[(rnd() * clothMats.length) | 0]);
      m.position.set(x + (rnd() - 0.5) * 0.02, y + 0.012 + 0.025 + k * 0.05, D / 2 + 0.02); m.rotation.y = (rnd() - 0.5) * 0.06; parent.add(m);
    }
  }
  function shoes(parent, w, y) {
    const cols = [0x1b1b1b, 0x8a5a3a, 0xf0ede6, 0x3a2a20, 0xb8a58a];
    for (let x = 0.09; x < w - 0.1; x += 0.24) {
      const mat = new THREE.MeshStandardMaterial({ color: cols[(rnd() * cols.length) | 0], roughness: 0.45 });
      for (const dx of [-0.05, 0.05]) { const s = rbox(0.09, 0.075, 0.26, 0.03, mat); s.position.set(x + dx, y + 0.05, D / 2); parent.add(s); }
    }
  }
  function bags(parent, w, y) {
    const cols = [0x2a2522, 0x9c6b45, 0xd9cdb8, 0x6e2f28];
    for (let x = 0.12; x < w - 0.15; x += 0.3) {
      const mat = new THREE.MeshStandardMaterial({ color: cols[(rnd() * cols.length) | 0], roughness: 0.4 });
      const b = rbox(0.26, 0.2, 0.12, 0.03, mat); b.position.set(x + 0.05, y + 0.11, D / 2); parent.add(b);
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.006, 8, 24, Math.PI), mat); h.position.set(x + 0.05, y + 0.21, D / 2); parent.add(h);
    }
  }
  function drawers(parent, w, n, top) {
    const hgt = (top - 0.12) / n;
    for (let k = 0; k < n; k++) {
      box(w - 0.04, hgt - 0.006, 0.02, oak, w / 2, 0.12 + hgt * (k + 0.5), D - 0.01, parent);
      box(Math.min(0.3, w * 0.45), 0.012, 0.012, brass, w / 2, 0.12 + hgt * (k + 0.5) + hgt * 0.25, D + 0.006, parent);
    }
    box(w - 0.036, 0.022, D - 0.03, oak, w / 2, top + 0.011, (D - 0.03) / 2, parent);
  }
  function bay(type, w) {
    const g = new THREE.Group();
    box(0.018, RH, D, oak, 0.009, RH / 2, D / 2, g);  box(0.018, RH, D, oak, w - 0.009, RH / 2, D / 2, g);
    box(w, RH, 0.012, oak, w / 2, RH / 2, 0.006, g);
    box(w - 0.036, 0.1, D - 0.06, dark, w / 2, 0.05, (D - 0.06) / 2, g);
    box(w - 0.036, 0.022, D - 0.02, oak, w / 2, 0.111, (D - 0.02) / 2, g);
    box(w, 0.025, D, oak, w / 2, RH - 0.0125, D / 2, g);
    for (const x of [0.021, w - 0.021]) box(0.006, RH - 0.25, 0.01, LED, x, RH / 2, D - 0.03, g);       // vertical LED profiles
    if (type === 'hang') { shelf(g, w, 2.2); rail(g, w, 2.1, D / 2); hangRow(g, w, 2.08, 0.95, 1.3); stack(g, w / 2, 2.21, 3); }
    if (type === 'double') { shelf(g, w, 2.2); rail(g, w, 2.1, D / 2); rail(g, w, 1.12, D / 2); hangRow(g, w, 2.08, 0.62, 0.78); hangRow(g, w, 1.1, 0.62, 0.78); stack(g, w / 2, 2.21, 2); }
    if (type === 'shelf') for (const y of [0.5, 0.88, 1.26, 1.64, 2.02, 2.4]) { shelf(g, w, y); stack(g, w / 2, y, 2 + ((rnd() * 3) | 0)); }
    if (type === 'drawers') { drawers(g, w, 3, 0.92); for (const y of [1.38, 1.86, 2.34]) { shelf(g, w, y); stack(g, w / 2, y, 2 + ((rnd() * 2) | 0)); } }
    if (type === 'shoes' || type === 'bags') {
      const ys = type === 'shoes' ? [0.36, 0.68, 1.0, 1.32, 1.64, 1.96, 2.28] : [0.62, 1.24, 1.86, 2.4];
      for (const y of ys) { shelf(g, w, y); (type === 'shoes' ? shoes : bags)(g, w, y + 0.011); }
      const door = new THREE.Mesh(new THREE.BoxGeometry(w - 0.012, RH - 0.15, 0.008), bronze); door.position.set(w / 2, 0.12 + (RH - 0.15) / 2, D + 0.006);
      door.castShadow = false; g.add(door);
      box(0.012, 0.6, 0.016, brass, w - 0.06, 1.05, D + 0.022, g);
    }
    return g;
  }
  // north run (5 bays) against the north wall, front facing south
  {
    const types = ['hang', 'shelf', 'double', 'drawers', 'hang'], w = (C.x1 - C.x0) / types.length;
    types.forEach((t, i) => { const b = bay(t, w); b.position.copy(P(C.x0 + i * w, C.y1, 0)); put(b, 'closet_bay_n' + i); });
  }
  // west run (3 bronze-glass display bays), front facing east
  {
    const y0 = C.y0 + 0.05, y1 = C.y1 - D, types = ['shoes', 'bags', 'shoes'], w = (y1 - y0) / types.length;
    types.forEach((t, i) => { const b = bay(t, w); b.rotation.y = Math.PI / 2; b.position.copy(P(C.x0, y0 + i * w, 0)); put(b, 'closet_bay_w' + i); });
  }
  // fascia closing the joinery up to the ceiling
  {
    const f = planBoxes([[C.x0, C.y1 - D - 0.02, RH, C.x1, C.y1 - D, H], [C.x0 + D, C.y0, RH, C.x0 + D + 0.02, C.y1 - D, H]],
      new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.95, 0.945, 0.93, THREE.SRGBColorSpace), roughness: 0.92 }));
    put(f, 'closet_fascia');
  }
  // island: oak drawers both sides, white stone top, styled
  const IX = (C.x0 + D + C.x1) / 2 + 0.05, IY = (C.y0 + C.y1 - D) / 2 + 0.05;
  {
    const g = new THREE.Group(), w = 1.2, d = 0.6, h = 0.88;
    box(w - 0.06, 0.08, d - 0.08, dark, 0, 0.04, 0, g);
    box(w, h - 0.11, d, oak, 0, 0.08 + (h - 0.11) / 2, 0, g);
    for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) {
      box(w - 0.03, 0.006, 0.004, dark, 0, 0.08 + (k + 1) * (h - 0.11) / 3 - 0.003, sz * (d / 2 + 0.001), g);
      box(0.32, 0.012, 0.012, brass, 0, 0.08 + (k + 0.6) * (h - 0.11) / 3, sz * (d / 2 + 0.008), g);
    }
    box(w + 0.04, 0.03, d + 0.04, stone, 0, h - 0.015, 0, g);
    const tray = new THREE.Group();
    box(0.36, 0.01, 0.24, walnut, 0, 0.005, 0, tray);
    [[-0.1, 0.13, 0xc58b4a], [0, 0.1, 0xe7e2d8], [0.1, 0.16, 0x5a6a62]].forEach(([x, hh, col]) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, hh, 24), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.85 }));
      b.position.set(x, 0.01 + hh / 2, 0); tray.add(b);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 16), brass); cap.position.set(x, 0.01 + hh + 0.015, 0); tray.add(cap);
    });
    tray.position.set(-0.3, h, 0.05); g.add(tray);
    const scarf = rbox(0.3, 0.03, 0.22, 0.012, clothMats[5]); scarf.position.set(0.3, h + 0.015, -0.05); scarf.rotation.y = 0.2; g.add(scarf);
    const vase = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.05, 0.06], [0.03, 0.18], [0.016, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)), 32), ceramic);
    vase.position.set(0.08, h, 0.12); g.add(vase);
    for (let i = 0; i < 4; i++) {
      const a = rnd() * 6.28, c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(Math.cos(a) * 0.03, 0.38, Math.sin(a) * 0.03), new THREE.Vector3(Math.cos(a) * 0.1, 0.52, Math.sin(a) * 0.1));
      const st = new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.002, 5), driedMat); st.position.set(0.08, h, 0.12); g.add(st);
    }
    g.position.copy(P(IX, IY, 0));
    put(g, 'closet_island');
  }
  // lattice pendant over the island (same family as the bedroom bedside pendants)
  const closetGlow = new THREE.MeshStandardMaterial({ color: 0xfff4e2, emissive: new THREE.Color(1, 0.8, 0.55), emissiveIntensity: 2.5, roughness: 0.8 });
  let pendantL;
  {
    const p = new THREE.Group(), Rr = 0.22, Hd = 0.3, zB = 2.2;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(Rr, Rr, Hd, 64, 1, true), drumMat); drum.position.y = zB + Hd / 2;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(Rr, Rr, 0.006, 64), blackMetal); lid.position.y = zB + Hd;
    const diff = new THREE.Mesh(new THREE.CircleGeometry(Rr - 0.01, 48), closetGlow); diff.rotation.x = Math.PI / 2; diff.position.y = zB + 0.04;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, H - zB - Hd, 6), blackMetal); cord.position.y = (H + zB + Hd) / 2;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 32), blackMetal); can.position.y = H - 0.015;
    p.add(drum, lid, diff, cord, can); p.position.copy(P(IX, IY, 0)); put(p, 'closet_pendant'); diff.castShadow = false;
    pendantL = new THREE.PointLight(0xffcf96, 0, 3.5, 2); pendantL.position.copy(P(IX, IY, zB - 0.05)); lights.add(pendantL);
  }
  // velvet pouf and a full-length mirror by the toilet door
  {
    const pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.42, 48), velvet); pouf.position.copy(P(C.x1 - 0.35, C.y0 + 0.4, 0.21));
    put(pouf, 'closet_pouf');
  }
  const mirrors = [];
  function mirrorMesh(geo) {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xf2f2f0, metalness: 1, roughness: 0.03, envMapIntensity: 1 }));
    m.castShadow = false; mirrors.push(m); return m;
  }
  {
    const g = new THREE.Group(), w = 0.62, h = 1.9;
    box(w, h, 0.03, blackMetal, 0, 0, 0, g);
    const m = mirrorMesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04)); m.position.z = 0.016; g.add(m);
    g.position.copy(P(C.x1 - 0.02, C.y0 + 0.4, 0.12 + h / 2));     // clear of the toilet door g.rotation.y = -Math.PI / 2;
    g.userData.mirrorFor = 'mcloset';
    put(g, 'closet_mirror');
    // keep the pouf clear of the mirror
    groups.furniture.getObjectByName('closet_pouf').position.copy(P(C.x1 - 0.35, C.y1 - D - 0.4, 0.21));
  }
  // shadow gaps where walls meet the ceiling (closet: under the cove band; toilet: under the false ceiling)
  for (const [r, z] of [[C, H - 0.25], [T, H - 0.4]]) {
    const t = 0.012, z0 = z - 0.014;
    const g = planBoxes([[r.x0, r.y0, z0, r.x1, r.y0 + t, z], [r.x0, r.y1 - t, z0, r.x1, r.y1, z], [r.x0, r.y0, z0, r.x0 + t, r.y1, z], [r.x1 - t, r.y0, z0, r.x1, r.y1, z]], dark);
    g.castShadow = false; groups.furniture.add(g);
  }

  // ================================================================ MASTER TOILET
  const FC = H - 0.4;
  // floating fluted-oak vanity, white stone top, two vessel basins, brass wall spouts
  const VX0 = 23.2, VX1 = 24.8, VD = 0.5, VZ = 0.82;
  const basinsX = [23.6, 24.4];
  {
    const g = new THREE.Group(), w = VX1 - VX0;
    box(w, 0.48, VD - 0.03, oak, 0, VZ - 0.24, -(VD - 0.03) / 2, g);
    const flutes = [];
    for (let x = -w / 2 + 0.02; x <= w / 2 - 0.02; x += 0.028) { const c = new THREE.CylinderGeometry(0.013, 0.013, 0.46, 10); c.translate(x, VZ - 0.24, -VD + 0.03); flutes.push(c); }
    g.add(new THREE.Mesh(worldUV(mergeGeometries(flutes), 1), oak));
    box(w + 0.04, 0.03, VD + 0.02, stone, 0, VZ + 0.015, -(VD + 0.02) / 2, g);
    box(w - 0.1, 0.006, 0.012, LED, 0, VZ - 0.483, -VD + 0.06, g);                   // glow under the floating vanity
    const basinPts = [[0, 0], [0.12, 0], [0.19, 0.03], [0.205, 0.1], [0.2, 0.135], [0.19, 0.135], [0.185, 0.1], [0.12, 0.03], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x, y));
    for (const bx of basinsX) {
      const b = new THREE.Mesh(new THREE.LatheGeometry(basinPts, 64), ceramic); b.position.set(bx - (VX0 + VX1) / 2, VZ + 0.03, -0.26); g.add(b);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 16), brass); spout.rotation.x = Math.PI / 2; spout.position.set(bx - (VX0 + VX1) / 2, 1.06, -0.1); g.add(spout);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 20), brass); knob.rotation.x = Math.PI / 2; knob.position.set(bx - (VX0 + VX1) / 2, 0.97, -0.015); g.add(knob);
    }
    // styling: towels, soap, small trailing plant
    const towels = new THREE.Group();
    for (let k = 0; k < 3; k++) { const t = rbox(0.18, 0.04, 0.26, 0.015, k === 1 ? charcoal : linen); t.position.y = 0.02 + k * 0.04; towels.add(t); }
    towels.position.set(w / 2 - 0.12, VZ + 0.03, -0.25); g.add(towels);
    const soap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 24), new THREE.MeshStandardMaterial({ color: 0x2b2826, roughness: 0.3 }));
    soap.position.set(-0.06, VZ + 0.03 + 0.075, -0.3); g.add(soap);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 24), ceramic); pot.position.set(0.07, VZ + 0.08, -0.32); g.add(pot);
    for (let i = 0; i < 16; i++) {
      const a = rnd() * 6.28, len = 0.08 + rnd() * 0.18;
      const lf = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), leafMat); lf.scale.set(1, 0.8, 1);
      lf.position.set(0.07 + Math.cos(a) * (0.05 + len * 0.3), VZ + 0.14 - len * 0.6 * rnd(), -0.32 + Math.sin(a) * (0.05 + len * 0.3));
      lf.rotation.set(-1 + rnd(), a, 0); g.add(lf);
    }
    g.position.copy(P((VX0 + VX1) / 2, T.y1, 0)); g.rotation.y = Math.PI;     // built with -z away from the wall
    put(g, 'mtoilet_vanity_brochure');
  }
  // round mirrors with a warm halo behind them
  const halo = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(1.8), transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  for (const bx of basinsX) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.345, 64), halo); ring.position.z = -0.012; g.add(ring);
    const m = mirrorMesh(new THREE.CircleGeometry(0.3, 64)); g.add(m);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.02, 48), blackMetal); back.rotation.x = Math.PI / 2; back.position.z = -0.012; g.add(back);
    g.position.copy(P(bx, T.y1 - 0.035, 1.58)); g.rotation.y = 0;
    g.userData.mirrorFor = 'mtoilet';
    g.name = 'mtoilet_mirror'; groups.furniture.add(g);
  }
  const mirrorL = new THREE.PointLight(0xffcf96, 0, 2.6, 2); mirrorL.position.copy(P(24.0, T.y1 - 0.45, 1.55)); lights.add(mirrorL);
  // shower cubicle (brochure spec): fixed glass + sliding glass door, rain panel, thermostatic diverter with body jets,
  // charcoal tile tray with a brass linear drain, lit ledge
  const SX0 = 24.55, SY1 = 7.55;
  {
    const g = new THREE.Group(), tileM = material('tile_charcoal_wall');
    g.add(planBoxes([[SX0, T.y0, 0, T.x1, SY1, 0.016]], tileM));
    g.add(planBoxes([[SX0 + 0.15, T.y0 + 0.05, 0.016, T.x1 - 0.12, T.y0 + 0.09, 0.019]], brass));
    const glassList = [[SX0 - 0.005, T.y0, 0.016, SX0 + 0.005, SY1, 2.1],          // fixed side panel
      [25.15, SY1 - 0.005, 0.016, T.x1 - 0.02, SY1 + 0.005, 2.1],                    // fixed front panel
      [24.6, SY1 + 0.025, 0.016, 25.22, SY1 + 0.035, 2.08]];                         // sliding door, parked half open
    const gl = planBoxes(glassList, clearGlass); gl.castShadow = false; gl.renderOrder = 3; g.add(gl);
    g.add(planBoxes([
      [SX0 - 0.012, T.y0, 2.1, SX0 + 0.012, SY1 + 0.05, 2.13],                       // top rails
      [SX0 - 0.012, SY1 - 0.012, 2.1, T.x1, SY1 + 0.05, 2.13],
      [SX0 - 0.012, T.y0, 0.016, SX0 + 0.012, T.y0 + 0.02, 2.13],                     // wall channels / profiles
      [SX0 - 0.012, SY1 - 0.012, 0.016, SX0 + 0.012, SY1 + 0.012, 2.13],
      [T.x1 - 0.03, SY1 - 0.012, 0.016, T.x1 - 0.01, SY1 + 0.012, 2.13],
      [24.66, SY1 + 0.045, 0.85, 24.68, SY1 + 0.06, 1.45]], blackMetal));              // door pull
    // rain panel flush in the false ceiling
    g.add(planBoxes([[24.95, 6.7, FC - 0.012, 25.5, 7.25, FC]], blackMetal));
    // thermostatic diverter (3 controls) + body jets + hand shower on the east wall
    g.add(planBoxes([[T.x1 - 0.034, 7.27, 0.98, T.x1 - 0.02, 7.43, 1.22]], blackMetal));
    for (const z of [1.02, 1.1, 1.18]) g.add(planBoxes([[T.x1 - 0.06, 7.33, z - 0.015, T.x1 - 0.034, 7.37, z + 0.015]], brass));
    for (const z of [0.85, 1.15, 1.45]) {
      const j = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.015, 24), blackMetal);
      j.rotation.z = Math.PI / 2; j.position.copy(P(T.x1 - 0.028, 6.9, z)); g.add(j);
    }
    g.add(planBoxes([[T.x1 - 0.045, 6.6, 0.95, T.x1 - 0.02, 6.63, 1.65]], blackMetal));
    // ledges with LED, bottles
    g.add(planBoxes([[24.95, T.y0 + 0.02, 1.12, 25.65, T.y0 + 0.14, 1.14], [24.95, T.y0 + 0.02, 1.44, 25.65, T.y0 + 0.14, 1.46]], stone));
    g.add(planBoxes([[25.0, T.y0 + 0.11, 1.432, 25.6, T.y0 + 0.13, 1.438]], LED));
    [[25.12, 0x2b2826, 0.18], [25.24, 0xe8e3d9, 0.16], [25.36, 0x2b2826, 0.18]].forEach(([x, col, hh]) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, hh, 20), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 }));
      b.position.copy(P(x, T.y0 + 0.08, 1.14 + hh / 2)); g.add(b);
    });
    put(g, 'mtoilet_shower_brochure');
  }
  // brass towel rail with a draped towel on the west wall, beyond the door
  {
    const g = new THREE.Group(), ya = 8.1, yb = 8.62, x = T.x0 + 0.1, z = 1.15;
    g.add(planBoxes([[x - 0.01, ya, z - 0.01, x + 0.01, yb, z + 0.01], [T.x0, ya, z - 0.012, x, ya + 0.02, z + 0.012], [T.x0, yb - 0.02, z - 0.012, x, yb, z + 0.012]], brass));
    g.add(planBoxes([[x - 0.035, ya + 0.08, z - 0.55, x - 0.012, yb - 0.08, z + 0.02], [x + 0.012, ya + 0.08, z - 0.38, x + 0.035, yb - 0.08, z + 0.02]], linen));
    put(g, 'mtoilet_towel_brochure');
  }
  // bath mat in front of the vanity
  {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.012, 0.55), new THREE.MeshStandardMaterial({ color: 0x8e8b86, roughness: 1, normalMap: velvet.normalMap }));
    m.position.copy(P(24.0, T.y1 - VD - 0.42, 0.006)); m.castShadow = false; m.receiveShadow = true; m.name = 'mtoilet_mat'; groups.furniture.add(m);
  }
  // linear LED slot in the false ceiling over the vanity
  {
    const s = planBoxes([[VX0, T.y1 - 0.22, FC - 0.004, VX1, T.y1 - 0.2, FC]], LED); s.castShadow = false; groups.furniture.add(s);
  }

  // ---------------------------------------------------------------- mirrors: a one-off cube capture per room, taken on first visit
  const done = {}, rts = {};
  function refresh(roomId, renderer, scene, force) {
    if ((done[roomId] && !force) || (roomId !== 'mcloset' && roomId !== 'mtoilet')) return;
    done[roomId] = true;
    const owners = groups.furniture.children.filter((o) => o.userData.mirrorFor === roomId);
    if (!owners.length) return;
    const rt = rts[roomId] ||= new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cam = new THREE.CubeCamera(0.05, 30, rt);
    const r = roomId === 'mcloset' ? C : T;
    cam.position.copy(P((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 1.55));
    owners.forEach((o) => { o.visible = false; });
    cam.update(renderer, scene);
    owners.forEach((o) => { o.visible = true; o.traverse((m) => { if (mirrors.includes(m) && m.material.envMap !== rt.texture) { m.material.envMap = rt.texture; m.material.needsUpdate = true; } }); });
  }

  function setLevel(k) {           // windowless rooms: accents stay on by day
    const day = k < 0.5;
    pendantL.intensity = day ? 1.2 : 1.8;
    mirrorL.intensity = day ? 1.0 : 1.5;
    closetGlow.emissiveIntensity = day ? 2 : 3;
  }
  setLevel(0);
  return { lights, setLevel, refresh, mirrorRooms: ['mcloset', 'mtoilet'] };
}
