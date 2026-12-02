// Remaining rooms after the brochure (p27 plan, p30 specs), in the same walnut / ivory / brass language as room_living.js:
//  BEDROOMS 2 + 3  - bed with its headboard on the east wall, walnut media unit on the west wall facing it, two easy chairs
//                    + a round table under the north wall, corner plant, small upholstered stool by the media unit.
//                    p30: other bedrooms - imported marble flooring.
//  CLOSETS 2 + 3   - L-shaped walnut wardrobes (north wall + the wall shared with the other closet), full-length mirror.
//  TOILETS 2/3/4, POWDER, MAID TOILET - fixtures where p27 draws them: floating walnut vanity + vessel basin + round mirror,
//                    wall-hung WC with concealed flush plate, glass shower partition with rain head + linear drain.
//                    (Wall finishes - one marble feature wall + large-format tiles - are in interior.js.)
//  MAID ROOM       - single bed under the window, laminate wardrobe on the west wall.
//  SIT-OUTS        - west: outdoor sofa + two armchairs round a coffee table, two more chairs at the far end (p27).
//                    south (dining sit-out): 6-seat teak table, a second table with two stools, hedge planter along the edge.
//  BALCONIES       - p27: landscaped planter strips (bed 2 balcony, bed 3 balcony north end), chairs on the drawing balcony,
//                    an armchair at the east end of the bed 3 balcony.
// Plan metres (x east, y north, z up). Everything sits in groups.furniture.

