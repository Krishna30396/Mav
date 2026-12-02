// Kitchen block, after the brochure specs (p30) and the floor-plan colours (p27):
//  dry kitchen  - imported crema marble floor; Italian modular kitchen (Veneta Cucine style): matte greige handleless
//                 base units with bronze gola channels, walnut tall bank (integrated fridge, oven + combi tower, pantry),
//                 calacatta-look stone worktop and full splash, smoked-glass lit display uppers, island with waterfall
//                 end and seating overhang, linear bronze pendant, slim black-glass chimney over a brass-burner gas hob.
//  wet kitchen  - vitrified tile floor, glazed tile dado, black granite worktop, double-bowl sink, box chimney, steel rack.
//  utility      - matte vitrified floor, glazed tile to 3 ft, washing machine + dishwasher provision, utility sink,
//                 ceiling pulley drying rack under the window.
//  pooja        - white marble floor and backdrop, backlit teak jali, marble steps, brass lamps, bell, marigold garland, rangoli.
//  store        - steel shelving with provisions.
// Plan metres (x east, y north, z up). Everything sits in groups.furniture (hidden in "As handed over").

export function createRoomKitchen(ctx) {
  const { THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan, mats } = ctx;
  const R = (id) => { const r = plan.rooms.find((q) => q.id === id); if (!r) return null;
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  const K = R('kitchen'), W = R('wetk'), U = R('utility'), PJ = R('pooja'), ST = R('store');
  const lights = new THREE.Group();
  if (!K) return { lights, setLevel() {} };
  const H = plan.wall_height;

  let seed = 23;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shade = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = !m.material.isMeshBasicMaterial && !m.material.transparent; m.receiveShadow = true; } }); return o; };
  const rbox = (w, h, d, r, mat) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
  const cyl = (r0, r1, h, mat, seg = 24) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat);
  const lathe = (pts, mat, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);

  // ---------------------------------------------------------------- materials (brochure palette, see agent audit)
  const { walnut, linen, blackMetal, brass, ceramic, leafMat, drumMat } = mats;
  const srgb = (hex) => new THREE.Color(hex);
  const greige = new THREE.MeshStandardMaterial({ color: srgb('#e3dccf'), roughness: 0.6 });         // matte lacquer base fronts
  const upperWhite = new THREE.MeshStandardMaterial({ color: srgb('#f1ede6'), roughness: 0.55 });
  const slate = new THREE.MeshStandardMaterial({ color: srgb('#77726c'), roughness: 0.6 });           // wet-kitchen fronts
  const tallWood = material('teak');                                                                // walnut veneer tall bank
  const carcass = new THREE.MeshStandardMaterial({ color: 0x24211e, roughness: 0.85 });
  const bronze = new THREE.MeshStandardMaterial({ color: srgb('#b0784f'), roughness: 0.32, metalness: 1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9c9c7, roughness: 0.28, metalness: 1 });
  const brushed = new THREE.MeshStandardMaterial({ color: 0xb9b9b6, roughness: 0.42, metalness: 1 });
  const blackGlass = new THREE.MeshStandardMaterial({ color: 0x0f0f10, roughness: 0.05, metalness: 0.1 });
  const castIron = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.7, metalness: 0.4 });
  const slab = material('slab_calacatta').clone();             // p27 draws the dry-kitchen counters + island in veined grey stone
  slab.color = new THREE.Color(0.16, 0.16, 0.17); slab.roughness = 0.16;
  const granite = material('granite_black').clone();          // charcoal granite with a slight sheen (p27 dark-grey counters)
  granite.color.setRGB(0.075, 0.075, 0.08); granite.roughness = 0.32;
  const basin = new THREE.MeshStandardMaterial({ color: 0xd6d6d2, roughness: 0.3, metalness: 0.65 });
  const paint = material('wall_paint');
  const pujaMarble = material('floor_marble_pooja');
  const smoked = new THREE.MeshPhysicalMaterial({ color: 0x5d5248, roughness: 0.05, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide });
  const LED = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(2.4) });
  const LEDsoft = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(1.4) });
  const display = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.25).multiplyScalar(1.6) });
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.22).multiplyScalar(3) });
  const boucle = new THREE.MeshStandardMaterial({ color: srgb('#ddd6ca'), roughness: 0.97, normalMap: material('suede_brown').normalMap, normalScale: new THREE.Vector2(0.6, 0.6) });
  const plastic = (hex, r = 0.4) => new THREE.MeshStandardMaterial({ color: srgb(hex), roughness: r });
  const glassClear = new THREE.MeshPhysicalMaterial({ color: 0xf2f6f4, roughness: 0.03, transparent: true, opacity: 0.25, depthWrite: false });

  // ---------------------------------------------------------------- builders
  // one "unit" = one child of groups.furniture (walk collision reads each child's bounding box)
  function unit(name) {
    const lists = new Map(), g = new THREE.Group(); g.name = name;
    return {
      g,
      box(mat, x0, y0, z0, x1, y1, z1) {
        if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0]; if (z1 < z0) [z0, z1] = [z1, z0];
        if (!lists.has(mat)) lists.set(mat, []);
        lists.get(mat).push(planBox(x0, y0, z0, x1, y1, z1).toNonIndexed());
      },
      add(o) { g.add(o); return o; },
      done() {
        for (const [mat, list] of lists) g.add(new THREE.Mesh(worldUV(mergeGeometries(list), mat.userData?.scale ?? 1), mat));
        groups.furniture.add(shade(g)); return g;
      },
    };
  }
  // a wall frame: s runs along the wall, t is the distance out from the wall face, z is up
  function frame(axis, wall, dir) {
    return {
      b: (u, mat, s0, s1, t0, t1, z0, z1) => axis === 'x'
        ? u.box(mat, s0, wall + dir * t0, z0, s1, wall + dir * t1, z1)
        : u.box(mat, wall + dir * t0, s0, z0, wall + dir * t1, s1, z1),
      p: (s, t, z) => axis === 'x' ? P(s, wall + dir * t, z) : P(wall + dir * t, s, z),
      // local +z of a group points out of the wall into the room, local +x runs along +s
      rot: axis === 'x' ? (dir < 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2),
      flip: axis === 'x' ? (dir < 0 ? 1 : -1) : (dir > 0 ? -1 : 1),       // local x = flip * s
    };
  }
  const place = (u, F, o, s, t, z, rotExtra = 0) => { o.position.copy(F.p(s, t, z)); o.rotation.y = F.rot + rotExtra; u.add(o); return o; };

  const D = 0.6, ZC = 0.86, ZT = 0.9, GAP = 0.0015;
  function gola(u, F, s0, s1, z) {                                   // recessed handle channel
    F.b(u, bronze, s0, s1, D - 0.05, D - 0.046, z, z + 0.055);
    F.b(u, bronze, s0, s1, D - 0.05, D - 0.004, z, z + 0.004);
  }
  /** base run: bays = [[s0, s1, 'drawers'|'doors'|'door'|'washer'|'dw'|'open']], sink = { c, w, zb, double }, hob = s centre */
  function baseRun(u, F, a0, a1, o) {
    const front = o.front, top = o.top, gm = o.golaMat;
    const sink = o.sink;
    const h0 = sink ? sink.c - sink.w / 2 : 0, h1 = sink ? sink.c + sink.w / 2 : 0, zb = sink?.zb ?? 0.68;
    for (const [s0, s1, type] of o.bays) {
      if (type === 'washer' || type === 'dw') continue;
      if (sink && s0 < h1 && s1 > h0) {                                 // carcass dropped under the bowl
        F.b(u, carcass, s0, s1, 0, D - 0.02, 0.1, zb - 0.01);
        F.b(u, carcass, s0, Math.max(s0, h0), 0, D - 0.02, zb - 0.01, ZC); F.b(u, carcass, Math.min(s1, h1), s1, 0, D - 0.02, zb - 0.01, ZC);
      } else F.b(u, carcass, s0, s1, 0, D - 0.02, 0.1, ZC);
      F.b(u, carcass, s0, s1, 0, D - 0.065, 0, 0.1);                   // recessed plinth
      F.b(u, LEDsoft, s0 + 0.02, s1 - 0.02, D - 0.075, D - 0.064, 0.006, 0.013);   // toe-kick glow
      if (type === 'open') continue;
      gola(u, F, s0, s1, 0.8);
      if (type === 'drawers') {
        F.b(u, front, s0 + GAP, s1 - GAP, D - 0.02, D, 0.512, 0.798);
        F.b(u, front, s0 + GAP, s1 - GAP, D - 0.02, D, 0.1, 0.468);
        F.b(u, bronze, s0, s1, D - 0.05, D - 0.046, 0.47, 0.51); F.b(u, bronze, s0, s1, D - 0.05, D - 0.004, 0.47, 0.474);
      } else if (type === 'doors') {
        const m = (s0 + s1) / 2;
        F.b(u, front, s0 + GAP, m - GAP, D - 0.02, D, 0.1, 0.798); F.b(u, front, m + GAP, s1 - GAP, D - 0.02, D, 0.1, 0.798);
      } else F.b(u, front, s0 + GAP, s1 - GAP, D - 0.02, D, 0.1, 0.798);
    }
    if (gm) { /* steel gola variant */ }
    // worktop (40 mm) with an under-mount bowl
    const T1 = D + 0.02;
    if (sink) {
      const t0 = 0.1, t1 = 0.52;
      F.b(u, top, a0, h0, 0, T1, ZC, ZT); F.b(u, top, h1, a1, 0, T1, ZC, ZT);
      F.b(u, top, h0, h1, 0, t0, ZC, ZT); F.b(u, top, h0, h1, t1, T1, ZC, ZT);
      const bowls = sink.double ? [[h0, sink.c - 0.01], [sink.c + 0.01, h1]] : [[h0, h1]];
      for (const [b0, b1] of bowls) {
        F.b(u, basin, b0, b1, t0, t1, zb - 0.004, zb);
        F.b(u, basin, b0, b0 + 0.003, t0, t1, zb, ZC); F.b(u, basin, b1 - 0.003, b1, t0, t1, zb, ZC);
        F.b(u, basin, b0, b1, t0, t0 + 0.003, zb, ZC); F.b(u, basin, b0, b1, t1 - 0.003, t1, zb, ZC);
        const drain = cyl(0.035, 0.035, 0.004, castIron); place(u, F, drain, (b0 + b1) / 2, 0.36, zb + 0.002);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.004, 8, 32), steel); ring.rotation.x = Math.PI / 2; place(u, F, ring, (b0 + b1) / 2, 0.36, zb + 0.004);
      }
      if (sink.double) F.b(u, top, sink.c - 0.01, sink.c + 0.01, t0, t1, ZC, ZT);
    } else F.b(u, top, a0, a1, 0, T1, ZC, ZT);
    for (const [s0, s1, type] of o.bays) {
      if (type === 'washer') washer(u, F, s0, s1);
      if (type === 'dw') dishwasher(u, F, s0, s1);
    }
  }
  /** wall units: solid fronts, or 'glass' = smoked glass, lit shelves inside. Soffit closes the gap to the ceiling. */
  function uppers(u, F, a0, a1, o) {
    const z0 = o.z0 ?? 1.5, z1 = o.z1 ?? 2.4, d = 0.35, n = Math.max(1, Math.round((a1 - a0) / (o.bay ?? 0.6)));
    const w = (a1 - a0) / n;
    for (let i = 0; i < n; i++) {
      const s0 = a0 + i * w, s1 = s0 + w;
      if (o.glass) {
        const inner = o.inner ?? walnut;
        F.b(u, inner, s0, s1, 0, 0.018, z0, z1);                          // back
        F.b(u, inner, s0, s0 + 0.018, 0, d - 0.02, z0, z1); F.b(u, inner, s1 - 0.018, s1, 0, d - 0.02, z0, z1);
        F.b(u, inner, s0, s1, 0, d - 0.02, z0, z0 + 0.018); F.b(u, inner, s0, s1, 0, d - 0.02, z1 - 0.018, z1);
        const shelves = [z0 + (z1 - z0) / 3, z0 + (2 * (z1 - z0)) / 3];
        for (const zs of [...shelves, z1 - 0.018]) {
          if (zs < z1 - 0.02) F.b(u, inner, s0 + 0.018, s1 - 0.018, 0.018, d - 0.03, zs - 0.009, zs + 0.009);
          F.b(u, LED, s0 + 0.03, s1 - 0.03, d - 0.07, d - 0.06, zs - 0.0125, zs - 0.009);
        }
        // bronze frame + smoked glass door
        const fz0 = z0 - 0.02, fz1 = z1 - 0.002, fw = 0.022;
        F.b(u, bronze, s0 + GAP, s1 - GAP, d - 0.02, d, fz0, fz0 + fw); F.b(u, bronze, s0 + GAP, s1 - GAP, d - 0.02, d, fz1 - fw, fz1);
        F.b(u, bronze, s0 + GAP, s0 + GAP + fw, d - 0.02, d, fz0, fz1); F.b(u, bronze, s1 - GAP - fw, s1 - GAP, d - 0.02, d, fz0, fz1);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * fw - 0.004, fz1 - fz0 - 2 * fw), smoked);
        place(u, F, pane, (s0 + s1) / 2, d - 0.01, (fz0 + fz1) / 2);
        // crockery on the shelves
        crockery(u, F, s0 + 0.05, s1 - 0.05, z0 + 0.018, i);
        crockery(u, F, s0 + 0.05, s1 - 0.05, shelves[0] + 0.009, i + 1);
        crockery(u, F, s0 + 0.05, s1 - 0.05, shelves[1] + 0.009, i + 2);
      } else {
        F.b(u, carcass, s0, s1, 0, d - 0.02, z0, z1);
        F.b(u, o.front ?? upperWhite, s0 + GAP, s1 - GAP, d - 0.02, d, z0 - 0.02, z1 - 0.002);
      }
    }
    F.b(u, LED, a0 + 0.03, a1 - 0.03, d - 0.06, d - 0.045, z0 - 0.004, z0);     // under-cabinet strip
    if (o.soffit !== false) F.b(u, paint, a0, a1, 0, d, z1, H);
    if (o.wash) splashWash(u, F, a0, a1, z0);
  }
  // the under-cabinet strip's light on the splash: additive vertical gradient
  const washTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const washMat = new THREE.MeshBasicMaterial({ map: washTex, color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(0.32), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const washMats = [washMat];
  function splashWash(u, F, a0, a1, z0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(a1 - a0 - 0.06, z0 - ZT), washMat);
    place(u, F, m, (a0 + a1) / 2, 0.016, (z0 + ZT) / 2); m.renderOrder = 2;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(a1 - a0 - 0.06, 0.35), washMat);     // pool of light on the worktop
    top.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(top); top.position.z = 0.19; place(u, F, g, (a0 + a1) / 2, 0, ZT + 0.002);
  }
  /** tall bank: list of [s0, s1, 'fridge'|'oven'|'pantry'] */
  function talls(u, F, list) {
    const z1 = 2.4;
    for (const [s0, s1, type] of list) {
      F.b(u, carcass, s0, s1, 0, D - 0.02, 0.1, z1);
      F.b(u, carcass, s0, s1, 0, D - 0.065, 0, 0.1);
      F.b(u, paint, s0, s1, 0, D, z1, H);
      const fr = (a, b, z0, zz1, mat = tallWood) => F.b(u, mat, a + GAP, b - GAP, D - 0.02, D, z0, zz1);
      const vgola = (s) => { F.b(u, bronze, s - 0.014, s + 0.014, D - 0.05, D - 0.046, 0.1, z1); };
      if (type === 'fridge') {
        const m = (s0 + s1) / 2;
        fr(s0, m - 0.012, 0.1, z1 - 0.002); fr(m + 0.012, s1, 0.1, z1 - 0.002); vgola(m);
      } else if (type === 'pantry') {
        fr(s0 + 0.03, s1, 0.1, z1 - 0.002); vgola(s0 + 0.014);
      } else if (type === 'oven') {
        fr(s0, s1, 0.1, 0.468); fr(s0, s1, 0.512, 0.818);
        F.b(u, bronze, s0, s1, D - 0.05, D - 0.004, 0.47, 0.474);
        // built-in oven
        F.b(u, castIron, s0 + 0.004, s1 - 0.004, D - 0.024, D - 0.004, 0.83, 1.44);
        F.b(u, blackGlass, s0 + 0.012, s1 - 0.012, D - 0.004, D, 0.84, 1.43);
        F.b(u, bronze, s0 + 0.08, s1 - 0.08, D + 0.025, D + 0.038, 1.34, 1.352);
        for (const s of [s0 + 0.09, s1 - 0.09]) F.b(u, bronze, s - 0.006, s + 0.006, D, D + 0.025, 1.34, 1.352);
        F.b(u, display, (s0 + s1) / 2 - 0.05, (s0 + s1) / 2 + 0.05, D + 0.0005, D + 0.001, 1.395, 1.41);
        // combi microwave
        F.b(u, castIron, s0 + 0.004, s1 - 0.004, D - 0.024, D - 0.004, 1.46, 1.92);
        F.b(u, blackGlass, s0 + 0.012, s1 - 0.012, D - 0.004, D, 1.47, 1.91);
        F.b(u, bronze, s0 + 0.08, s1 - 0.08, D + 0.025, D + 0.038, 1.47 + 0.04, 1.47 + 0.052);
        for (const s of [s0 + 0.09, s1 - 0.09]) F.b(u, bronze, s - 0.006, s + 0.006, D, D + 0.025, 1.51, 1.522);
        F.b(u, display, (s0 + s1) / 2 - 0.04, (s0 + s1) / 2 + 0.04, D + 0.0005, D + 0.001, 1.87, 1.885);
        fr(s0, s1, 1.94, z1 - 0.002);
      }
    }
  }
  function crockery(u, F, s0, s1, z, k) {
    const kind = k % 3;
    if (kind === 0) {                                              // stacked plates
      for (let s = s0 + 0.1; s < s1 - 0.05; s += 0.24) for (let j = 0; j < 6; j++) {
        const p = cyl(0.11, 0.09, 0.012, ceramic, 32); place(u, F, p, s, 0.17, z + 0.006 + j * 0.014);
      }
    } else if (kind === 1) {                                       // cups and bowls
      for (let s = s0 + 0.05; s < s1 - 0.03; s += 0.1) {
        const c = lathe([[0, 0], [0.035, 0], [0.04, 0.08], [0.037, 0.08], [0.032, 0.004], [0, 0.004]], [ceramic, ceramic, plastic('#3d3a36', 0.3), plastic('#b9a48a', 0.35), plastic('#8a9a8c', 0.35)][(rnd() * 5) | 0]);
        c.scale.setScalar(0.85 + rnd() * 0.35); place(u, F, c, s, 0.12 + rnd() * 0.12, z);
      }
    } else {                                                       // glassware + a jar
      for (let s = s0 + 0.04; s < s1 - 0.03; s += 0.075) {
        const g = cyl(0.03, 0.026, 0.13, glassClear, 20); place(u, F, g, s, 0.15, z + 0.065);
      }
    }
  }
  function tap(u, F, s, t, mat = bronze, reach = 0.22) {
    const g = new THREE.Group();
    const base = cyl(0.026, 0.028, 0.05, mat); base.position.y = 0.025; g.add(base);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.04, 0), new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(0, 0.4, reach * 0.3),
      new THREE.Vector3(0, 0.38, reach * 0.8), new THREE.Vector3(0, 0.3, reach)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.012, 12), mat));
    const head = cyl(0.016, 0.014, 0.05, mat); head.position.set(0, 0.28, reach); g.add(head);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.08), mat); lever.position.set(0.035, 0.12, -0.02); lever.rotation.x = 0.3; g.add(lever);
    return place(u, F, g, s, t, ZT);
  }
  function roTap(u, F, s, t) {                                     // RO purifier dispenser (brochure: RO provision)
    const g = new THREE.Group();
    const stem = cyl(0.01, 0.012, 0.26, steel); stem.position.y = 0.13; g.add(stem);
    const arm = cyl(0.008, 0.008, 0.12, steel); arm.rotation.x = Math.PI / 2; arm.position.set(0, 0.26, 0.06); g.add(arm);
    const nib = cyl(0.008, 0.006, 0.03, steel); nib.position.set(0, 0.245, 0.12); g.add(nib);
    const knob = cyl(0.014, 0.014, 0.018, plastic('#2c6fa8', 0.3)); knob.position.set(0, 0.27, 0); g.add(knob);
    return place(u, F, g, s, t, ZT);
  }
  // gas hob, black glass with brass burners and cast-iron pan supports, knobs on the front of the glass
  function hob(u, F, s, t, w = 0.86, burners = [[-0.22, -0.1, 1], [0.22, -0.1, 1], [-0.22, 0.12, 0.85], [0.22, 0.12, 1.15]], glass = true) {
    const g = new THREE.Group(), d = 0.5;
    if (glass) { const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.008, d), blackGlass); plate.position.y = 0.004; g.add(plate); }
    else { const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), brushed); plate.position.y = 0.006; g.add(plate); }
    for (const [x, z, k] of burners) {
      const r = 0.04 * k;
      const b = cyl(r, r * 1.05, 0.016, brass, 32); b.position.set(x, 0.016, z); g.add(b);
      const cap = cyl(r * 0.7, r * 0.7, 0.008, castIron, 24); cap.position.set(x, 0.028, z); g.add(cap);
      const S = 0.12 * Math.max(1, k);
      for (const [dx, dz, lx, lz] of [[0, -S, 2 * S, 0.012], [0, S, 2 * S, 0.012], [-S, 0, 0.012, 2 * S], [S, 0, 0.012, 2 * S]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.014, lz), castIron); bar.position.set(x + dx, 0.035, z + dz); g.add(bar);
      }
      for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, S - r - 0.01), castIron);
        f.position.set(x + Math.sin(a) * (S + r) / 2, 0.036, z + Math.cos(a) * (S + r) / 2); f.rotation.y = a; g.add(f);
      }
    }
    for (let i = 0; i < burners.length; i++) {
      const kx = -w / 2 + 0.12 + (i * (w - 0.24)) / Math.max(1, burners.length - 1);
      const knob = cyl(0.022, 0.024, 0.024, glass ? bronze : castIron, 24); knob.position.set(kx, 0.02, d / 2 - 0.04); g.add(knob);
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.016), castIron); mark.position.set(kx, 0.033, d / 2 - 0.045); g.add(mark);
    }
    return place(u, F, g, s, t, ZT);
  }
  function pressureCooker() {
    const g = new THREE.Group();
    const body = lathe([[0, 0], [0.1, 0], [0.11, 0.02], [0.11, 0.15], [0.105, 0.16], [0, 0.16]], steel); g.add(body);
    const lid = lathe([[0, 0.16], [0.095, 0.16], [0.09, 0.175], [0.03, 0.19], [0, 0.19]], steel); g.add(lid);
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.035), castIron); h1.position.set(0.2, 0.17, 0); g.add(h1);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.03), castIron); h2.position.set(0.18, 0.195, 0); g.add(h2);
    const w = cyl(0.012, 0.016, 0.04, castIron, 12); w.position.y = 0.21; g.add(w);
    return g;
  }
  function kadai() {
    const g = new THREE.Group();
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 16, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), castIron);
    bowl.material = castIron; bowl.position.y = 0.15; g.add(bowl);
    const inner = bowl.clone(); inner.scale.setScalar(0.985); inner.material = new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.55, metalness: 0.5, side: THREE.BackSide }); g.add(inner);
    for (const sx of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 8, 20, Math.PI), castIron);
      h.position.set(sx * 0.155, 0.105, 0); h.rotation.set(0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, -Math.PI / 2); g.add(h);
    }
    return g;
  }
  function bottle(hex, h = 0.26, r = 0.032) {
    const m = plastic(hex, 0.15);
    const g = new THREE.Group();
    g.add(lathe([[0, 0], [r, 0], [r, h * 0.7], [r * 0.4, h * 0.85], [r * 0.35, h], [0, h]], m, 24));
    const cap = cyl(r * 0.38, r * 0.38, 0.02, castIron, 12); cap.position.y = h + 0.01; g.add(cap);
    return g;
  }
  function plant(r = 0.07, n = 18) {
    const g = new THREE.Group();
    const pot = lathe([[0, 0], [r * 0.8, 0], [r, r * 1.5], [r * 0.95, r * 1.5], [0, r * 1.45]], ceramic); g.add(pot);
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, rr = rnd() * r * 0.9, l = new THREE.Mesh(new THREE.CircleGeometry(0.022, 8), leafMat);
      l.scale.set(0.6, 1.4, 1); l.position.set(Math.cos(a) * rr, r * 1.5 + 0.02 + rnd() * 0.1, Math.sin(a) * rr); l.rotation.set(rnd() - 0.5, a, rnd() - 0.5); g.add(l);
    }
    return g;
  }
  function dabba(hex, r, h) {                                      // steel storage tin
    const g = new THREE.Group();
    const b = cyl(r, r, h, hex ? plastic(hex, 0.3) : steel, 28); b.position.y = h / 2; g.add(b);
    const lid = cyl(r * 1.02, r * 1.02, 0.012, steel, 28); lid.position.y = h + 0.006; g.add(lid);
    const knob = cyl(r * 0.2, r * 0.2, 0.012, steel, 12); knob.position.y = h + 0.018; g.add(knob);
    return g;
  }
  function washer(u, F, s0, s1) {
    const white = plastic('#f1f0ec', 0.35);
    F.b(u, white, s0 + 0.004, s1 - 0.004, 0.03, D - 0.005, 0.0, 0.85);
    F.b(u, plastic('#d9d8d4', 0.4), s0 + 0.004, s1 - 0.004, D - 0.006, D, 0.74, 0.85);          // control strip
    F.b(u, display, s0 + 0.32, s1 - 0.12, D, D + 0.001, 0.785, 0.805);
    const c = (s0 + s1) / 2;
    const g = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 16, 48), steel); g.add(rim);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.155, 48), new THREE.MeshPhysicalMaterial({ color: 0x223040, roughness: 0.05, transparent: true, opacity: 0.75 })); glass.position.z = 0.005; g.add(glass);
    const drum = new THREE.Mesh(new THREE.CircleGeometry(0.15, 48), brushed); drum.position.z = -0.04; g.add(drum);
    place(u, F, g, c, D + 0.004, 0.4);
    const dial = cyl(0.03, 0.03, 0.02, steel, 24); dial.rotation.x = Math.PI / 2; place(u, F, dial, s0 + 0.15, D + 0.01, 0.795);
    F.b(u, plastic('#cfcdc8', 0.4), s0 + 0.03, s0 + 0.2, D, D + 0.003, 0.69, 0.72);                   // detergent drawer
  }
  function dishwasher(u, F, s0, s1) {
    F.b(u, carcass, s0, s1, 0, D - 0.02, 0.0, ZC);
    F.b(u, brushed, s0 + 0.004, s1 - 0.004, D - 0.02, D, 0.1, 0.79);
    F.b(u, castIron, s0 + 0.004, s1 - 0.004, D - 0.02, D, 0.79, 0.84);
    F.b(u, display, s1 - 0.16, s1 - 0.06, D, D + 0.001, 0.805, 0.82);
    F.b(u, steel, s0 + 0.08, s1 - 0.08, D + 0.02, D + 0.032, 0.72, 0.732);
    for (const s of [s0 + 0.09, s1 - 0.09]) F.b(u, steel, s - 0.006, s + 0.006, D, D + 0.02, 0.72, 0.732);
    F.b(u, carcass, s0, s1, 0, D - 0.065, 0, 0.1);
  }

  // ================================================================ DRY KITCHEN
  const KW = K.x0, KE = K.x1 - 0.01, KN = K.y1 - 0.01, KS = K.y0;
  // west run: breakfast / coffee station under lit smoked-glass display uppers
  {
    const u = unit('kitchen_west_brochure'), F = frame('y', KW, 1), a0 = 12.6, a1 = KN;
    baseRun(u, F, a0, a1, { front: greige, top: slab,
      bays: [[a0, a0 + 0.6, 'drawers'], [a0 + 0.6, a0 + 1.5, 'doors'], [a0 + 1.5, a0 + 2.05, 'drawers'], [a0 + 2.05, a1, 'door']] });
    F.b(u, slab, a0, a1, 0, 0.014, ZT, 1.5);                         // full stone splash
    uppers(u, F, a0, a1 - 0.6, { glass: true, bay: 0.68, wash: true });
    uppers(u, F, a1 - 0.6, a1, { wash: false });
    // coffee machine, grinder, cups, canisters, toaster, a herb pot
    const cm = new THREE.Group();
    const body = rbox(0.24, 0.36, 0.38, 0.02, brushed); body.position.y = 0.18; cm.add(body);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.005), blackGlass); face.position.set(0, 0.28, 0.191); cm.add(face);
    const drip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.12), castIron); drip.position.set(0, 0.01, 0.17); cm.add(drip);
    const spout = cyl(0.012, 0.012, 0.05, steel); spout.position.set(0, 0.17, 0.17); cm.add(spout);
    const cup = lathe([[0, 0], [0.03, 0], [0.034, 0.06], [0.031, 0.06], [0.027, 0.004], [0, 0.004]], ceramic); cup.position.set(0, 0.02, 0.17); cm.add(cup);
    place(u, F, cm, a0 + 0.55, 0.22, ZT);
    const gr = new THREE.Group();
    const gb = rbox(0.13, 0.2, 0.16, 0.02, castIron); gb.position.y = 0.1; gr.add(gb);
    const hop = cyl(0.06, 0.04, 0.12, glassClear, 24); hop.position.y = 0.26; gr.add(hop);
    const beans = cyl(0.045, 0.04, 0.05, plastic('#3a2416', 0.8), 20); beans.position.y = 0.225; gr.add(beans);
    place(u, F, gr, a0 + 0.85, 0.2, ZT);
    for (const [k, hex] of [[0, null], [1, null], [2, '#c9b9a3']]) place(u, F, dabba(hex, 0.05, 0.14 + k * 0.03), a0 + 1.2 + k * 0.13, 0.12, ZT);
    const toaster = rbox(0.28, 0.19, 0.16, 0.03, plastic('#e9e4da', 0.3)); toaster.position.y = 0.095;
    const tg = new THREE.Group(); tg.add(toaster); place(u, F, tg, a0 + 1.85, 0.16, ZT);
    place(u, F, plant(0.07), a1 - 0.3, 0.2, ZT);
    u.done();
  }
  // north run: hob under a slim black-glass chimney, open walnut shelves either side
  const HOB_S = 22.25;
  {
    const u = unit('kitchen_hob_brochure'), F = frame('x', KN, -1), a0 = 21.45, a1 = KE - 0.6;
    baseRun(u, F, a0, a1, { front: greige, top: slab, bays: [[a0, HOB_S - 0.45, 'drawers'], [HOB_S - 0.45, HOB_S + 0.45, 'drawers'], [HOB_S + 0.45, a1, 'drawers']] });
    F.b(u, slab, a0, a1, 0, 0.014, ZT, H);                          // stone runs up to the ceiling behind the chimney
    hob(u, F, HOB_S, 0.3);
    place(u, F, pressureCooker(), HOB_S - 0.22, 0.4 - 0.1, ZT + 0.04);
    place(u, F, kadai(), HOB_S + 0.22, 0.42, ZT + 0.043);
    // chimney
    const g = new THREE.Group(), cw = 0.9;
    const body = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.07, 0.48), castIron); body.position.set(0, 1.66, 0.24); g.add(body);
    for (const x of [-0.25, 0.25]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), LED); l.rotation.x = Math.PI / 2; l.position.set(x, 1.624, 0.36); g.add(l); }
    const gl = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.55, 0.01), blackGlass); gl.position.set(0, 1.9, 0.27); gl.rotation.x = -0.88; g.add(gl);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.012, 0.012), bronze); trim.position.set(0, 1.7, 0.48); g.add(trim);
    const flue = new THREE.Mesh(new THREE.BoxGeometry(0.34, H - 2.1, 0.24), castIron); flue.position.set(0, (H + 2.1) / 2, 0.13); g.add(flue);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.006, 0.006), bronze); b.position.set(x, 1.69, 0.488); g.add(b); }
    place(u, F, g, HOB_S, 0, 0);
    // open walnut shelves with jars + a bronze utensil rail
    for (const [s0, s1] of [[a0 + 0.02, HOB_S - 0.5], [HOB_S + 0.5, a1 - 0.02]]) {
      for (const z of [1.6, 1.95]) {
        F.b(u, walnut, s0, s1, 0, 0.24, z, z + 0.03);
        F.b(u, LED, s0 + 0.02, s1 - 0.02, 0.2, 0.21, z - 0.004, z);
        for (let s = s0 + 0.06; s < s1 - 0.04; s += 0.1) {
          const j = new THREE.Group(); const glass = cyl(0.038, 0.038, 0.12, glassClear, 20); glass.position.y = 0.06; j.add(glass);
          const fill = cyl(0.034, 0.034, 0.06 + rnd() * 0.05, plastic(['#c58b3c', '#8e3b1f', '#e6d8b0', '#6b4a2a', '#d9a23a'][(rnd() * 5) | 0], 0.8), 20); fill.position.y = 0.035; j.add(fill);
          const lid = cyl(0.039, 0.039, 0.015, walnut, 20); lid.position.y = 0.127; j.add(lid);
          place(u, F, j, s, 0.12, z + 0.03);
        }
      }
    }
    F.b(u, bronze, a0 + 0.05, HOB_S - 0.5, 0.02, 0.03, 1.22, 1.232);
    for (let k = 0; k < 4; k++) {                                     // hanging ladles
      const s = a0 + 0.12 + k * 0.13;
      const h = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.26, 0.004), k % 2 ? walnut : steel); stem.position.y = -0.13; h.add(stem);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 8, 0, 6.28, Math.PI / 2, Math.PI / 2), k % 2 ? walnut : steel); head.position.y = -0.27; h.add(head);
      place(u, F, h, s, 0.04, 1.226);
    }
    u.done();
  }
  // east wall: walnut tall bank (fridge, oven tower, pantry) + sink run under handleless uppers
  {
    const u = unit('kitchen_tall_brochure'), F = frame('y', KE, -1);
    talls(u, F, [[13.2, 14.1, 'fridge'], [14.1, 14.7, 'oven'], [14.7, KN, 'pantry']]);
    u.done();
  }
  const SINK_S = 12.25;
  {
    const u = unit('kitchen_sink_brochure'), F = frame('y', KE, -1), a0 = KS + 0.1, a1 = 13.2;
    baseRun(u, F, a0, a1, { front: greige, top: slab, sink: { c: SINK_S, w: 0.76 },
      bays: [[a0, a0 + 0.6, 'drawers'], [a0 + 0.6, a0 + 1.6, 'doors'], [a0 + 1.6, a1, 'drawers']] });
    F.b(u, slab, a0, a1, 0, 0.014, ZT, 1.5);
    uppers(u, F, a0, a1, { wash: true, bay: 0.55 });
    tap(u, F, SINK_S, 0.06);
    roTap(u, F, SINK_S - 0.5, 0.06);
    // spice niche in the splash, knife bar, dish rack, soap, board
    F.b(u, carcass, 12.8, 13.15, 0.0, 0.016, 1.12, 1.36);
    F.b(u, bronze, 12.8, 13.15, 0.016, 0.03, 1.12, 1.128); F.b(u, bronze, 12.8, 13.15, 0.016, 0.03, 1.352, 1.36);
    for (let k = 0; k < 4; k++) {
      const j = cyl(0.026, 0.026, 0.09, glassClear, 16); const f = cyl(0.023, 0.023, 0.05, plastic(['#b5371c', '#d9a23a', '#6b8a3a', '#7a4a2a'][k], 0.8), 16);
      const g = new THREE.Group(); j.position.y = 0.045; f.position.y = 0.025; g.add(j, f); place(u, F, g, 12.85 + k * 0.08, 0.05, 1.128);
    }
    F.b(u, castIron, 12.4, 12.75, 0.014, 0.024, 1.2, 1.235);
    for (let k = 0; k < 4; k++) {
      const s = 12.45 + k * 0.08, kn = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03 - k * 0.004, 0.18 - k * 0.02, 0.002), steel); blade.position.y = 0.0; kn.add(blade);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.1, 0.016), walnut); handle.position.y = 0.13 - k * 0.01; kn.add(handle);
      place(u, F, kn, s, 0.03, 1.15);
    }
    const board = rbox(0.42, 0.02, 0.3, 0.01, walnut); const bg = new THREE.Group(); board.position.y = 0.01; bg.add(board);
    const veg = [[0.06, '#c0392b'], [0.05, '#e67e22'], [0.045, '#2f6b2a']];
    veg.forEach(([r, hex], i) => { const v = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12), plastic(hex, 0.35)); v.position.set(-0.1 + i * 0.1, 0.02 + r * 0.9, 0.02 * i); bg.add(v); });
    place(u, F, bg, 12.85, 0.3, ZT);
    place(u, F, bottle('#e8e2d6', 0.18, 0.028), SINK_S + 0.48, 0.08, ZT);
    place(u, F, bottle('#2f4a3a', 0.28, 0.03), a0 + 0.2, 0.1, ZT);
    place(u, F, bottle('#6b4a1a', 0.24, 0.03), a0 + 0.29, 0.12, ZT);
    u.done();
  }
  // island: matte greige drawers, calacatta top with a waterfall end, seating overhang to the south
  const IX0 = 21.24, IX1 = 22.14, IY0 = 11.95, IY1 = 13.85;
  {
    const u = unit('kitchen_island_brochure');
    const FE = frame('y', (IX0 + IX1) / 2, 1), FW = frame('y', (IX0 + IX1) / 2, -1);    // two half-depth faces back to back
    const half = (IX1 - IX0) / 2;
    for (const [F, bays] of [[FE, [[IY0, IY0 + 0.63, 'drawers'], [IY0 + 0.63, IY0 + 1.27, 'drawers'], [IY0 + 1.27, IY1, 'drawers']]], [FW, [[IY0, IY0 + 0.95, 'doors'], [IY0 + 0.95, IY1, 'doors']]]]) {
      for (const [s0, s1, type] of bays) {
        F.b(u, carcass, s0, s1, 0, half - 0.02, 0.1, ZC);
        F.b(u, carcass, s0, s1, 0, half - 0.065, 0, 0.1);
        F.b(u, LEDsoft, s0 + 0.02, s1 - 0.02, half - 0.075, half - 0.064, 0.006, 0.013);
        F.b(u, bronze, s0, s1, half - 0.05, half - 0.046, 0.8, 0.855); F.b(u, bronze, s0, s1, half - 0.05, half - 0.004, 0.8, 0.804);
        if (type === 'drawers') {
          F.b(u, greige, s0 + GAP, s1 - GAP, half - 0.02, half, 0.512, 0.798); F.b(u, greige, s0 + GAP, s1 - GAP, half - 0.02, half, 0.1, 0.468);
          F.b(u, bronze, s0, s1, half - 0.05, half - 0.046, 0.47, 0.51);
        } else { const m = (s0 + s1) / 2; F.b(u, greige, s0 + GAP, m - GAP, half - 0.02, half, 0.1, 0.798); F.b(u, greige, m + GAP, s1 - GAP, half - 0.02, half, 0.1, 0.798); }
      }
    }
    u.box(slab, IX0 - 0.02, 11.6, ZC, IX1 + 0.02, IY1 + 0.04, ZT);         // top with 350 mm seating overhang
    u.box(slab, IX0 - 0.02, IY1, 0, IX1 + 0.02, IY1 + 0.04, ZC);          // waterfall end
    u.box(greige, IX0, IY0 - 0.02, 0.1, IX1, IY0 - 0.002, ZC - 0.005);
    // styling: fruit bowl, flowers, cookbooks, brass bowls
    const fb = new THREE.Group();
    fb.add(lathe([[0, 0], [0.06, 0], [0.15, 0.07], [0.145, 0.075], [0.055, 0.008], [0, 0.008]], ceramic));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, o = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 10), plastic(i % 3 ? '#e8892b' : '#c9b23a', 0.5)); o.position.set(Math.cos(a) * 0.07, 0.05 + (i % 2) * 0.02, Math.sin(a) * 0.07); fb.add(o); }
    fb.position.copy(P(21.69, 13.25, ZT)); u.add(fb);
    const vase = new THREE.Group();
    vase.add(lathe([[0, 0], [0.05, 0], [0.065, 0.1], [0.04, 0.24], [0.045, 0.26], [0, 0.26]], ceramic));
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.28, h = 0.25 + rnd() * 0.18;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, h, 4), leafMat); st.position.set(Math.cos(a) * 0.02, 0.24 + h / 2, Math.sin(a) * 0.02); st.rotation.set(Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25); vase.add(st);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), plastic(i % 2 ? '#f4efe6' : '#e8cfc0', 0.8)); bl.position.set(Math.cos(a) * (0.02 + h * 0.25), 0.24 + h, Math.sin(a) * (0.02 + h * 0.25)); vase.add(bl);
    }
    vase.position.copy(P(21.69, 12.55, ZT)); u.add(vase);
    const books = new THREE.Group();
    [['#2e3a34', 0.035], ['#b08f6e', 0.025], ['#e9e4da', 0.03]].forEach(([hex, t], i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.26, t, 0.2), plastic(hex, 0.8)); b.position.y = 0.02 + i * 0.033; b.rotation.y = (rnd() - 0.5) * 0.2; books.add(b); });
    books.position.copy(P(21.66, 12.05, ZT)); u.add(books);
    u.done();
    // stools (low: not walk-blocking)
    for (const x of [21.46, 21.92]) {
      const s = new THREE.Group(); s.name = 'kitchen_stool_brochure';
      const seat = rbox(0.4, 0.06, 0.38, 0.03, boucle); seat.position.y = 0.66; s.add(seat);
      for (const [dx, dz] of [[-0.15, -0.14], [0.15, -0.14], [-0.15, 0.14], [0.15, 0.14]]) {
        const leg = cyl(0.009, 0.009, 0.64, bronze, 10); leg.position.set(dx * 1.05, 0.32, dz * 1.05); leg.rotation.set(dz * 0.25, 0, -dx * 0.25); s.add(leg);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.007, 8, 40), bronze); ring.rotation.x = Math.PI / 2; ring.position.y = 0.24; ring.scale.set(1, 0.95, 1); s.add(ring);
      s.position.copy(P(x, 11.38, 0)); groups.furniture.add(shade(s));
    }
  }
  // linear bronze pendant over the island
  const pendLs = [];
  {
    const u = unit('kitchen_pendant_brochure'), cx = (IX0 + IX1) / 2, zB = 1.95;
    u.box(bronze, cx - 0.02, 12.05, zB, cx + 0.02, 13.75, zB + 0.04);
    u.box(LED, cx - 0.014, 12.07, zB - 0.002, cx + 0.014, 13.73, zB);
    for (const y of [12.3, 13.5]) {
      u.box(blackMetal, cx - 0.0015, y - 0.0015, zB + 0.04, cx + 0.0015, y + 0.0015, H - 0.02);
      u.box(bronze, cx - 0.05, y - 0.05, H - 0.02, cx + 0.05, y + 0.05, H);
      const L = new THREE.PointLight(0xffcf96, 0, 3.2, 2); L.position.copy(P(cx, y, zB - 0.12)); lights.add(L); pendLs.push(L);
    }
    u.done();
  }
  // pooja door from the kitchen side: brass bells toran and a small marigold string over the frame
  // (built with the pooja below)

  // ================================================================ WET KITCHEN
  if (W) {
    const u = unit('wetk_run_brochure'), WN = W.y1 - 0.01, F = frame('x', WN, -1), a0 = W.x0, a1 = W.x1 - 0.01;
    const SINK = 21.86, HOBW = 23.05;
    baseRun(u, F, a0, a1, { front: slate, top: granite, sink: { c: SINK, w: 0.84, double: true, zb: 0.66 },
      bays: [[a0, 20.34, 'drawers'], [20.34, 21.06, 'doors'], [21.06, 22.66, 'doors'], [22.66, a1, 'drawers']] });
    F.b(u, granite, a0, a1, 0, 0.014, ZT, 0.98);                     // granite upstand
    uppers(u, F, a0, 21.0, { front: upperWhite, z1: 2.2, bay: 0.62, soffit: false, wash: true });
    hob(u, F, HOBW, 0.3, 0.76, [[-0.2, -0.05, 1.25], [0.2, -0.05, 1], [0, 0.13, 0.8]], false);
    // box chimney + flue
    const g = new THREE.Group();
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.5), brushed); hood.position.set(0, 1.78, 0.25); g.add(hood);
    const filt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.004, 0.42), castIron); filt.position.set(0, 1.698, 0.25); g.add(filt);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.3, H - 1.86, 0.25), brushed); fl.position.set(0, (H + 1.86) / 2, 0.13); g.add(fl);
    place(u, F, g, HOBW, 0, 0);
    place(u, F, pressureCooker(), HOBW - 0.2, 0.25, ZT + 0.03);
    tap(u, F, SINK, 0.06, steel, 0.25);
    // mixer-grinder, steel tumblers, a tea pan, dish rack
    const mx = new THREE.Group(); const mb = rbox(0.2, 0.16, 0.2, 0.03, plastic('#f0eee9', 0.35)); mb.position.y = 0.08; mx.add(mb);
    const jar = cyl(0.07, 0.06, 0.2, steel, 24); jar.position.y = 0.26; mx.add(jar); const jl = cyl(0.074, 0.074, 0.03, castIron, 24); jl.position.y = 0.375; mx.add(jl);
    place(u, F, mx, 20.15, 0.25, ZT);
    for (let k = 0; k < 4; k++) place(u, F, cyl(0.032, 0.028, 0.11, steel, 20), 20.5 + k * 0.08, 0.15 + (k % 2) * 0.04, ZT + 0.055);
    const rack = new THREE.Group();
    for (let k = 0; k < 9; k++) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.003, 6, 16, Math.PI), steel); w.position.set(-0.2 + k * 0.05, 0.0, 0); w.rotation.y = Math.PI / 2; rack.add(w); }
    for (let k = 0; k < 5; k++) { const p = cyl(0.11, 0.1, 0.012, steel, 28); p.rotation.z = Math.PI / 2; p.position.set(-0.17 + k * 0.08, 0.11, 0); rack.add(p); }
    place(u, F, rack, 22.42, 0.28, ZT + 0.01);
    // floor drain
    u.box(steel, SINK - 0.08, 16.5, 0.0, SINK + 0.08, 16.66, 0.003);
    for (let k = 0; k < 6; k++) u.box(castIron, SINK - 0.07 + k * 0.025, 16.51, 0.003, SINK - 0.06 + k * 0.025, 16.65, 0.0035);
    u.done();
    // open steel rack on the west wall: steel tins, plates, pots
    const r = unit('wetk_rack_brochure'), FR = frame('y', W.x0, 1), y0 = 15.47, y1 = 16.85;
    for (const s of [y0, y1 - 0.02]) for (const t of [0.0, 0.43]) FR.b(r, steel, s, s + 0.02, t, t + 0.02, 0, 2.0);
    for (const z of [0.15, 0.6, 1.05, 1.5, 1.95]) {
      FR.b(r, brushed, y0, y1, 0, 0.45, z, z + 0.02);
      if (z > 1.9) continue;
      for (let s = y0 + 0.1; s < y1 - 0.08; s += 0.16 + rnd() * 0.06) {
        const pick = rnd();
        if (pick < 0.55) place(r, FR, dabba(null, 0.06 + rnd() * 0.03, 0.12 + rnd() * 0.12), s, 0.2, z + 0.02);
        else if (pick < 0.8) { const p = lathe([[0, 0], [0.1, 0], [0.12, 0.12], [0.115, 0.12], [0.095, 0.004], [0, 0.004]], steel); place(r, FR, p, s + 0.05, 0.22, z + 0.02); s += 0.08; }
        else for (let j = 0; j < 5; j++) place(r, FR, cyl(0.12, 0.1, 0.012, steel, 28), s + 0.06, 0.22, z + 0.026 + j * 0.013), s += 0;
      }
    }
    r.done();
  }

  // ================================================================ UTILITY
  let dry;
  if (U) {
    const u = unit('utility_run_brochure'), F = frame('x', U.y1 - 0.01, -1), a0 = U.x0 + 0.01, a1 = U.x1 - 0.01;
    baseRun(u, F, a0, a1, { front: slate, top: granite, sink: { c: 25.42, w: 0.6, zb: 0.55 },
      bays: [[a0, a0 + 0.62, 'washer'], [a0 + 0.62, a0 + 1.22, 'dw'], [a0 + 1.22, a1, 'doors']] });
    F.b(u, granite, a0, a1, 0, 0.014, ZT, 0.98);
    tap(u, F, 25.42, 0.06, steel, 0.26);
    for (const z of [1.5, 1.85]) {
      F.b(u, walnut, a0 + 0.05, a1 - 0.05, 0, 0.3, z, z + 0.028);
      for (const s of [a0 + 0.2, a1 - 0.2]) F.b(u, bronze, s - 0.01, s + 0.01, 0, 0.22, z - 0.06, z);
    }
    const cols = ['#2b6cb0', '#f2f0ea', '#e07b39', '#3e8e5e', '#7a3b8f', '#f2c94c'];
    for (let s = a0 + 0.15; s < a1 - 0.15; s += 0.13) place(u, F, bottle(cols[(rnd() * cols.length) | 0], 0.2 + rnd() * 0.08, 0.035 + rnd() * 0.01), s, 0.15, 1.528);
    for (const s of [a0 + 0.35, a0 + 0.85, a0 + 1.35]) {
      const b = cyl(0.16, 0.15, 0.22, linen, 28); const bg = new THREE.Group(); b.position.y = 0.11; bg.add(b); place(u, F, bg, s, 0.15, 1.878);
    }
    // laundry basket + bucket and mop
    const lb = new THREE.Group(); const lbb = cyl(0.2, 0.17, 0.5, linen, 32); lbb.position.y = 0.25; lb.add(lbb);
    const cl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 8, 0, 6.28, 0, Math.PI / 2), plastic('#8fa3b8', 0.95)); cl.position.y = 0.45; cl.scale.y = 0.4; lb.add(cl);
    lb.position.copy(P(24.1, 16.45, 0)); u.add(lb);
    const bk = new THREE.Group(); const bkt = cyl(0.14, 0.11, 0.28, plastic('#3d7fc1', 0.4), 28); bkt.position.y = 0.14; bk.add(bkt);
    const mop = cyl(0.012, 0.012, 1.3, steel, 8); mop.position.set(0.04, 0.72, 0); mop.rotation.z = -0.12; bk.add(mop);
    bk.position.copy(P(U.x0 + 0.25, U.y0 + 0.25, 0)); u.add(bk);
    u.done();
    // ceiling pulley drying rack under the window, with laundry
    const d = unit('utility_dryrack_brochure'), zR = 2.68, yA = 14.35, yB = 16.65;
    const rods = [24.95, 25.1, 25.25, 25.4, 25.55];
    for (const x of rods) {
      const rod = cyl(0.01, 0.01, yB - yA, steel, 10); rod.rotation.x = Math.PI / 2; rod.position.copy(P(x, (yA + yB) / 2, zR)); d.add(rod);
    }
    for (const y of [yA, yB]) {
      d.box(castIron, rods[0] - 0.04, y - 0.015, zR - 0.02, rods[rods.length - 1] + 0.04, y + 0.015, zR + 0.04);
      d.box(plastic('#e9e4da', 0.9), (rods[0] + rods[4]) / 2 - 0.003, y - 0.003, zR + 0.04, (rods[0] + rods[4]) / 2 + 0.003, y + 0.003, H);
    }
    const clothCols = ['#f4f1ea', '#8fa3b8', '#c9b9a3', '#2e3a34', '#e8cfc0', '#5b6670', '#d9a23a'];
    rods.forEach((x, i) => {
      if (i % 2) return;
      for (let y = yA + 0.15 + rnd() * 0.2; y < yB - 0.3; y += 0.6 + rnd() * 0.35) {
        const w = 0.22 + rnd() * 0.15, h = 0.22 + rnd() * 0.18;
        d.box(plastic(clothCols[(rnd() * clothCols.length) | 0], 0.95), x - 0.004, y, zR - h, x + 0.004, y + w, zR - 0.005);
      }
    });
    dry = d.done();
  }

  // ================================================================ POOJA
  let poojaL;
  if (PJ) {
    const u = unit('pooja_mandir_brochure'), F = frame('x', PJ.y0, 1), cx = (PJ.x0 + PJ.x1) / 2;
    F.b(u, pujaMarble, PJ.x0 + 0.005, PJ.x1 - 0.005, 0, 0.02, 0, 2.55);               // white marble backdrop
    // backlit teak jali: lattice in front of a warm glow
    const jw = 0.8, jz0 = 1.0, jz1 = 2.3;
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.2).multiplyScalar(2.6) });
    F.b(u, glow, cx - jw / 2, cx + jw / 2, 0.02, 0.024, jz0, jz1);
    // CNC teak jali: interlocking circles (four-petal openings), drawn once and repeated
    const jc = document.createElement('canvas'); jc.width = jc.height = 256; const jg = jc.getContext('2d');
    jg.fillStyle = '#7a5538'; jg.fillRect(0, 0, 256, 256);
    jg.globalCompositeOperation = 'destination-out';
    for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256], [128, 128]]) { jg.beginPath(); jg.arc(x, y, 112, 0, 6.28); jg.lineWidth = 16; jg.stroke(); }
    for (const [x, y] of [[128, 0], [0, 128], [256, 128], [128, 256]]) { jg.beginPath(); jg.arc(x, y, 20, 0, 6.28); jg.fill(); }
    jg.beginPath(); jg.arc(128, 128, 34, 0, 6.28); jg.fill();
    const jt = new THREE.CanvasTexture(jc); jt.colorSpace = THREE.SRGBColorSpace; jt.wrapS = jt.wrapT = THREE.RepeatWrapping; jt.repeat.set(6, 10); jt.anisotropy = 8;
    const jaliMat = new THREE.MeshStandardMaterial({ map: jt, alphaTest: 0.5, roughness: 0.6, side: THREE.DoubleSide });
    const jali = new THREE.Mesh(new THREE.PlaneGeometry(jw, jz1 - jz0), jaliMat); place(u, F, jali, cx, 0.045, (jz0 + jz1) / 2);
    for (const [s0, s1, z0, z1] of [[cx - jw / 2 - 0.05, cx - jw / 2, jz0 - 0.05, jz1 + 0.05], [cx + jw / 2, cx + jw / 2 + 0.05, jz0 - 0.05, jz1 + 0.05],
      [cx - jw / 2, cx + jw / 2, jz0 - 0.05, jz0], [cx - jw / 2, cx + jw / 2, jz1, jz1 + 0.05]]) F.b(u, tallWood, s0, s1, 0.02, 0.06, z0, z1);
    for (let k = 0; k < 3; k++) F.b(u, tallWood, cx - 0.3 + k * 0.1, cx + 0.3 - k * 0.1, 0.02, 0.05 - k * 0.006, jz1 + 0.05 + k * 0.05, jz1 + 0.1 + k * 0.05);  // stepped crown
    F.b(u, brass, cx - 0.04, cx + 0.04, 0.02, 0.05, jz1 + 0.2, jz1 + 0.24);
    // teak base cabinet with brass knobs, marble top, upper marble step
    const b0 = cx - 0.5, b1 = cx + 0.5, bd = 0.47;
    F.b(u, carcass, b0, b1, 0.02, bd - 0.02, 0.08, 0.7); F.b(u, carcass, b0, b1, 0.02, bd - 0.05, 0, 0.08);
    F.b(u, tallWood, b0 + GAP, cx - GAP, bd - 0.02, bd, 0.08, 0.698); F.b(u, tallWood, cx + GAP, b1 - GAP, bd - 0.02, bd, 0.08, 0.698);
    for (const s of [cx - 0.06, cx + 0.06]) { const kb = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), brass); place(u, F, kb, s, bd + 0.01, 0.45); }
    // carved border on the doors
    for (const [s0, s1] of [[b0 + 0.05, cx - 0.05], [cx + 0.05, b1 - 0.05]]) {
      F.b(u, brass, s0, s1, bd, bd + 0.004, 0.13, 0.136); F.b(u, brass, s0, s1, bd, bd + 0.004, 0.642, 0.648);
      F.b(u, brass, s0, s0 + 0.006, bd, bd + 0.004, 0.13, 0.648); F.b(u, brass, s1 - 0.006, s1, bd, bd + 0.004, 0.13, 0.648);
    }
    F.b(u, pujaMarble, b0 - 0.02, b1 + 0.02, 0.02, bd + 0.02, 0.7, 0.74);
    F.b(u, pujaMarble, cx - 0.3, cx + 0.3, 0.02, 0.3, 0.74, 0.86);
    F.b(u, brass, cx - 0.3, cx + 0.3, 0.3, 0.304, 0.852, 0.86);
    // brass kalash with mango leaves and coconut, a pair of samai lamps, diyas, a flower plate
    const kal = new THREE.Group();
    kal.add(lathe([[0, 0], [0.04, 0], [0.07, 0.06], [0.075, 0.1], [0.05, 0.15], [0.035, 0.17], [0.045, 0.19], [0, 0.19]], brass));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, l = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), leafMat); l.scale.set(0.5, 1.6, 1); l.position.set(Math.cos(a) * 0.04, 0.2, Math.sin(a) * 0.04); l.rotation.set(-Math.cos(a) * 0.8, a, 0); kal.add(l); }
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), plastic('#6b4a2a', 0.95)); coco.scale.y = 1.2; coco.position.y = 0.24; kal.add(coco);
    place(u, F, kal, cx, 0.15, 0.86);
    for (const s of [cx - 0.42, cx + 0.42]) {
      const sm = new THREE.Group();
      sm.add(lathe([[0, 0], [0.06, 0], [0.06, 0.01], [0.02, 0.03], [0.012, 0.08], [0.012, 0.32], [0.02, 0.34], [0.05, 0.35], [0.05, 0.36], [0, 0.36]], brass));
      for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28, fl = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), flame); fl.scale.y = 1.8; fl.position.set(Math.cos(a) * 0.04, 0.375, Math.sin(a) * 0.04); sm.add(fl); }
      const peacock = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.06, 12), brass); peacock.position.y = 0.4; sm.add(peacock);
      place(u, F, sm, s, 0.25, 0.74);
    }
    for (const s of [cx - 0.18, cx + 0.18]) {
      const dy = new THREE.Group(); dy.add(lathe([[0, 0], [0.02, 0], [0.035, 0.02], [0.033, 0.022], [0, 0.012]], plastic('#a0522d', 0.8), 20));
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), flame); f.scale.y = 2; f.position.set(0.02, 0.035, 0); dy.add(f);
      place(u, F, dy, s, 0.4, 0.74);
    }
    const thali = new THREE.Group(); thali.add(cyl(0.12, 0.11, 0.01, brass, 40));
    for (let k = 0; k < 14; k++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 6), plastic(k % 3 ? '#f39a1e' : '#d6342c', 0.8)); const a = rnd() * 6.28, rr = rnd() * 0.08; fl.position.set(Math.cos(a) * rr, 0.015, Math.sin(a) * rr); thali.add(fl); }
    place(u, F, thali, cx + 0.3, 0.38, 0.74);
    // marigold garland draped across the jali frame, with two hanging strands
    const mg = [plastic('#f39a1e', 0.85), plastic('#f6c234', 0.85)];
    const sphere = new THREE.SphereGeometry(0.017, 10, 8);
    const strand = (pts) => { const c = new THREE.CatmullRomCurve3(pts), n = Math.floor(c.getLength() / 0.028);
      for (let i = 0; i <= n; i++) { const m = new THREE.Mesh(sphere, mg[i % 2]); m.position.copy(c.getPoint(i / n)); u.add(m); } };
    const fp = (s, z) => F.p(s, 0.075, z);
    strand([fp(cx - jw / 2 - 0.02, jz1 + 0.04), fp(cx - 0.2, jz1 - 0.1), fp(cx, jz1 - 0.14), fp(cx + 0.2, jz1 - 0.1), fp(cx + jw / 2 + 0.02, jz1 + 0.04)]);
    for (const s of [cx - jw / 2 - 0.03, cx + jw / 2 + 0.03]) strand([fp(s, jz1 + 0.04), fp(s, jz1 - 0.3), fp(s + 0.005, jz1 - 0.55)]);
    // hanging brass bell
    const bell = new THREE.Group();
    bell.add(lathe([[0, 0.12], [0.02, 0.12], [0.03, 0.09], [0.045, 0.02], [0.06, 0], [0.058, -0.005], [0.04, 0.01], [0, 0.01]], brass));
    const ch = cyl(0.002, 0.002, H - 2.1, brass, 6); ch.position.y = 0.12 + (H - 2.1) / 2; bell.add(ch);
    bell.position.copy(P(PJ.x1 - 0.3, PJ.y0 + 0.5, 1.98)); u.add(bell);
    // rangoli on the floor
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.translate(256, 256);
    const ring = (r, n, col, size) => { g.fillStyle = col; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, size, size * 0.45, a, 0, Math.PI * 2); g.fill(); } };
    g.fillStyle = '#c2185b'; g.beginPath(); g.arc(0, 0, 250, 0, 6.28); g.fill();
    g.fillStyle = '#f6c234'; g.beginPath(); g.arc(0, 0, 225, 0, 6.28); g.fill();
    ring(180, 16, '#e65100', 44); ring(180, 16, '#ffffff', 10);
    g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(0, 0, 120, 0, 6.28); g.fill();
    ring(85, 10, '#f39a1e', 34); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 38, 0, 6.28); g.fill();
    g.fillStyle = '#c2185b'; g.beginPath(); g.arc(0, 0, 22, 0, 6.28); g.fill();
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(Math.cos(a) * 238, Math.sin(a) * 238, 5, 0, 6.28); g.fill(); }
    const rt = new THREE.CanvasTexture(c); rt.colorSpace = THREE.SRGBColorSpace;
    const rg = new THREE.Mesh(new THREE.CircleGeometry(0.32, 64), new THREE.MeshStandardMaterial({ map: rt, roughness: 0.95, transparent: true, alphaTest: 0.5 }));
    rg.rotation.x = -Math.PI / 2; rg.position.copy(P(cx, PJ.y0 + 0.95, 0.003)); u.add(rg);
    // low teak seat (chowki)
    u.box(tallWood, PJ.x0 + 0.15, PJ.y1 - 0.55, 0.13, PJ.x0 + 0.55, PJ.y1 - 0.2, 0.16);
    for (const [x, y] of [[0.17, 0.53], [0.53, 0.53], [0.17, 0.22], [0.53, 0.22]]) u.box(tallWood, PJ.x0 + x - 0.02, PJ.y1 - y - 0.02, 0, PJ.x0 + x + 0.02, PJ.y1 - y + 0.02, 0.13);
    u.done();
    poojaL = new THREE.PointLight(0xffb870, 0, 2.6, 2); poojaL.position.copy(P(cx, PJ.y0 + 0.5, 1.3)); lights.add(poojaL);
    // brass bell toran over the pooja door, kitchen side
    const t = unit('pooja_toran_brochure');
    const door = plan.openings?.find?.((o) => o.id === 'pooja_door');
    const dx0 = door ? door.rect[0] : 20.04, dx1 = door ? door.rect[2] : 20.79, dy = door ? door.rect[3] + 0.015 : 10.955;
    const TF = frame('x', dy, 1);
    TF.b(t, brass, dx0 - 0.05, dx1 + 0.05, 0, 0.012, 2.12, 2.14);
    for (let s = dx0; s <= dx1 + 0.001; s += (dx1 - dx0) / 6) {
      const bb = new THREE.Group();
      bb.add(lathe([[0, 0.04], [0.008, 0.04], [0.016, 0.01], [0.02, 0], [0, 0.004]], brass, 16));
      const ch2 = cyl(0.0015, 0.0015, 0.1, brass, 4); ch2.position.y = 0.09; bb.add(ch2);
      place(t, TF, bb, s, 0.02, 1.98);
      for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(sphere, mg[k % 2]); m.position.copy(TF.p(s + (dx1 - dx0) / 12, 0.02, 2.11 - k * 0.03)); t.add(m); }
    }
    t.done();
  }

  // ================================================================ STORE
  if (ST) {
    const u = unit('store_shelves_brochure');
    const runs = [frame('x', ST.y0, 1), frame('y', ST.x1 - 0.01, -1)];
    const spans = [[ST.x0 + 0.02, ST.x1 - 0.42], [ST.y0 + 0.02, ST.y1 - 0.12]];
    runs.forEach((F, i) => {
      const [s0, s1] = spans[i];
      for (const s of [s0, (s0 + s1) / 2, s1 - 0.02]) for (const t of [0, 0.38]) F.b(u, steel, s, s + 0.02, t, t + 0.02, 0, 2.1);
      for (const z of [0.12, 0.55, 0.98, 1.41, 1.84]) {
        F.b(u, brushed, s0, s1, 0, 0.4, z, z + 0.018);
        if (z > 1.8) continue;
        for (let s = s0 + 0.1; s < s1 - 0.1; s += 0.14 + rnd() * 0.05) {
          const r = rnd();
          if (z < 0.2 && r < 0.5) { const bag = rbox(0.3, 0.22, 0.32, 0.06, plastic(['#e8dcc0', '#d8c7a0', '#c9b493'][(rnd() * 3) | 0], 0.95)); bag.position.y = 0.11; const gb = new THREE.Group(); gb.add(bag); place(u, F, gb, s + 0.08, 0.2, z + 0.018); s += 0.2; }
          else if (r < 0.6) place(u, F, dabba(null, 0.055 + rnd() * 0.02, 0.14 + rnd() * 0.12), s, 0.2, z + 0.018);
          else { const jar = new THREE.Group(); const gl = cyl(0.05, 0.05, 0.18, glassClear, 20); gl.position.y = 0.09; const f = cyl(0.046, 0.046, 0.12, plastic(['#e6c35a', '#b5371c', '#7a4a2a', '#efe6d0', '#6b8a3a'][(rnd() * 5) | 0], 0.9), 20); f.position.y = 0.06;
            const lid = cyl(0.052, 0.052, 0.02, plastic('#c0392b', 0.4), 20); lid.position.y = 0.19; jar.add(gl, f, lid); place(u, F, jar, s, 0.2, z + 0.018); }
        }
      }
    });
    u.done();
  }

  function setLevel(k) {
    const day = k < 0.5;
    for (const L of pendLs) L.intensity = day ? 0.9 : 2.2;
    if (poojaL) poojaL.intensity = day ? 0.6 : 1.4;
    for (const m of washMats) m.opacity = day ? 0.7 : 1;
    LED.color.setRGB(1, 0.8, 0.55).multiplyScalar(day ? 1.8 : 2.4);
  }
  setLevel(0);
  return { lights, setLevel };
}