export function createRoomRest(ctx, kit) {
  const { THREE, P, groups, plan, material } = ctx;
  const { unit, cushion, books, vaseStems, artTex, ctex, canvas, at, cyl, lathe, rnd, club, face, carcassGap, srgb, extraLights, lights, H, CZ, R } = kit;
  const { walnut, sofaFab, sofaPlinth, cushRust, cushSand, cushOlive, cushTaupe, slab, darkBronze, LEDsoft, opal, glassClear, steel, stone, stemMat,
    linen, blackMetal, brass, ceramic, leafMat, charcoal, boucleN } = kit.m;
  const RoundedBoxGeometry = ctx.RoundedBoxGeometry;
  const FC = H - 0.4;
  const O = (id) => plan.openings.find((q) => q.id === id);
  const mirrors = [];
  const mirrorMat = () => { const m = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, metalness: 1, roughness: 0.03 }); mirrors.push(m); return m; };
  const screen = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.06, metalness: 0.4 });
  const teakOut = walnut.clone(); teakOut.color = walnut.color.clone().multiplyScalar(1.35);
  const linenN = linen.normalMap || null;
  const showerGlass = new THREE.MeshPhysicalMaterial({ color: 0xe3ece9, roughness: 0.04, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide });

  // rounded box in a local frame (x along the wall, y up, z out of the wall)
  const lb = (g, mat, x0, x1, y0, y1, z0, z1, r = 0.005) => {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4))), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(m); return m;
  };
  // put a local group against a wall of room r, centred at c along it, facing into the room
  const onWall = (g, r, wall, c, off = 0.01) => {
    if (wall === 'w') { g.position.copy(P(r.x0 + off, c, 0)); g.rotation.y = Math.PI / 2; }
    if (wall === 'e') { g.position.copy(P(r.x1 - off, c, 0)); g.rotation.y = -Math.PI / 2; }
    if (wall === 'n') { g.position.copy(P(c, r.y1 - off, 0)); g.rotation.y = 0; }
    if (wall === 's') { g.position.copy(P(c, r.y0 + off, 0)); g.rotation.y = Math.PI; }
    return g;
  };
  const span = (o, wall) => (wall === 'n' || wall === 's') ? [o.rect[0], o.rect[2]] : [o.rect[1], o.rect[3]];
  function rug(name, x0, x1, y0, y1, base, border, spread = 0.22) {
    const u = unit(name), w = x1 - x0, d = y1 - y0;
    const [c, g] = canvas(512, Math.round(512 * d / w)), W = c.width, Hh = c.height;
    g.fillStyle = base; g.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 16000; i++) { const v = (rnd() - 0.5) * spread; g.fillStyle = `rgba(${v > 0 ? '255,250,240' : '0,0,0'},${Math.abs(v)})`; g.fillRect(rnd() * W, rnd() * Hh, 1 + rnd() * 3, 1 + rnd() * 2); }
    if (border) { g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(24, 24, W - 48, Hh - 48); }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 1 }));
    u.add(at(m, (x0 + x1) / 2, (y0 + y1) / 2, 0.01)); u.done();
  }
  function blind(name, r, wall, oid) {
    const o = O(oid); if (!o) return;
    const [a, b] = span(o, wall), w = b - a + 0.12, u = unit(name), g = new THREE.Group();
    lb(g, linen, -w / 2, w / 2, 2.32, 2.4, 0, 0.03);
    for (let k = 0; k < 4; k++) { const z = 2.32 - k * 0.11; lb(g, linen, -w / 2 + 0.01, w / 2 - 0.01, z - 0.11, z, 0.005, 0.06, 0.025); }
    lb(g, brass, -w / 2 + 0.01, w / 2 - 0.01, 1.86, 1.875, 0.05, 0.065);
    u.add(onWall(g, r, wall, (a + b) / 2, 0.04)); u.done();
  }
  function curtains(name, r, wall, oid) {
    const o = O(oid); if (!o) return;
    const [a, b] = span(o, wall), w = b - a + 0.24, u = unit(name), g = new THREE.Group();
    const sheer = new THREE.MeshStandardMaterial({ color: srgb('#f3efe7'), roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const drape = material('curtain_ivory').clone(); drape.side = THREE.DoubleSide;
    const wave = (ww, hh, mat, pitch, amp) => {
      const geo = new THREE.PlaneGeometry(ww, hh, Math.ceil(ww / pitch * 8), 1), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / pitch) * Math.PI * 2) * amp);
      geo.computeVertexNormals(); return new THREE.Mesh(geo, mat);
    };
    const top = CZ - 0.03;
    const sh = wave(w, top - 0.02, sheer, 0.11, 0.03); sh.position.set(0, (top - 0.02) / 2 + 0.015, 0.16); g.add(sh);
    for (const s of [-1, 1]) { const dr = wave(0.55, top - 0.01, drape, 0.075, 0.045); dr.position.set(s * (w / 2 - 0.22), (top - 0.01) / 2 + 0.01, 0.26); g.add(dr); }
    lb(g, blackMetal, -w / 2 - 0.08, w / 2 + 0.08, top, top + 0.025, 0.12, 0.3);
    u.add(onWall(g, r, wall, (a + b) / 2, 0)); u.done();
  }
  function plant(name, x, y, h = 1.5, potMat = ceramic) {
    const p = unit(name);
    p.add(at(lathe([[0, 0], [0.13, 0], [0.17, 0.05], [0.18, 0.42], [0.17, 0.44], [0, 0.42]], potMat, 40), x, y, 0));
    for (let k = 0; k < 8; k++) {
      const a = rnd() * Math.PI * 2, hh = h * (0.6 + rnd() * 0.4), tip = P(x + Math.cos(a) * 0.18, y + Math.sin(a) * 0.18, hh);
      p.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(P(x, y, 0.4), P(x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, hh * 0.7), tip), 10, 0.009, 6), stemMat));
      for (let j = 0; j < 6; j++) {
        const lf = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10), leafMat); lf.scale.set(0.8, 1.2, 1);
        lf.position.copy(tip).add(new THREE.Vector3((rnd() - 0.5) * 0.22, -j * 0.09 + (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.22));
        lf.rotation.set(-0.6 + rnd() * 1.2, rnd() * 6.28, (rnd() - 0.5) * 0.6); p.add(lf);
      }
    }
    p.done();
  }

  // ================================================================ BEDROOMS 2 + 3
  function bedroom(id, cfg) {
    const B = R(id); if (!B || !club) return;
    const X0 = B.x0, X1 = B.x1, Y0 = B.y0, Y1 = B.y1, BY = cfg.BY, HX = X1 - 0.015, pal = cfg.pal;
    const duvet = new THREE.MeshStandardMaterial({ color: srgb(pal.duvet), roughness: 0.95, normalMap: linenN });
    const uph = new THREE.MeshStandardMaterial({ color: srgb(pal.uph), roughness: 0.96, normalMap: boucleN, normalScale: new THREE.Vector2(0.6, 0.6) });
    const sheet = new THREE.MeshStandardMaterial({ color: srgb('#f4f1ec'), roughness: 0.9, normalMap: linenN });
    const accent = new THREE.MeshStandardMaterial({ color: srgb(pal.accent), roughness: 0.95, normalMap: linenN });
    const xa = HX - 2.33, xb = HX - 0.08, ya = BY - 0.95, yb = BY + 0.95;
    rug(`${id}_rug2`, xa - 0.75, xa + 1.65, BY - 1.4, BY + 1.4, pal.rug, pal.rugBorder);
    // headboard wall
    {
      const u = unit(`${id}_headwall`), h0 = BY - 1.5, h1 = BY + 1.5, n = 10;
      for (let i = 0; i < n; i++) { const a = h0 + ((h1 - h0) * i) / n, b = h0 + ((h1 - h0) * (i + 1)) / n; u.rb(uph, HX - 0.07, a + 0.004, 0.22, HX, b - 0.004, 1.32, 0.03); }
      u.box(walnut, HX - 0.15, h0 - 0.03, 1.32, HX, h1 + 0.03, 1.36);
      u.box(brass, HX - 0.152, h0 - 0.03, 1.355, HX - 0.146, h1 + 0.03, 1.36);
      u.box(LEDsoft, HX - 0.14, h0, 1.316, HX - 0.12, h1, 1.32);
      const w = 1.4, h = 0.72, z0 = 1.6;
      u.box(walnut, HX - 0.04, BY - w / 2 - 0.025, z0 - 0.025, HX, BY + w / 2 + 0.025, z0 + h + 0.025);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artTex(w, h, pal.art, pal.artKind)); pl.position.copy(P(HX - 0.042, BY, z0 + h / 2)); pl.rotation.y = -Math.PI / 2; u.add(pl);
      u.done();
    }
    // bed + bench
    {
      const u = unit(`${id}_bed2`);
      u.box(darkBronze, xa + 0.12, ya + 0.12, 0, xb - 0.08, yb - 0.12, 0.1);
      u.rb(walnut, xa, ya, 0.1, xb, yb, 0.32, 0.02);
      u.rb(sheet, xa + 0.05, ya + 0.05, 0.32, xb - 0.02, yb - 0.05, 0.55, 0.05);
      u.rb(duvet, xa - 0.03, ya - 0.035, 0.27, xb - 0.55, yb + 0.035, 0.6, 0.07);
      u.rb(duvet, xb - 0.6, ya - 0.03, 0.29, xb - 0.5, yb + 0.03, 0.63, 0.05);
      u.rb(accent, xa + 0.22, ya - 0.05, 0.25, xa + 0.68, yb + 0.05, 0.615, 0.012);
      for (const [p0, p1] of [[ya + 0.1, BY - 0.04], [BY + 0.04, yb - 0.1]]) {
        u.rb(sheet, xb - 0.38, p0, 0.55, xb - 0.04, p1, 0.72, 0.06);
        u.rb(sheet, xb - 0.2, p0 + 0.03, 0.62, xb - 0.06, p1 - 0.03, 0.98, 0.07);
      }
      cushion(u, uph, xb - 0.42, BY - 0.27, 0.82, -Math.PI / 2, 0.42, 0.3, 0.06);
      cushion(u, uph, xb - 0.42, BY + 0.27, 0.82, -Math.PI / 2, 0.42, 0.3, -0.06);
      cushion(u, accent, xb - 0.5, BY, 0.78, -Math.PI / 2, 0.36, 0.25, 0);
      u.done();
      const b = unit(`${id}_bench`), bx0 = xa - 0.5, bx1 = xa - 0.07, by0 = BY - 0.65, by1 = BY + 0.65;
      for (const [lx, ly] of [[bx0 + 0.05, by0 + 0.05], [bx1 - 0.05, by0 + 0.05], [bx0 + 0.05, by1 - 0.05], [bx1 - 0.05, by1 - 0.05]]) b.add(at(cyl(0.018, 0.013, 0.3, walnut, 12), lx, ly, 0.15));
      b.rb(walnut, bx0, by0, 0.29, bx1, by1, 0.32, 0.01);
      b.rb(uph, bx0, by0, 0.32, bx1, by1, 0.45, 0.04);
      b.done();
    }
    // floating bedsides + opal pendants
    for (const [nm, y0, y1] of [['s', BY - 1.5, BY - 1.03], ['n', BY + 1.03, BY + 1.5]]) {
      const u = unit(`${id}_side2_${nm}`), x0 = HX - 0.53, x1 = HX - 0.07, y = (y0 + y1) / 2;
      u.box(walnut, x0, y0, 0.34, x1, y1, 0.54);
      u.box(carcassGap(), x0 - 0.001, y0 + 0.01, 0.438, x0 + 0.002, y1 - 0.01, 0.442);
      u.box(brass, x0 - 0.012, y - 0.08, 0.48, x0, y + 0.08, 0.49);
      u.box(slab, x0 - 0.01, y0 - 0.01, 0.54, x1, y1 + 0.01, 0.56);
      u.box(LEDsoft, x0 + 0.05, y0 + 0.05, 0.335, x1 - 0.03, y1 - 0.05, 0.338);
      const bk = books([[0.22, 0.16, 0.03, 0xd9cfbf, 0.2], [0.19, 0.14, 0.025, 0x6c7d8a, 0.05]]); u.add(at(bk, x0 + 0.2, y, 0.56, 0.3));
      if (nm === 'n') u.add(at(vaseStems(0.18, 0.05, ceramic, 3), x0 + 0.12, y + 0.12, 0.56));
      const px = x0 + 0.2, pz = 1.12;
      u.add(at(cyl(0.0012, 0.0012, CZ - pz - 0.1, steel, 4), px, y, (CZ + pz + 0.1) / 2));
      u.add(at(cyl(0.035, 0.035, 0.012, brass, 24), px, y, CZ - 0.006));
      u.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 8, 48), brass), px, y, pz, 0));
      u.add(at(cyl(0.02, 0.025, 0.04, brass, 16), px, y, pz + 0.1));
      u.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 20), opal), px, y, pz));
      u.done();
    }
    const l = new THREE.PointLight(0xffc98a, 0, 4.5, 1.6); l.position.copy(P(HX - 0.5, BY, 1.15)); lights.add(l); extraLights.push([l, 0.15, 1.2]);
    // media unit on the west wall, facing the bed (p27 walnut strip)
    {
      const u = unit(`${id}_media`), M0 = BY - 0.8, M1 = BY + 0.8, ux = X0 + 0.005;
      for (let s = M0; s < M1 - 0.03; s += 0.045) u.rb(walnut, ux, s, 0.62, ux + 0.03, s + 0.032, 2.25, 0.012);
      u.box(walnut, ux, M0 - 0.01, 0.3, ux + 0.4, M1 + 0.01, 0.58);
      u.box(carcassGap(), ux + 0.399, BY - 0.002, 0.31, ux + 0.402, BY + 0.002, 0.57);
      u.box(slab, ux, M0 - 0.02, 0.58, ux + 0.41, M1 + 0.02, 0.6);
      u.box(brass, ux + 0.39, M0 - 0.01, 0.292, ux + 0.402, M1 + 0.01, 0.3);
      const tw = 1.23, th = 0.7, tz = 1.0;
      u.box(blackMetal, ux + 0.03, BY - tw / 2, tz, ux + 0.055, BY + tw / 2, tz + th);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(tw - 0.01, th - 0.01), screen); sc.position.copy(P(ux + 0.056, BY, tz + th / 2)); sc.rotation.y = Math.PI / 2; u.add(sc);
      u.add(at(vaseStems(0.28, 0.08, ceramic, 6), ux + 0.2, M0 + 0.2, 0.6));
      u.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.06, 32, 20), stone), ux + 0.2, M1 - 0.22, 0.66));
      u.done();
      // p27: study desk + upholstered chair at the south end of the west wall
      const d = unit(`${id}_desk`), d0 = Y0 + 0.1, d1 = M0 - 0.15, dc = (d0 + d1) / 2, dx = X0 + 0.55;
      d.rb(walnut, X0 + 0.005, d0, 0.72, dx, d1, 0.76, 0.008);
      d.box(walnut, X0 + 0.005, d0, 0.6, dx - 0.04, d1, 0.72);
      d.box(carcassGap(), dx - 0.041, dc - 0.002, 0.61, dx - 0.038, dc + 0.002, 0.71);
      for (const yy of [d0 + 0.03, d1 - 0.03]) d.add(at(cyl(0.012, 0.012, 0.72, brass, 12), dx - 0.03, yy, 0.36));
      d.add(at(books([[0.26, 0.2, 0.03, 0xe6dfd2, 0.1], [0.22, 0.17, 0.025, 0x2f5f8a, -0.05]]), X0 + 0.2, d0 + 0.2, 0.76, 0.2));
      const lampArm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(P(X0 + 0.12, d1 - 0.15, 0.76), P(X0 + 0.12, d1 - 0.15, 1.15), P(X0 + 0.3, d1 - 0.2, 1.12)), 16, 0.006, 8), brass);
      d.add(lampArm); d.add(at(cyl(0.06, 0.07, 0.02, brass, 24), X0 + 0.12, d1 - 0.15, 0.77));
      d.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 12), opal), X0 + 0.3, d1 - 0.2, 1.08));
      d.done();
      const ch = unit(`${id}_desk_chair`), g = new THREE.Group();
      for (const [lx, lz] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]]) lb(g, brass, lx - 0.012, lx + 0.012, 0, 0.45, lz - 0.012, lz + 0.012, 0.004);
      lb(g, uph, -0.24, 0.24, 0.43, 0.52, -0.23, 0.24, 0.03);
      lb(g, uph, -0.24, 0.24, 0.5, 0.88, -0.26, -0.18, 0.035);
      g.position.copy(P(X0 + 0.85, dc, 0)); g.rotation.y = -Math.PI / 2; ch.add(g); ch.done();
    }
    // easy chairs + drum table under the north wall, corner plant
    const [c1, c2] = cfg.chairs, tx = (c1 + c2) / 2;
    club(`${id}_chair2_1`, c1, Y1 - 0.45, 0, true);
    club(`${id}_chair2_2`, c2, Y1 - 0.45, 0, true);
    {
      const u = unit(`${id}_table2`), y = Y1 - 0.4;
      u.add(at(lathe([[0, 0], [0.19, 0], [0.19, 0.48], [0, 0.48]], walnut, 40), tx, y, 0));
      u.add(at(cyl(0.2, 0.2, 0.02, slab, 40), tx, y, 0.49));
      u.add(at(cyl(0.192, 0.192, 0.01, brass, 40), tx, y, 0.475));
      u.add(at(books([[0.2, 0.15, 0.025, 0xe6dfd2, 0.3]]), tx, y, 0.5, 0.4));
      u.done();
    }
    plant(`${id}_plant2`, X0 + 0.28, Y1 - 0.3);
    for (const [kind, wall, oid] of cfg.windows) (kind === 'blind' ? blind : curtains)(`${id}_${oid}_dress`, B, wall, oid);
  }
  bedroom('bed2', { BY: 3.65, chairs: [11.45, 12.75], windows: [['blind', 's', 'bed2_window']],
    pal: { duvet: '#93a6b3', uph: '#aab6bd', accent: '#c9b79c', rug: '#cfc6b8', rugBorder: '#8f8478', art: ['#ece6db', '#93a6b3', '#c99a5c', '#3a3431'], artKind: 'blobs' } });
  bedroom('bed3', { BY: 3.85, chairs: [2.75, 3.95], windows: [['curtains', 's', 'bed3_slider'], ['blind', 'w', 'bed3_window']],
    pal: { duvet: '#ebe6dc', uph: '#5f7f80', accent: '#b5653f', rug: '#c9d0cf', rugBorder: '#5f7f80', art: ['#ece6db', '#5f7f80', '#b5653f', '#d8b27a'], artKind: 'arcs' } });

  // ================================================================ CLOSETS 2 + 3: L-shaped walnut wardrobes
  function run(u, x0, y0, x1, y1, front, top = 2.75) {
    u.box(walnut, x0, y0, 0.08, x1, y1, top);
    const along = front === 'n' || front === 's', a0 = along ? x0 : y0, a1 = along ? x1 : y1;
    const f = { n: y1, s: y0, e: x1, w: x0 }[front], out = (front === 'n' || front === 'e') ? 1 : -1;
    const B = (p, q, d0, d1, z0, z1, m) => along ? u.box(m, p, f + out * d0, z0, q, f + out * d1, z1) : u.box(m, f + out * d0, p, z0, f + out * d1, q, z1);
    B(a0, a1, -0.04, -0.6, 0, 0.08, sofaPlinth);
    const n = Math.max(1, Math.round((a1 - a0) / 0.5));
    for (let k = 1; k < n; k++) { const s = a0 + ((a1 - a0) * k) / n; B(s - 0.002, s + 0.002, -0.001, 0.002, 0.1, top - 0.02, carcassGap()); if (k % 2) for (const d of [-0.04, 0.028]) B(s + d, s + d + 0.012, 0, 0.025, 0.95, 1.55, brass); }
    B(a0, a1, -0.001, 0.002, 2.248, 2.252, carcassGap());                 // loft line
    B(a0 + 0.02, a1 - 0.02, 0, 0.02, top - 0.006, top, LEDsoft);
  }
  function fullMirror(name, r, wall, c) {
    const u = unit(name), g = new THREE.Group(), w = 0.5, h = 1.8;
    lb(g, brass, -w / 2 - 0.02, w / 2 + 0.02, 0.1, 0.14 + h, 0, 0.025);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mirrorMat()); m.position.set(0, 0.12 + h / 2, 0.026); g.add(m);
    g.userData.mirrorFor = r.id; u.add(onWall(g, r, wall, c)); const done = u.done(); done.userData.mirrorFor = r.id;
  }
  { const C3 = R('closet3'); if (C3) { const u = unit('closet3_wardrobe2'); run(u, C3.x0, C3.y1 - 0.6, C3.x1, C3.y1, 's'); run(u, C3.x1 - 0.6, C3.y0 + 0.07, C3.x1, C3.y1 - 0.6, 'w'); u.done(); fullMirror('closet3_mirror', C3, 'w', C3.y0 + 0.36); } }
  { const C2 = R('closet2'); if (C2) { const u = unit('closet2_wardrobe2'); run(u, C2.x0, C2.y1 - 0.6, C2.x1, C2.y1, 's'); run(u, C2.x0, C2.y0 + 0.07, C2.x0 + 0.6, C2.y1 - 0.6, 'e'); u.done(); fullMirror('closet2_mirror', C2, 'e', C2.y0 + 0.36); } }

  // ================================================================ TOILETS
  const halo = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(1.8), side: THREE.DoubleSide });
  const basinPts = [[0, 0], [0.11, 0], [0.17, 0.03], [0.185, 0.1], [0.18, 0.13], [0.17, 0.13], [0.165, 0.1], [0.11, 0.035], [0, 0.035]].map(([x, y]) => new THREE.Vector2(x, y));
  function vanity(name, r, wall, c, w = 1.0) {
    const u = unit(name), g = new THREE.Group(), VZ = 0.82, D = 0.5;
    lb(g, walnut, -w / 2, w / 2, VZ - 0.4, VZ, 0, D - 0.02, 0.006);
    lb(g, carcassGap(), -0.002, 0.002, VZ - 0.39, VZ - 0.01, D - 0.021, D - 0.018);
    for (const s of [-1, 1]) lb(g, brass, s * 0.05 - 0.006, s * 0.05 + 0.006, VZ - 0.16, VZ - 0.04, D - 0.02, D);
    lb(g, slab, -w / 2 - 0.01, w / 2 + 0.01, VZ, VZ + 0.03, 0, D + 0.01, 0.004);
    lb(g, LEDsoft, -w / 2 + 0.05, w / 2 - 0.05, VZ - 0.403, VZ - 0.4, 0.05, D - 0.06);
    const b = new THREE.Mesh(new THREE.LatheGeometry(basinPts, 64), ceramic); b.position.set(0, VZ + 0.03, 0.27); g.add(b);
    const sp = cyl(0.011, 0.011, 0.19, brass, 16); sp.rotation.x = Math.PI / 2; sp.position.set(0, 1.05, 0.095); g.add(sp);
    const kn = cyl(0.022, 0.022, 0.03, brass, 20); kn.rotation.x = Math.PI / 2; kn.position.set(0.12, 1.02, 0.015); g.add(kn);
    // round mirror with a warm halo
    const mr = Math.min(0.34, w * 0.36);
    const ring = new THREE.Mesh(new THREE.RingGeometry(mr, mr + 0.04, 64), halo); ring.position.set(0, 1.6, 0.004); g.add(ring);
    const bk = cyl(mr - 0.01, mr - 0.01, 0.02, blackMetal, 48); bk.rotation.x = Math.PI / 2; bk.position.set(0, 1.6, 0.012); g.add(bk);
    const mm = new THREE.Mesh(new THREE.CircleGeometry(mr, 64), mirrorMat()); mm.position.set(0, 1.6, 0.023); g.add(mm);
    // styling
    if (w >= 0.8) {
      for (let k = 0; k < 2; k++) lb(g, k ? charcoal : linen, w / 2 - 0.28, w / 2 - 0.08, VZ + 0.03 + k * 0.04, VZ + 0.07 + k * 0.04, 0.12, 0.38, 0.015);
      const soap = cyl(0.028, 0.028, 0.15, new THREE.MeshStandardMaterial({ color: 0x2b2826, roughness: 0.3 }), 20); soap.position.set(-w / 2 + 0.15, VZ + 0.105, 0.2); g.add(soap);
    }
    g.userData.mirrorFor = r.id; u.add(onWall(g, r, wall, c)); const o = u.done(); o.userData.mirrorFor = r.id;
    // bath mat in front
    const mat = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.9, w), 0.012, 0.5), new THREE.MeshStandardMaterial({ color: 0x8e8b86, roughness: 1, normalMap: boucleN }));
    const gm = new THREE.Group(); mat.position.set(0, 0.006, D + 0.35); gm.add(mat); const um = unit(`${name}_mat`); um.add(onWall(gm, r, wall, c)); um.done();
    const l = new THREE.PointLight(0xffcf96, 0, 2.6, 2); const lp = new THREE.Group(); lp.position.set(0, 1.55, 0.5); const tmp = onWall(new THREE.Group(), r, wall, c); tmp.add(lp); tmp.updateMatrixWorld(true);
    l.position.copy(lp.getWorldPosition(new THREE.Vector3())); lights.add(l); extraLights.push([l, 0.8, 1.2]);
  }
  function wc(name, r, wall, c) {
    const u = unit(name), g = new THREE.Group(), white = material('fixture_white');
    lb(g, white, -0.18, 0.18, 0.2, 0.46, 0, 0.54, 0.12);                           // wall-hung pan
    lb(g, white, -0.185, 0.185, 0.46, 0.5, 0.03, 0.53, 0.016);                     // seat + lid
    lb(g, blackMetal, -0.12, 0.12, 0.96, 1.12, 0, 0.012, 0.004);                    // concealed-cistern flush plate
    for (const s of [-1, 1]) lb(g, brass, s * 0.04 - 0.035, s * 0.04 + 0.035, 1.02, 1.06, 0.012, 0.018, 0.003);
    lb(g, steel, 0.32, 0.36, 0.55, 0.62, 0, 0.05, 0.01);                            // health faucet
    const hose = cyl(0.008, 0.008, 0.16, steel, 8); hose.position.set(0.34, 0.68, 0.04); g.add(hose);
    lb(g, brass, -0.42, -0.3, 0.72, 0.74, 0, 0.09, 0.008);                          // paper holder
    const roll = cyl(0.05, 0.05, 0.1, new THREE.MeshStandardMaterial({ color: 0xf5f3ef, roughness: 0.9 }), 24); roll.rotation.z = Math.PI / 2; roll.position.set(-0.36, 0.69, 0.07); g.add(roll);
    u.add(onWall(g, r, wall, c)); u.done();
  }
  // shower: tray, brass linear drain, glass panels (plan boxes), rain head in the false ceiling, mixer on a wall, ledge + bottles
  function shower(name, x0, y0, x1, y1, glass, head, mixer) {
    const u = unit(name), tileM = material('tile_charcoal_wall');
    u.box(tileM, x0 + 0.01, y0 + 0.01, 0, x1 - 0.01, y1 - 0.01, 0.012);
    u.box(brass, x0 + 0.12, y0 + 0.06, 0.012, x1 - 0.12, y0 + 0.1, 0.015);
    for (const gpan of glass) { u.box(showerGlass, ...gpan.slice(0, 2), 0.012, ...gpan.slice(2, 4), 2.1); u.box(blackMetal, gpan[0] - 0.006, gpan[1] - 0.006, 2.1, gpan[2] + 0.006, gpan[3] + 0.006, 2.125); }
    u.box(blackMetal, head[0] - 0.15, head[1] - 0.15, FC - 0.012, head[0] + 0.15, head[1] + 0.15, FC);
    const [mx, my, mw] = mixer;                                                       // [x, y, 'w'|'e'|'n'|'s'] plate on a wall
    if (mw === 'w' || mw === 'e') { const s = mw === 'w' ? 1 : -1; u.box(blackMetal, mx, my - 0.07, 0.98, mx + s * 0.014, my + 0.07, 1.2); u.box(brass, mx + s * 0.014, my - 0.02, 1.06, mx + s * 0.05, my + 0.02, 1.1); u.box(blackMetal, mx, my + 0.2, 0.95, mx + s * 0.025, my + 0.23, 1.6); }
    else { const s = mw === 's' ? 1 : -1; u.box(blackMetal, mx - 0.07, my, 0.98, mx + 0.07, my + s * 0.014, 1.2); u.box(brass, mx - 0.02, my + s * 0.014, 1.06, mx + 0.02, my + s * 0.05, 1.1); u.box(blackMetal, mx + 0.2, my, 0.95, mx + 0.23, my + s * 0.025, 1.6); }
    u.done();
  }
  function towelRail(name, r, wall, c) {
    const u = unit(name), g = new THREE.Group();
    lb(g, brass, -0.3, 0.3, 1.14, 1.16, 0.08, 0.1, 0.008);
    for (const s of [-1, 1]) lb(g, brass, s * 0.29 - 0.01, s * 0.29 + 0.01, 1.14, 1.16, 0, 0.09, 0.004);
    lb(g, linen, -0.22, 0.22, 0.62, 1.17, 0.065, 0.08, 0.006); lb(g, linen, -0.22, 0.22, 0.8, 1.17, 0.1, 0.115, 0.006);
    u.add(onWall(g, r, wall, c)); u.done();
  }
  { const T4 = R('toilet4'); if (T4) {                                            // p27: vanity west, WC east (south of the door), shower across the north end
    vanity('toilet4_vanity2', T4, 'w', 15.65, 1.0); wc('toilet4_wc2', T4, 'e', 14.85);
    shower('toilet4_shower2', T4.x0, 16.45, T4.x1, T4.y1, [[T4.x0, 16.445, 13.75, 16.455]], [13.48, 17.0], [T4.x0 + 0.008, 17.0, 'w']);
    towelRail('toilet4_towel2', T4, 's', 13.25); } }
  { const T3 = R('toilet3'); if (T3) {                                            // WC on the south wall, shower in the south-east corner, vanity on the east wall
    wc('toilet3_wc2', T3, 's', 6.45); vanity('toilet3_vanity2', T3, 'e', 3.8, 1.0);
    shower('toilet3_shower2', 7.25, T3.y0, T3.x1, 2.95, [[7.45, 2.945, T3.x1, 2.955]], [7.75, 2.42], [T3.x1 - 0.008, 2.42, 'e']);
    towelRail('toilet3_towel2', T3, 'w', 3.6); } }
  { const T2 = R('toilet2'); if (T2) {                                            // mirror image of toilet 3 across the shared wall
    wc('toilet2_wc2', T2, 's', 10.05); vanity('toilet2_vanity2', T2, 'w', 3.8, 1.0);
    shower('toilet2_shower2', T2.x0, T2.y0, 9.37, 2.95, [[T2.x0, 2.945, 9.17, 2.955]], [8.87, 2.42], [T2.x0 + 0.008, 2.42, 'w']);
    towelRail('toilet2_towel2', T2, 'e', 3.6); } }
  { const PW = R('powder'); if (PW) { vanity('powder_vanity2', PW, 'n', 13.05, 0.9); wc('powder_wc2', PW, 'e', 13.55); towelRail('powder_towel2', PW, 'w', 13.1); } }
  { const MT = R('maidtoi'); if (MT) { vanity('maidtoi_basin', MT, 'w', 9.9, 0.5);
    const u = unit('maidtoi_shower'); u.box(brass, 24.9, MT.y0 + 0.1, 0.0, 25.4, MT.y0 + 0.14, 0.004);
    u.box(blackMetal, 25.15 - 0.07, MT.y0 + 0.005, 0.98, 25.15 + 0.07, MT.y0 + 0.02, 1.2); u.box(blackMetal, 25.4, MT.y0 + 0.005, 0.95, 25.43, MT.y0 + 0.03, 1.7); u.done(); } }

  // ================================================================ MAID ROOM
  { const M = R('maid'); if (M) {
    const lam = material('oak_pale'), u = unit('maid_wardrobe');
    u.box(lam, M.x0, M.y0 + 0.05, 0.08, M.x0 + 0.45, 12.5, 2.4); u.box(sofaPlinth, M.x0, M.y0 + 0.05, 0, M.x0 + 0.42, 12.5, 0.08);
    for (let k = 1; k < 4; k++) { const s = M.y0 + 0.05 + ((12.5 - M.y0 - 0.05) * k) / 4; u.box(carcassGap(), M.x0 + 0.449, s - 0.002, 0.1, M.x0 + 0.452, s + 0.002, 2.38); }
    for (const yy of [11.3, 11.95]) u.box(blackMetal, M.x0 + 0.45, yy, 0.9, M.x0 + 0.47, yy + 0.012, 1.4);
    u.done();
    const b = unit('maid_bed'), x0 = M.x1 - 0.95, x1 = M.x1 - 0.02, y0 = M.y0 + 0.05, y1 = y0 + 1.95, bedW = material('bedding_white');
    b.rb(lam, x0, y0, 0.1, x1, y1, 0.3, 0.01); b.box(sofaPlinth, x0 + 0.05, y0 + 0.05, 0, x1 - 0.05, y1 - 0.05, 0.1);
    b.rb(bedW, x0 + 0.02, y0 + 0.02, 0.3, x1 - 0.02, y1 - 0.02, 0.48, 0.04);
    b.rb(material('throw_sand'), x0 - 0.02, y0 - 0.02, 0.26, x1 + 0.0, y0 + 1.2, 0.5, 0.05);
    b.rb(bedW, x0 + 0.1, y1 - 0.45, 0.48, x1 - 0.1, y1 - 0.08, 0.6, 0.05);
    b.box(lam, x0 - 0.02, y1, 0.1, x1, y1 + 0.04, 0.9);                              // headboard panel at the door end
    b.done();
    const wl = unit('maid_lamp'); wl.box(brass, M.x1 - 0.02, y1 - 0.25, 1.25, M.x1, y1 - 0.15, 1.35); wl.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 12), opal), M.x1 - 0.1, y1 - 0.2, 1.3)); wl.done();
  } }

  // ================================================================ SIT-OUTS
  function outSofa(name, xa, xb, yb, s) {
    const u = unit(name), D = 0.9, r = (mat, a0, a1, d0, d1, z0, z1, rad) => u.rb(mat, a0, yb + s * d0, z0, a1, yb + s * d1, z1, rad);
    for (const [lx, ld] of [[xa + 0.05, 0.05], [xb - 0.05, 0.05], [xa + 0.05, D - 0.05], [xb - 0.05, D - 0.05]]) u.add(at(cyl(0.025, 0.02, 0.14, teakOut, 12), lx, yb + s * ld, 0.07));
    r(teakOut, xa, xb, 0, D, 0.14, 0.24, 0.012);
    r(teakOut, xa, xb, 0, 0.08, 0.24, 0.72, 0.012);
    r(teakOut, xa, xa + 0.08, 0, D, 0.24, 0.6, 0.012); r(teakOut, xb - 0.08, xb, 0, D, 0.24, 0.6, 0.012);
    const a = xa + 0.08, b = xb - 0.08;
    for (let i = 0; i < 3; i++) { const p = a + ((b - a) * i) / 3, q = a + ((b - a) * (i + 1)) / 3; r(sofaFab, p + 0.004, q - 0.004, 0.08, D + 0.01, 0.24, 0.4, 0.045); r(sofaFab, p + 0.006, q - 0.006, 0.08, 0.26, 0.38, 0.74, 0.06); }
    const yaw = s > 0 ? Math.PI : 0;
    [[a + 0.3, cushOlive], [b - 0.3, cushRust]].forEach(([x, m]) => cushion(u, m, x, yb + s * 0.33, 0.58, yaw, 0.42, 0.3, 0.06));
    u.done();
  }
  function roundTable(name, x, y, r, h, top = stone) {
    const u = unit(name);
    u.add(at(cyl(r, r, 0.035, top, 48), x, y, h - 0.0175));
    u.add(at(cyl(r * 0.35, r * 0.4, 0.02, teakOut, 32), x, y, 0.01));
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; const leg = cyl(0.02, 0.02, h - 0.04, teakOut, 10); leg.position.copy(P(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, (h - 0.04) / 2)); leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); u.add(leg); }
    u.done();
  }
  function outChair(name, x, y, yaw) {
    const u = unit(name), g = new THREE.Group();
    for (const [lx, lz] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]]) lb(g, teakOut, lx - 0.02, lx + 0.02, 0, 0.45, lz - 0.02, lz + 0.02, 0.006);
    lb(g, teakOut, -0.23, 0.23, 0.42, 0.45, -0.23, 0.23, 0.006);
    lb(g, sofaFab, -0.21, 0.21, 0.45, 0.52, -0.2, 0.22, 0.025);
    lb(g, sofaFab, -0.2, 0.2, 0.55, 0.86, -0.21, -0.15, 0.03);                      // p27: upholstered chairs - back cushion
    for (let k = 0; k < 3; k++) lb(g, teakOut, -0.22, 0.22, 0.58 + k * 0.1, 0.64 + k * 0.1, -0.23, -0.21, 0.006);
    for (const s of [-1, 1]) lb(g, teakOut, s * 0.2 - 0.02, s * 0.2 + 0.02, 0.45, 0.88, -0.23, -0.19, 0.006);
    g.position.copy(P(x, y, 0)); g.rotation.y = yaw; u.add(g); u.done();
  }
  function hedge(name, x0, y0, x1, y1, h = 0.45) {
    const u = unit(name);
    const [c, g] = canvas(256, 256); g.fillStyle = '#3f5a2f'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '120,160,80' : '20,40,15'},${0.3 + rnd() * 0.5})`; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 2 + rnd() * 4, 0, 6.28); g.fill(); }
    const t = ctex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, (x1 - x0) / 0.5), Math.max(1, (y1 - y0) / 0.5));
    const leaf = new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
    u.box(material('stone_warm'), x0, y0, 0, x1, y1, h);                            // planter box
    const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0 - 0.04, 0.38, y1 - y0 - 0.04, 3, 0.12), leaf); u.add(at(m, (x0 + x1) / 2, (y0 + y1) / 2, h + 0.17));
    u.done();
  }
  { const S = R('sitout_w'); if (S && club) {                                      // p27: sofa on the south side + two angled armchairs round a coffee table; a pair of chairs at the north end
    rug('sitout_w_rug2', 0.6, 3.7, 7.7, 9.95, '#c4b49c', '#8f7b62', 0.3);
    outSofa('sitout_w_sofa2', 1.0, 3.3, S.y0 + 0.05, 1);
    roundTable('sitout_w_ctable', 2.15, 8.85, 0.45, 0.4);
    club('sitout_w_chair2_1', 0.85, 8.5, face(0.85, 8.5, 2.15, 8.85), true);
    club('sitout_w_chair2_2', 3.45, 8.5, face(3.45, 8.5, 2.15, 8.85), true);
    club('sitout_w_chair2_3', 1.45, 11.55, face(1.45, 11.55, 2.15, 10.2), true);
    club('sitout_w_chair2_4', 2.85, 11.55, face(2.85, 11.55, 2.15, 10.2), true);
    roundTable('sitout_w_side2', 2.15, 12.08, 0.2, 0.5);
    plant('sitout_w_plant2', 0.45, 7.4, 1.6, darkBronze); plant('sitout_w_plant3', 0.45, 12.1, 1.4, darkBronze); plant('sitout_w_plant4', 3.78, 12.15, 1.5, darkBronze);
  } }
  { const S = R('sitout_s'); if (S) {                                              // p27: 6-seat table, a second table with two stools, hedge along the outer edge
    hedge('sitout_s_hedge', S.x0 + 0.05, S.y0 + 0.02, S.x1 - 0.05, S.y0 + 0.42);
    const TX = 15.85, TY = 2.4, u = unit('sitout_s_table2');
    u.rb(teakOut, TX - 0.5, TY - 1.0, 0.72, TX + 0.5, TY + 1.0, 0.76, 0.008);
    for (const [lx, ly] of [[-0.42, -0.92], [0.42, -0.92], [-0.42, 0.92], [0.42, 0.92]]) u.box(teakOut, TX + lx - 0.035, TY + ly - 0.035, 0, TX + lx + 0.035, TY + ly + 0.035, 0.72);
    u.add(at(vaseStems(0.22, 0.07, ceramic, 6), TX, TY, 0.76));
    for (const dy of [-0.5, 0.5]) { const c = kit.candle(0.12, 0.16); u.add(at(c, TX + 0.12, TY + dy, 0.76)); kit.candleFlames.push(c.userData.flame); }
    u.done();
    for (const y of [TY - 0.45, TY + 0.45]) { outChair(`sitout_s_chair2_w${y}`, TX - 0.72, y, Math.PI / 2); outChair(`sitout_s_chair2_e${y}`, TX + 0.72, y, -Math.PI / 2); }
    outChair('sitout_s_chair2_s', TX, TY - 1.38, Math.PI); outChair('sitout_s_chair2_n', TX, TY + 1.38, 0);
    const b = unit('sitout_s_bar'), BX = 18.15, BY0 = 1.4, BY1 = 3.3;
    b.rb(teakOut, BX - 0.3, BY0, 0.72, BX + 0.3, BY1, 0.76, 0.008);
    for (const ly of [BY0 + 0.06, BY1 - 0.06]) b.box(teakOut, BX - 0.26, ly - 0.03, 0, BX + 0.26, ly + 0.03, 0.72);
    b.add(at(vaseStems(0.3, 0.08, darkBronze, 5), BX, BY1 - 0.35, 0.76));
    b.done();
    for (const [nm, x, y] of [['1', BX - 0.6, 1.9], ['2', BX + 0.6, 2.75]]) { const st = unit(`sitout_s_stool_${nm}`); st.add(at(cyl(0.2, 0.2, 0.06, sofaFab, 32), x, y, 0.44)); st.add(at(cyl(0.16, 0.19, 0.41, teakOut, 32), x, y, 0.205)); st.done(); }
    plant('sitout_s_plant2', 19.05, 3.95, 1.6, darkBronze);
  } }

  // ================================================================ BALCONIES
  { const Bw = R('balc_w1'); if (Bw && club) {                                     // drawing-room balcony: a pair of chairs looking out, planters at the ends
    club('balc_w1_chair_1', 0.92, 14.55, -Math.PI / 2, true); club('balc_w1_chair_2', 0.92, 15.75, -Math.PI / 2, true);
    roundTable('balc_w1_table', 0.95, 15.15, 0.2, 0.5);
    plant('balc_w1_plant_1', 0.5, 12.9, 1.4, darkBronze); plant('balc_w1_plant_2', 0.5, 17.35, 1.4, darkBronze);
  } }
  { const Bb = R('balc_w2'); if (Bb) hedge('balc_w2_planter', Bb.x0 + 0.08, 4.6, Bb.x1 - 0.1, Bb.y1 - 0.05, 0.5); }
  { const Bs = R('balc_s1'); if (Bs && club) { club('balc_s1_chair', 5.2, 0.95, face(5.2, 0.95, 3.0, 0.95), true); roundTable('balc_s1_table', 4.55, 1.0, 0.2, 0.5); plant('balc_s1_plant', 0.45, 0.5, 1.4, darkBronze); } }
  { const Bs = R('balc_s2'); if (Bs) {                                             // bed 2 balcony: landscaped strip, hedge rows along both edges on a lawn
    const u = unit('balc_s2_lawn'), [c, g] = canvas(256, 256); g.fillStyle = '#5b7a3a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '140,180,90' : '30,55,20'},${0.3 + rnd() * 0.4})`; g.fillRect(rnd() * 256, rnd() * 256, 1, 2 + rnd() * 3); }
    const t = ctex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 3);
    const m = new THREE.Mesh(new THREE.BoxGeometry(Bs.x1 - Bs.x0 - 0.1, 0.03, Bs.y1 - Bs.y0 - 0.1), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    u.add(at(m, (Bs.x0 + Bs.x1) / 2, (Bs.y0 + Bs.y1) / 2, 0.015)); u.done();
    hedge('balc_s2_hedge_s', Bs.x0 + 0.05, Bs.y0 + 0.03, Bs.x1 - 0.05, Bs.y0 + 0.4, 0.4);
    hedge('balc_s2_hedge_n', Bs.x0 + 0.05, Bs.y1 - 0.38, Bs.x1 - 0.05, Bs.y1 - 0.03, 0.4);
  } }

  // ---------------------------------------------------------------- mirrors: one cube capture per room on first visit
  const done = {}, rts = {};
  function refresh(roomId, renderer, scene, force) {
    if (done[roomId] && !force) return;
    const owners = groups.furniture.children.filter((o) => o.userData.mirrorFor === roomId);
    if (!owners.length) return;
    done[roomId] = true;
    const r = R(roomId), rt = rts[roomId] ||= new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.05, 30, rt);
    cam.position.copy(P((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 1.55));
    owners.forEach((o) => { o.visible = false; }); cam.update(renderer, scene); owners.forEach((o) => { o.visible = true; });
    owners.forEach((o) => o.traverse((m) => { if (m.isMesh && mirrors.includes(m.material) && m.material.envMap !== rt.texture) { m.material.envMap = rt.texture; m.material.needsUpdate = true; } }));
  }
  const mirrorRooms = () => [...new Set(groups.furniture.children.map((o) => o.userData.mirrorFor).filter((id) => id && R(id)))];
  return { refresh, mirrorRooms };
}
