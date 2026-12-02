// Living + dining hall, drawing room, TV lounge and bedroom 4, after the brochure:
//  p30 specs   - imported marble flooring / skirting (Botticino-style ivory marble, see make_kitchen_textures.py), gypsum
//                ceiling boxing (cove trays in interior.js), aluminium double-glazed sliders to the sit-outs.
//  p27 plan    - LIVING: white U-shaped sectional facing north, brown shag rug, two walnut coffee tables (books, objects),
//                walnut console on the north wall.  DINING: white 10-seater (4 + 4 + 2 ends) with grey upholstered chairs,
//                black centre runner with brass pieces, white plates, light-grey rug, sideboard on the north wall.
//  Detailing (not drawn on the plan, kept in the brochure's warm-wood / brass / marble language of p08-p09):
//                fluted walnut + bookmatched marble feature wall with a floating console, art over the sofa, brass ring
//                chandelier, linear opal-globe chandelier over the table, round brass mirror, art with a picture light,
//                sheer + drape curtains on the dining slider.
// Plan metres (x east, y north, z up). Everything sits in groups.furniture (hidden in "As handed over").

export function createRoomLiving(ctx) {
  const { THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan, mats } = ctx;
  const R = (id) => { const r = plan.rooms.find((q) => q.id === id); if (!r) return null;
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    return { id, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  const L = R('living'), D = R('dining');
  const lights = new THREE.Group();
  if (!L || !D) return { lights, setLevel() {} };
  const H = plan.wall_height, CZ = H - 0.25;

  let seed = 41;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shade = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = !m.material.isMeshBasicMaterial && !m.material.transparent; m.receiveShadow = true; } }); return o; };
  const cyl = (r0, r1, h, mat, seg = 24) => new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat);
  const lathe = (pts, mat, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);
  /** rounded box from plan extents */
  const rbGeo = (x0, y0, z0, x1, y1, z1, r) => {
    const w = x1 - x0, d = y1 - y0, h = z1 - z0;
    const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4, h / 2 - 1e-4));
    g.translate(...P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).toArray());
    return g;
  };
  const at = (o, x, y, z, ry = 0) => { o.position.copy(P(x, y, z)); o.rotation.y = ry; return o; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const ctex = (c, rep = 0) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t; };

  // ---------------------------------------------------------------- materials
  const { linen, blackMetal, brass, ceramic, leafMat, charcoal } = mats;
  const walnut = material('teak');                     // one warm satin walnut veneer for every piece (plan: warm orange-walnut)
  const srgb = (hex) => new THREE.Color(hex);
  const boucleN = material('uph_boucle').normalMap;
  const sofaFab = new THREE.MeshStandardMaterial({ color: srgb('#e9e3d8'), roughness: 0.96, normalMap: boucleN, normalScale: new THREE.Vector2(0.7, 0.7) });
  const sofaPlinth = new THREE.MeshStandardMaterial({ color: srgb('#2b2622'), roughness: 0.8 });
  const chairFab = new THREE.MeshStandardMaterial({ color: srgb('#7b7a77'), roughness: 0.95, normalMap: boucleN, normalScale: new THREE.Vector2(0.6, 0.6) });
  const cushRust = material('throw_rust'), cushSand = material('throw_sand'), cushOlive = material('uph_linen_olive');
  const cushTaupe = new THREE.MeshStandardMaterial({ color: srgb('#8a7766'), roughness: 0.95, normalMap: boucleN });
  const slab = material('slab_calacatta');
  const darkBronze = new THREE.MeshStandardMaterial({ color: srgb('#3a2d24'), roughness: 0.38, metalness: 0.75 });
  const LED = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(2.2) });
  const LEDsoft = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.52).multiplyScalar(1.3) });
  const opal = new THREE.MeshStandardMaterial({ color: 0xfaf3e6, emissive: new THREE.Color(1, 0.78, 0.5), emissiveIntensity: 0.6, roughness: 0.35 });
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.22).multiplyScalar(3) });
  const wax = new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.6 });
  const glassClear = new THREE.MeshPhysicalMaterial({ color: 0xf2f6f4, roughness: 0.03, transparent: true, opacity: 0.28, depthWrite: false });
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.18 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd2d0cc, roughness: 0.25, metalness: 1 });
  const stone = new THREE.MeshStandardMaterial({ color: srgb('#9c938a'), roughness: 0.7 });
  const petal = new THREE.MeshStandardMaterial({ color: srgb('#f4f0e8'), roughness: 0.7, side: THREE.DoubleSide });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xdcdcda, roughness: 0.03, metalness: 1 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x8b6d4e, roughness: 0.9 });
  const lampShades = [], ledRings = [], candleFlames = [];

  // shag rug: mottled taupe-brown (p27 living rug), light grey textured (p27 dining rug)
  function rugTex(base, spread, n) {
    const [c, g] = canvas(512, 512); g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < n; i++) {
      const v = (rnd() - 0.5) * spread, x = rnd() * 512, y = rnd() * 512, a = rnd() * Math.PI;
      g.strokeStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 245 : 0},${v > 0 ? 230 : 0},${Math.abs(v)})`;
      g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); g.stroke();
    }
    return ctex(c, 1);
  }
  const rugShag = material('rug_brown').clone();
  rugShag.color.set(0xffffff); rugShag.map = rugTex('#5a4636', 0.55, 30000); rugShag.roughness = 1;
  if (rugShag.normalScale) rugShag.normalScale.set(2.2, 2.2);
  const rugGrey = material('rug_light').clone();
  rugGrey.color.set(0xffffff); rugGrey.map = rugTex('#c3beb5', 0.25, 16000); rugGrey.roughness = 1;

  // abstract canvases (warm earth palette, gold leaf)
  function artTex(w, h, pal, kind) {
    const [c, g] = canvas(Math.round(512 * w / h), 512), W = c.width, Hh = c.height;
    g.fillStyle = pal[0]; g.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.035})`; g.fillRect(rnd() * W, rnd() * Hh, 2 + rnd() * 6, 1 + rnd() * 3); }
    if (kind === 'arcs') {
      for (let i = 0; i < 5; i++) {
        g.strokeStyle = pal[1 + (i % (pal.length - 1))]; g.globalAlpha = 0.75; g.lineWidth = 18 + rnd() * 50; g.lineCap = 'round';
        g.beginPath(); g.arc(W * (0.2 + rnd() * 0.6), Hh * (0.6 + rnd() * 0.6), Hh * (0.3 + rnd() * 0.4), Math.PI * (1.05 + rnd() * 0.2), Math.PI * (1.6 + rnd() * 0.35)); g.stroke();
      }
    } else {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = pal[1 + (i % (pal.length - 1))]; g.globalAlpha = 0.6 + rnd() * 0.3;
        g.beginPath(); const cx = W * (0.15 + rnd() * 0.7), cy = Hh * (0.2 + rnd() * 0.6), r = Hh * (0.12 + rnd() * 0.25);
        for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2, rr = r * (0.85 + rnd() * 0.3); g.lineTo(cx + Math.cos(a) * rr * 1.2, cy + Math.sin(a) * rr); }
        g.fill();
      }
    }
    g.globalAlpha = 0.9; g.strokeStyle = '#c9a25e'; g.lineWidth = 3;          // gold-leaf line
    g.beginPath(); g.moveTo(W * 0.08, Hh * (0.3 + rnd() * 0.4)); g.bezierCurveTo(W * 0.4, Hh * rnd(), W * 0.6, Hh * rnd(), W * 0.92, Hh * (0.3 + rnd() * 0.4)); g.stroke();
    g.globalAlpha = 1;
    return new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 0.85 });
  }

  // ---------------------------------------------------------------- builders
  function unit(name) {
    const lists = new Map(), g = new THREE.Group(); g.name = name;
    return {
      g,
      box(mat, x0, y0, z0, x1, y1, z1) {
        if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0]; if (z1 < z0) [z0, z1] = [z1, z0];
        if (!lists.has(mat)) lists.set(mat, []); lists.get(mat).push(planBox(x0, y0, z0, x1, y1, z1).toNonIndexed());
      },
      rb(mat, x0, y0, z0, x1, y1, z1, r = 0.03) {
        if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0];
        if (!lists.has(mat)) lists.set(mat, []); lists.get(mat).push(rbGeo(x0, y0, z0, x1, y1, z1, r).toNonIndexed());
      },
      add(o) { g.add(o); return o; },
      done() {
        for (const [mat, list] of lists) g.add(new THREE.Mesh(worldUV(mergeGeometries(list), mat.userData?.scale ?? 0.5), mat));
        groups.furniture.add(shade(g)); return g;
      },
    };
  }
  // scatter cushion (soft, pinched corners)
  function cushionGeo(w, h, t) {
    const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const px = Math.sign(x) * Math.pow(Math.abs(x), 0.45), py = Math.sign(y) * Math.pow(Math.abs(y), 0.45);
      p.setXYZ(i, px * w / 2, py * h / 2 * (1 - 0.06 * (1 - py * py) * Math.abs(px)), z * t / 2 * Math.pow(1 - Math.min(1, px * px * py * py), 0.6));
    }
    g.computeVertexNormals(); return worldUV(g, 0.4);
  }
  /** cushion resting against a back: (x, y) seat point, facing yaw (rad, 0 = faces -plan y), lean back */
  function cushion(u, mat, x, y, z, yaw, s = 0.46, lean = 0.32, roll = 0) {
    const m = new THREE.Mesh(cushionGeo(s, s, 0.15), mat);
    m.position.copy(P(x, y, z)); m.rotation.set(0, 0, 0); m.rotateY(yaw); m.rotateX(-lean); m.rotateZ(roll);
    u.add(m); return m;
  }
  function books(spec) {
    const g = new THREE.Group(); let y = 0;
    for (const [w, d, h, col, rot] of spec) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }));
      const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.01, h - 0.006, d + 0.0005), new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.95 }));
      pages.position.x = 0.006; b.add(pages); b.position.y = y + h / 2; b.rotation.y = rot; y += h; g.add(b);
    }
    g.userData.h = y; return g;
  }
  function vaseStems(h, r, mat, stems) {
    const g = new THREE.Group();
    g.add(lathe([[0, 0], [r * 0.7, 0], [r, h * 0.18], [r * 1.05, h * 0.5], [r * 0.6, h * 0.85], [r * 0.35, h * 0.95], [r * 0.42, h]], mat));
    for (let i = 0; i < stems; i++) {
      const len = h * (0.6 + rnd() * 0.7), a = rnd() * Math.PI * 2, tilt = 0.12 + rnd() * 0.3;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, h - 0.02, 0),
        new THREE.Vector3(Math.cos(a) * tilt * 0.3 * len, h + len * 0.55, Math.sin(a) * tilt * 0.3 * len),
        new THREE.Vector3(Math.cos(a) * tilt * len, h + len, Math.sin(a) * tilt * len));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0022, 5), stemMat));
      for (let k = 0; k < 6; k++) {
        const p = curve.getPoint(0.7 + k * 0.05);
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.008 + rnd() * 0.005, 6, 5), stemMat);
        s.position.copy(p).add(new THREE.Vector3((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.03)); g.add(s);
      }
    }
    return g;
  }
  function candle(h, holderH) {
    const g = new THREE.Group();
    g.add(lathe([[0, 0], [0.04, 0], [0.042, 0.008], [0.014, 0.02], [0.012, holderH * 0.7], [0.022, holderH - 0.006], [0.02, holderH]], brass));
    const c = cyl(0.011, 0.011, h, wax, 16); c.position.y = holderH + h / 2; g.add(c);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), flame); f.scale.y = 2.2; f.position.y = holderH + h + 0.012; g.add(f);
    g.userData.flame = f; return g;
  }
  function bouquet(r, n) {               // low white arrangement: roses / ranunculus + greens
    const g = new THREE.Group();
    g.add(lathe([[0, 0], [r * 0.55, 0], [r * 0.9, r * 0.25], [r, r * 0.5], [r * 0.96, r * 0.52]], brass, 48));
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r * 0.9, fh = r * 0.5 + (1 - d / r) * r * 0.35 + rnd() * 0.02;
      const fl = new THREE.Group(); fl.position.set(Math.cos(a) * d, fh, Math.sin(a) * d);
      const fr = 0.028 + rnd() * 0.018;
      for (let k = 0; k < 7; k++) {
        const pe = new THREE.Mesh(new THREE.SphereGeometry(fr, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), petal);
        pe.rotation.set((rnd() - 0.5) * 0.9, rnd() * 6.28, (rnd() - 0.5) * 0.9); pe.scale.setScalar(1 - k * 0.1); fl.add(pe);
      }
      g.add(fl);
    }
    for (let i = 0; i < n * 1.6; i++) {
      const a = rnd() * Math.PI * 2, d = r * (0.6 + rnd() * 0.5);
      const lf = new THREE.Mesh(new THREE.CircleGeometry(0.03, 8), leafMat); lf.scale.set(0.55, 1.4, 1);
      lf.position.set(Math.cos(a) * d, r * 0.55 + rnd() * 0.05, Math.sin(a) * d); lf.rotation.set(-1.1 + rnd() * 0.6, -a + Math.PI / 2, rnd() - 0.5); g.add(lf);
    }
    return g;
  }

  // ================================================================ LIVING
  // ---- floor: shag rug under the front of the sofa (p27)
  { const u = unit('living_rug'); u.rb(rugShag, 7.1, 7.9, 0, 13.25, 10.9, 0.028, 0.012); u.done(); }

  // ---- U-shaped sectional, ivory boucle, facing north to the console wall (p27)
  const A0 = 6.6, A1 = 13.8, B0 = 7.22, DD = 0.98, R1 = 10.45, ZS = 0.43;
  {
    // south run
    const u = unit('living_sofa_s');
    u.box(sofaPlinth, A0 + 0.05, B0 + 0.05, 0, A1 - 0.05, B0 + DD - 0.05, 0.07);
    u.rb(sofaFab, A0, B0, 0.07, A1, B0 + DD, 0.3, 0.03);                         // base frame
    u.rb(sofaFab, A0, B0, 0.28, A1, B0 + 0.14, 0.66, 0.05);                      // back rail
    const sx0 = A0 + 0.34, sx1 = A1 - 0.34, n = Math.round((sx1 - sx0) / 0.86);
    for (let i = 0; i < n; i++) {
      const a = sx0 + ((sx1 - sx0) * i) / n, b = sx0 + ((sx1 - sx0) * (i + 1)) / n;
      u.rb(sofaFab, a + 0.004, B0 + 0.34, 0.3, b - 0.004, B0 + DD + 0.015, ZS + 0.02, 0.045);          // seat cushions
    }
    const bx0 = A0 + 0.12, bx1 = A1 - 0.12, nb = Math.round((bx1 - bx0) / 0.95);
    for (let i = 0; i < nb; i++) {
      const a = bx0 + ((bx1 - bx0) * i) / nb, b = bx0 + ((bx1 - bx0) * (i + 1)) / nb;
      u.rb(sofaFab, a + 0.005, B0 + 0.13, 0.42, b - 0.005, B0 + 0.34, 0.84, 0.07);                   // back cushions
    }
    // corner seats
    for (const [c0, c1] of [[A0 + 0.12, A0 + 0.34], [A1 - 0.34, A1 - 0.12]]) u.rb(sofaFab, c0, B0 + 0.34, 0.3, c1, B0 + DD + 0.015, ZS + 0.02, 0.04);
    // scatter cushions along the south back
    const yaw = Math.PI;      // facing north
    [[7.25, cushRust, 0.1], [7.72, cushSand, -0.08], [9.3, cushTaupe, 0.05], [10.2, cushOlive, 0], [11.1, cushTaupe, -0.05], [12.68, cushSand, 0.08], [13.15, cushRust, -0.1]]
      .forEach(([x, m, r]) => cushion(u, m, x, B0 + 0.42, 0.66, yaw, 0.46, 0.3, r));
    u.done();
    // west + east returns (back to the outer side)
    for (const [side, x0, x1] of [['w', A0, A0 + DD], ['e', A1 - DD, A1]]) {
      const v = unit(`living_sofa_${side}`), back = side === 'w' ? [x0, x0 + 0.14] : [x1 - 0.14, x1];
      const seat = side === 'w' ? [x0 + 0.34, x1 + 0.015] : [x0 - 0.015, x1 - 0.34];
      const bc = side === 'w' ? [x0 + 0.13, x0 + 0.34] : [x1 - 0.34, x1 - 0.13];
      v.box(sofaPlinth, x0 + 0.05, B0 + DD, 0, x1 - 0.05, R1 - 0.05, 0.07);
      v.rb(sofaFab, x0, B0 + DD - 0.02, 0.07, x1, R1, 0.3, 0.03);
      v.rb(sofaFab, back[0], B0 + DD - 0.02, 0.28, back[1], R1, 0.66, 0.05);
      v.rb(sofaFab, x0, R1 - 0.2, 0.28, x1, R1, 0.62, 0.06);                     // arm at the open end
      const y0 = B0 + DD + 0.015, y1 = R1 - 0.2, m = Math.round((y1 - y0) / 0.8);
      for (let i = 0; i < m; i++) { const a = y0 + ((y1 - y0) * i) / m, b = y0 + ((y1 - y0) * (i + 1)) / m; v.rb(sofaFab, seat[0], a + 0.004, 0.3, seat[1], b - 0.004, ZS + 0.02, 0.045); }
      const by0 = B0 + 0.34, by1 = R1 - 0.2, mb = Math.round((by1 - by0) / 0.95);
      for (let i = 0; i < mb; i++) { const a = by0 + ((by1 - by0) * i) / mb, b = by0 + ((by1 - by0) * (i + 1)) / mb; v.rb(sofaFab, bc[0], a + 0.005, 0.42, bc[1], b - 0.005, 0.84, 0.07); }
      const yaw2 = side === 'w' ? Math.PI / 2 : -Math.PI / 2, cx = side === 'w' ? x0 + 0.42 : x1 - 0.42;
      cushion(v, side === 'w' ? cushOlive : cushRust, cx, R1 - 0.5, 0.66, yaw2, 0.46, 0.3, 0.06);
      cushion(v, cushSand, cx, R1 - 0.95, 0.66, yaw2, 0.42, 0.32, -0.05);
      if (side === 'w') {                                                         // knitted throw over the arm
        v.rb(cushSand, x0 + 0.06, R1 - 0.42, 0.3, x1 - 0.06, R1 - 0.2, 0.47, 0.03);
        v.rb(cushSand, x0 + 0.06, R1 - 0.21, 0.36, x1 - 0.06, R1 + 0.012, 0.635, 0.02);
      }
      v.done();
    }
  }

  // ---- twin walnut coffee tables (p27), brass inlay, styled tops
  const CT = [[9.1, 9.3], [11.25, 9.3]];
  CT.forEach(([cx, cy], i) => {
    const u = unit(`living_table_${i + 1}`), w = 0.73, d = 0.48;
    u.rb(walnut, cx - w + 0.12, cy - d + 0.12, 0.03, cx + w - 0.12, cy + d - 0.12, 0.33, 0.01);        // recessed plinth
    u.box(darkBronze, cx - w + 0.1, cy - d + 0.1, 0.0, cx + w - 0.1, cy + d - 0.1, 0.03);
    u.rb(walnut, cx - w, cy - d, 0.33, cx + w, cy + d, 0.39, 0.012);
    u.box(brass, cx - w + 0.06, cy - d + 0.06, 0.3901, cx + w - 0.06, cy - d + 0.066, 0.3904);          // inlay rectangle
    u.box(brass, cx - w + 0.06, cy + d - 0.066, 0.3901, cx + w - 0.06, cy + d - 0.06, 0.3904);
    u.box(brass, cx - w + 0.06, cy - d + 0.06, 0.3901, cx - w + 0.066, cy + d - 0.06, 0.3904);
    u.box(brass, cx + w - 0.066, cy - d + 0.06, 0.3901, cx + w - 0.06, cy + d - 0.06, 0.3904);
    if (i === 0) {
      const b = books([[0.32, 0.24, 0.035, 0x2f5f8a, 0.1], [0.28, 0.22, 0.03, 0xe8e1d4, -0.05], [0.24, 0.18, 0.025, 0x6b4a36, 0.12]]);
      u.add(at(b, cx - 0.3, cy + 0.08, 0.39, 0.15));
      const tray = lathe([[0, 0], [0.17, 0], [0.18, 0.012], [0.182, 0.03], [0.176, 0.03], [0.168, 0.008], [0, 0.008]], brass, 48);
      u.add(at(tray, cx + 0.28, cy - 0.02, 0.39));
      [[0.04, 0.05, 0.11], [-0.06, -0.03, 0.08], [0.05, -0.08, 0.06]].forEach(([dx, dy, h]) => {
        const c = cyl(0.03, 0.03, h, wax, 20); u.add(at(c, cx + 0.28 + dx, cy - 0.02 + dy, 0.398 + h / 2));
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 5), flame); f.scale.y = 2; candleFlames.push(f); u.add(at(f, cx + 0.28 + dx, cy - 0.02 + dy, 0.405 + h));
      });
    } else {
      const bowl = lathe([[0, 0], [0.08, 0], [0.16, 0.05], [0.2, 0.11], [0.195, 0.115], [0.155, 0.055], [0, 0.012]], darkBronze, 48);
      u.add(at(bowl, cx - 0.25, cy, 0.39));
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.065, 32, 20), stone); u.add(at(sph, cx + 0.22, cy + 0.12, 0.39 + 0.065));
      const b = books([[0.3, 0.23, 0.032, 0xd9cfbf, -0.2], [0.26, 0.2, 0.028, 0x2f5f8a, -0.1]]);
      u.add(at(b, cx + 0.25, cy - 0.1, 0.39, -0.3));
      u.add(at(vaseStems(0.09, 0.03, ceramic, 4), cx + 0.25, cy - 0.1, 0.39 + b.userData.h));
    }
    u.done();
  });

  // ---- side tables + lamps at the open ends of the returns
  for (const [nm, x] of [['w', A0 + DD / 2], ['e', A1 - DD / 2]]) {
    const u = unit(`living_side_${nm}`), y = R1 + 0.3;
    const top = cyl(0.25, 0.25, 0.025, slab, 48); u.add(at(top, x, y, 0.55));
    const ped = lathe([[0, 0], [0.16, 0], [0.16, 0.012], [0.05, 0.05], [0.035, 0.3], [0.06, 0.52], [0.2, 0.537], [0, 0.537]], brass, 48);
    u.add(at(ped, x, y, 0));
    const base = lathe([[0, 0], [0.07, 0], [0.11, 0.08], [0.115, 0.17], [0.08, 0.28], [0.025, 0.31], [0.02, 0.36], [0, 0.36]], ceramic, 40);
    u.add(at(base, x, y + 0.05, 0.5625));
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.26, 40, 1, true), linen); sh.material = sh.material.clone(); sh.material.side = THREE.DoubleSide;
    sh.material.emissive = new THREE.Color(1, 0.8, 0.55); sh.material.emissiveIntensity = 0.25;
    u.add(at(sh, x, y + 0.05, 0.5625 + 0.36 + 0.1)); sh.userData.lampShade = true; lampShades.push(sh);
    u.done();
  }

  // ---- north feature wall: fluted walnut + bookmatched marble panel, floating walnut console (p27 console)
  const YN = L.y1, FX0 = 8.55, FX1 = 11.75, MX0 = 9.5, MX1 = 10.8;
  {
    const u = unit('living_wall');
    u.box(walnut, FX0, YN - 0.025, 0, FX1, YN, CZ);                              // backing
    for (let s = FX0 + 0.012; s < FX1 - 0.03; s += 0.045) {
      if (s > MX0 - 0.06 && s < MX1 + 0.02) continue;
      u.rb(walnut, s, YN - 0.047, 0.0, s + 0.032, YN - 0.02, CZ, 0.012);          // flutes
    }
    u.box(slab, MX0, YN - 0.05, 0, MX1, YN - 0.02, CZ);                          // marble panel
    for (const xx of [MX0 - 0.012, MX1]) u.box(brass, xx, YN - 0.055, 0, xx + 0.012, YN - 0.02, CZ);
    u.box(LEDsoft, FX0, YN - 0.06, CZ - 0.012, FX1, YN - 0.05, CZ - 0.004);       // wall-wash line at the cove
    // brass ring sculpture on the marble
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.014, 12, 96), brass); u.add(at(ring, (MX0 + MX1) / 2, YN - 0.08, 1.72, 0));
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.008, 10, 80), brass); ring2.position.copy(P((MX0 + MX1) / 2 + 0.09, YN - 0.07, 1.62)); u.add(ring2);
    const disc = cyl(0.11, 0.11, 0.012, darkBronze, 48); disc.rotation.x = Math.PI / 2; disc.position.copy(P((MX0 + MX1) / 2 - 0.05, YN - 0.068, 1.8)); u.add(disc);
    u.done();
    // floating console
    const c = unit('living_console'), C0 = 8.75, C1 = 11.55, Ct = YN - 0.05, Cd = 0.42;
    c.box(walnut, C0, Ct - Cd, 0.26, C1, Ct, 0.6);
    c.box(slab, C0 - 0.01, Ct - Cd - 0.01, 0.6, C1 + 0.01, Ct, 0.625);
    for (let k = 1; k < 4; k++) { const s = C0 + ((C1 - C0) * k) / 4; c.box(carcassGap(), s - 0.002, Ct - Cd - 0.001, 0.27, s + 0.002, Ct - Cd + 0.002, 0.59); }
    c.box(brass, C0, Ct - Cd - 0.002, 0.255, C1, Ct - Cd + 0.01, 0.262);
    c.box(LEDsoft, C0 + 0.05, Ct - Cd + 0.03, 0.252, C1 - 0.05, Ct - 0.05, 0.255);
    c.add(at(vaseStems(0.42, 0.11, ceramic, 9), C0 + 0.35, Ct - 0.2, 0.625));
    c.add(at(vaseStems(0.26, 0.08, darkBronze, 0), C0 + 0.62, Ct - 0.16, 0.625));
    const bk = books([[0.34, 0.26, 0.04, 0xe3dacb, 0.05], [0.3, 0.24, 0.035, 0x5a3d2c, -0.08], [0.27, 0.21, 0.03, 0x2f5f8a, 0.1]]);
    c.add(at(bk, (C0 + C1) / 2 + 0.55, Ct - 0.2, 0.625, 0.1));
    const bowl = lathe([[0, 0], [0.06, 0], [0.13, 0.04], [0.15, 0.08], [0.145, 0.083], [0.12, 0.045], [0, 0.01]], brass, 48);
    c.add(at(bowl, (C0 + C1) / 2 + 0.55, Ct - 0.2, 0.625 + bk.userData.h));
    const st = new THREE.Group();
    st.add(cyl(0.05, 0.06, 0.04, darkBronze, 32)); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 20), stone); ball.position.y = 0.14; st.add(ball);
    c.add(at(st, C1 - 0.3, Ct - 0.2, 0.645));
    c.done();
  }
  function carcassGap() { return carcassGap.m ||= new THREE.MeshBasicMaterial({ color: 0x1c1612 }); }

  // ---- art over the sofa (south wall), walnut floater frames
  {
    const u = unit('living_art'), YS = L.y0, pal = ['#e9e0d0', '#b5653f', '#d8b27a', '#3d3732', '#8a5a40'];
    [[8.95, 'arcs'], [10.2, 'blobs'], [11.45, 'arcs']].forEach(([x, kind]) => {
      const w = 0.95, h = 1.15, z0 = 1.2;
      u.box(walnut, x - w / 2 - 0.025, YS, z0 - 0.025, x + w / 2 + 0.025, YS + 0.045, z0 + h + 0.025);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artTex(w, h, pal, kind));
      pl.position.copy(P(x, YS + 0.047, z0 + h / 2)); pl.rotation.y = Math.PI; u.add(pl);
    });
    u.done();
  }

  // ---- brass ring chandelier over the coffee tables (cove-tray centre ceiling at H)
  {
    const u = unit('living_chandelier'), cx = 10.17, cy = 9.3;
    [[0.66, 2.3], [0.48, 2.45], [0.3, 2.58]].forEach(([r, z], i) => {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 12, 128), brass); t.rotation.x = Math.PI / 2; u.add(at(t, cx, cy, z));
      const led = new THREE.Mesh(new THREE.TorusGeometry(r - 0.012, 0.007, 8, 128), LED.clone()); led.rotation.x = Math.PI / 2; u.add(at(led, cx, cy, z - 0.012));
      ledRings.push(led);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + i * 0.6, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        const w = cyl(0.0012, 0.0012, H - z, steel, 4); u.add(at(w, x, y, (H + z) / 2));
      }
    });
    const can = cyl(0.12, 0.12, 0.02, brass, 40); u.add(at(can, cx, cy, H - 0.01));
    u.done();
  }
  const livL = new THREE.PointLight(0xffc98a, 0, 7, 1.6); livL.position.copy(P(10.17, 9.3, 2.2)); lights.add(livL);

  // ================================================================ DINING
  const DX = 17.07, DY = 8.555;
  { const u = unit('dining_rug'); u.rb(rugGrey, DX - 1.6, DY - 2.5, 0, DX + 1.6, DY + 2.5, 0.016, 0.01); u.done(); }

  // ---- 10-seater: calacatta-look slab top, twin walnut pedestals on bronze plates
  const TW = 0.575, TL = 1.5, TZ = 0.755;
  {
    const u = unit('dining_table');
    u.rb(slab, DX - TW, DY - TL, TZ - 0.03, DX + TW, DY + TL, TZ, 0.008);
    u.box(darkBronze, DX - TW + 0.05, DY - TL + 0.05, TZ - 0.045, DX + TW - 0.05, DY + TL - 0.05, TZ - 0.03);  // apron shadow line
    for (const py of [DY - 0.85, DY + 0.85]) {
      u.box(darkBronze, DX - 0.36, py - 0.16, 0, DX + 0.36, py + 0.16, 0.025);
      u.rb(walnut, DX - 0.3, py - 0.11, 0.025, DX + 0.3, py + 0.11, 0.28, 0.02);
      u.rb(walnut, DX - 0.2, py - 0.08, 0.28, DX + 0.2, py + 0.08, TZ - 0.045, 0.02);
      u.box(brass, DX - 0.201, py - 0.081, 0.28, DX + 0.201, py + 0.081, 0.29);
    }
    u.box(darkBronze, DX - 0.04, DY - 0.85, 0.6, DX + 0.04, DY + 0.85, 0.66);    // stretcher
    // centre: black linen runner, two low white arrangements, brass candlesticks
    u.box(charcoal, DX - 0.19, DY - 1.32, TZ, DX + 0.19, DY + 1.32, TZ + 0.003);
    u.add(at(bouquet(0.16, 12), DX, DY - 0.62, TZ + 0.003));
    u.add(at(bouquet(0.16, 12), DX, DY + 0.62, TZ + 0.003));
    [[-0.07, -0.12, 0.18], [0.06, -0.04, 0.24], [-0.05, 0.07, 0.3], [0.07, 0.13, 0.2]].forEach(([dx, dy, h]) => {
      const c = candle(0.13, h); u.add(at(c, DX + dx, DY + dy, TZ + 0.003)); candleFlames.push(c.userData.flame);
    });
    u.done();
  }

  // ---- upholstered dining chairs (greige boucle, walnut legs, brass ferrules) + place settings
  function chair(name, x, y, yaw) {
    const u = unit(name), g = new THREE.Group();
    const leg = (lx, lz, back) => {
      const l = cyl(0.016, 0.012, back ? 0.47 : 0.44, walnut, 12); l.position.set(lx, (back ? 0.47 : 0.44) / 2, lz);
      if (back) l.rotation.x = 0.06; g.add(l);
      const f = cyl(0.0125, 0.0125, 0.025, brass, 12); f.position.set(lx, 0.0125, lz + (back ? -0.012 : 0)); g.add(f);
    };
    leg(-0.21, 0.2, false); leg(0.21, 0.2, false); leg(-0.21, -0.2, true); leg(0.21, -0.2, true);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.1, 0.52, 3, 0.035), chairFab); seat.position.y = 0.47; g.add(seat);
    const welt = new THREE.Mesh(new RoundedBoxGeometry(0.525, 0.012, 0.525, 2, 0.006), walnut); welt.position.y = 0.42; g.add(welt);
    const back = new THREE.Group(); back.position.set(0, 0.5, -0.24); back.rotation.x = -0.1;
    const bk = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.52, 0.075, 4, 0.035), chairFab); bk.position.y = 0.27; back.add(bk);
    for (const sx of [-0.12, 0, 0.12]) {                                       // channel tufting
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.42, 0.004), new THREE.MeshStandardMaterial({ color: 0x6f675e, roughness: 1 }));
      ch.position.set(sx, 0.28, 0.038); back.add(ch);
    }
    g.add(back);
    g.position.copy(P(x, y, 0)); g.rotation.y = yaw; u.add(g); u.done();
  }
  function setting(x, y, yaw) {
    const g = new THREE.Group();
    const plate = lathe([[0, 0.004], [0.09, 0.004], [0.13, 0.016], [0.135, 0.02], [0.128, 0.02], [0.088, 0.01], [0, 0.01]], porcelain, 48); g.add(plate);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.0045, 6, 64), new THREE.MeshStandardMaterial({ color: 0x24507c, roughness: 0.3 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.019; g.add(rim);
    const nap = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.012, 0.2, 2, 0.005), linen); nap.position.set(0, 0.026, 0.0); nap.rotation.y = 0.5; g.add(nap);
    for (const [sx, w] of [[-0.19, 0.016], [-0.215, 0.012], [0.19, 0.016]]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, 0.003, 0.2), steel); c.position.set(sx, 0.002, 0.01); g.add(c);
    }
    const wine = lathe([[0, 0], [0.035, 0], [0.036, 0.004], [0.004, 0.008], [0.004, 0.09], [0.03, 0.11], [0.038, 0.16], [0.034, 0.2], [0.032, 0.2], [0.035, 0.16], [0.028, 0.115], [0, 0.1]], glassClear, 32);
    wine.position.set(0.17, 0, -0.16); g.add(wine);
    const tum = lathe([[0, 0], [0.032, 0], [0.036, 0.11], [0.034, 0.11], [0.03, 0.006], [0, 0.006]], glassClear, 32); tum.position.set(0.24, 0, -0.1); g.add(tum);
    g.position.copy(P(x, y, TZ + 0.003)); g.rotation.y = yaw; return g;
  }
  {
    const s = unit('dining_settings');
    const ys = [-1.125, -0.375, 0.375, 1.125].map((d) => DY + d);
    ys.forEach((y, i) => {
      chair(`dining_chair_w${i + 1}`, DX - 0.86, y, Math.PI / 2);
      chair(`dining_chair_e${i + 1}`, DX + 0.86, y, -Math.PI / 2);
      s.add(setting(DX - TW + 0.2, y, -Math.PI / 2));                 // plate's local +z points at the diner
      s.add(setting(DX + TW - 0.2, y, Math.PI / 2));
    });
    chair('dining_chair_s', DX, DY - TL - 0.34, Math.PI);
    chair('dining_chair_n', DX, DY + TL + 0.34, 0);
    s.add(setting(DX, DY - TL + 0.2, 0));
    s.add(setting(DX, DY + TL - 0.2, Math.PI));
    s.done();
  }

  // ---- linear opal-globe chandelier over the table (also the tappable "Pendant light" fixture, see furnish proxy)
  const globes = [];
  {
    const u = unit('dining_chandelier'), zb = 1.94, len = 1.05;
    u.rb(brass, DX - 0.02, DY - len, zb, DX + 0.02, DY + len, zb + 0.04, 0.008);
    for (const dy of [-0.8, 0.8]) { u.add(at(cyl(0.0015, 0.0015, H - zb, steel, 4), DX, DY + dy, (H + zb) / 2)); u.add(at(cyl(0.05, 0.05, 0.015, brass, 32), DX, DY + dy, H - 0.008)); }
    for (let k = 0; k < 9; k++) {
      const y = DY - len + 0.12 + (k * (2 * len - 0.24)) / 8, drop = 0.1 + ((k * 7) % 3) * 0.06, side = k % 2 ? 0.07 : -0.07;
      u.add(at(cyl(0.004, 0.004, drop, brass, 8), DX + side, y, zb - drop / 2));
      u.add(at(cyl(0.018, 0.012, 0.03, brass, 16), DX + side, y, zb - drop - 0.012));
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 32, 20), opal); u.add(at(gl, DX + side, y, zb - drop - 0.09)); globes.push(gl);
    }
    u.done();
  }
  const dinL = [-0.55, 0.55].map((dy) => { const l = new THREE.PointLight(0xffc98a, 0, 6, 1.6); l.position.copy(P(DX, DY + dy, 1.7)); lights.add(l); return l; });

  // ---- north-wall sideboard (p27): walnut with fluted doors, marble top, round brass mirror, styling
  {
    const YW = D.y1, S0 = 16.15, S1 = 18.15, Sd = 0.45, u = unit('dining_console');
    u.box(sofaPlinth, S0 + 0.04, YW - Sd + 0.05, 0, S1 - 0.04, YW, 0.1);
    u.box(walnut, S0, YW - Sd + 0.02, 0.1, S1, YW, 0.8);
    for (let k = 0; k < 4; k++) {
      const a = S0 + ((S1 - S0) * k) / 4 + 0.003, b = S0 + ((S1 - S0) * (k + 1)) / 4 - 0.003;
      for (let s = a + 0.01; s < b - 0.02; s += 0.028) u.rb(walnut, s, YW - Sd + 0.002, 0.13, s + 0.02, YW - Sd + 0.022, 0.77, 0.008);
      const hx = k % 2 ? a + 0.04 : b - 0.05;
      u.box(brass, hx, YW - Sd - 0.025, 0.38, hx + 0.012, YW - Sd + 0.002, 0.58);
    }
    u.box(slab, S0 - 0.01, YW - Sd - 0.005, 0.8, S1 + 0.01, YW, 0.83);
    const mz = 1.62, mr = 0.5, mx = (S0 + S1) / 2;
    const frameT = new THREE.Mesh(new THREE.TorusGeometry(mr, 0.022, 16, 128), brass); u.add(at(frameT, mx, YW - 0.03, mz, 0));
    const mir = new THREE.Mesh(new THREE.CircleGeometry(mr - 0.01, 96), mirrorMat); mir.position.copy(P(mx, YW - 0.018, mz)); u.add(mir);
    u.add(at(vaseStems(0.36, 0.1, ceramic, 8), S0 + 0.3, YW - 0.22, 0.83));
    u.add(at(vaseStems(0.22, 0.07, ceramic, 0), S0 + 0.55, YW - 0.2, 0.83));
    const bowl = lathe([[0, 0], [0.07, 0], [0.16, 0.05], [0.19, 0.1], [0.185, 0.104], [0.15, 0.055], [0, 0.01]], darkBronze, 48);
    u.add(at(bowl, mx + 0.2, YW - 0.22, 0.83));
    const bk = books([[0.3, 0.23, 0.035, 0xd9cfbf, 0.05], [0.26, 0.2, 0.03, 0x6b4a36, -0.1]]); u.add(at(bk, S1 - 0.32, YW - 0.22, 0.83, -0.1));
    const c1 = candle(0.18, 0.2), c2 = candle(0.14, 0.26); u.add(at(c1, S1 - 0.6, YW - 0.2, 0.83)); u.add(at(c2, S1 - 0.68, YW - 0.27, 0.83));
    candleFlames.push(c1.userData.flame, c2.userData.flame);
    u.done();
  }

  // ---- east-wall art with a brass picture light
  const picLED = LED.clone();
  {
    const u = unit('dining_art'), XW = D.x1, w = 1.8, h = 1.15, z0 = 1.2;
    u.box(walnut, XW - 0.045, DY - w / 2 - 0.03, z0 - 0.03, XW, DY + w / 2 + 0.03, z0 + h + 0.03);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artTex(w, h, ['#ece4d6', '#3b4a52', '#c99a5c', '#8c3f2b', '#d9d0c0'], 'blobs'));
    pl.position.copy(P(XW - 0.047, DY, z0 + h / 2)); pl.rotation.y = -Math.PI / 2; u.add(pl);
    u.rb(brass, XW - 0.16, DY - 0.45, z0 + h + 0.1, XW - 0.1, DY + 0.45, z0 + h + 0.14, 0.015);
    u.box(brass, XW - 0.12, DY - 0.01, z0 + h + 0.12, XW, DY + 0.01, z0 + h + 0.13);
    u.box(picLED, XW - 0.155, DY - 0.43, z0 + h + 0.098, XW - 0.105, DY + 0.43, z0 + h + 0.1);
    u.done();
  }

  // ---- dining slider: full-width sheer + linen drapes stacked at each end, ceiling track in the cove
  {
    const u = unit('dining_curtains'), YC = D.y0, o = plan.openings.find((q) => q.id === 'dining_slider');
    const x0 = (o ? o.rect[0] : D.x0) - 0.12, x1 = (o ? o.rect[2] : D.x1) + 0.12;
    const sheer = new THREE.MeshStandardMaterial({ color: srgb('#f3efe7'), roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const drape = material('curtain_ivory').clone(); drape.side = THREE.DoubleSide;
    const wave = (w, h, t, mat, pitch, amp) => {
      const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / pitch * 8), 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / pitch) * Math.PI * 2) * amp);
      g.computeVertexNormals(); return new THREE.Mesh(worldUV(g, 0.8), mat);
    };
    const sh = wave(x1 - x0, CZ - 0.04, 0, sheer, 0.11, 0.03); sh.position.copy(P((x0 + x1) / 2, YC + 0.16, (CZ - 0.04) / 2 + 0.015)); u.add(sh);
    for (const [a, b] of [[x0 - 0.05, x0 + 0.5], [x1 - 0.5, x1 + 0.05]]) {
      const dr = wave(b - a, CZ - 0.03, 0, drape, 0.075, 0.045); dr.position.copy(P((a + b) / 2, YC + 0.26, (CZ - 0.03) / 2 + 0.01)); u.add(dr);
    }
    u.box(blackMetal, x0 - 0.08, YC + 0.12, CZ - 0.03, x1 + 0.08, YC + 0.3, CZ - 0.005);
    u.done();
  }

  // ================================================================ DRAWING (+ foyer passage)
  // p27: two ivory 3-seaters facing each other across the room, two armchairs against the sit-out glazing with dark
  // walnut corner tables + lamps, two lounge chairs angled in at the open side, light-grey rug, blue-grey coffee table.
  // The strip along the main-door side (x > ~6.2) is the foyer passage from the main door to the living hall.
  const Dr = R('drawing');
  let rbm, club, face;                                   // chair helpers, shared with the TV lounge
  let drwL = null;
  if (Dr) {
    const X0 = Dr.x0, X1 = Dr.x1, Y0 = Dr.y0, Y1 = Dr.y1, CX = 4.05, CY = 15.14;
    const walnutDark = walnut.clone(); walnutDark.color = walnut.color.clone().multiplyScalar(0.55);
    const blueStone = new THREE.MeshStandardMaterial({ color: srgb('#77838e'), roughness: 0.22, metalness: 0.05 });
    const darkMarble = new THREE.MeshStandardMaterial({ color: srgb('#3a3431'), roughness: 0.12 });
    rbm = (g, mat, x0, x1, y0, y1, z0, z1, r) => {            // rounded box in a chair's local frame (faces +z)
      const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 3, Math.min(r, (x1 - x0) / 2 - 1e-4, (y1 - y0) / 2 - 1e-4, (z1 - z0) / 2 - 1e-4)), mat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(m); return m;
    };

    // ---- rug: light grey, darker woven border (own UVs so the border frames the rug)
    {
      const u = unit('drw_rug'), w = 3.2, d = 3.4;
      const [c, g] = canvas(512, Math.round(512 * d / w)), W = c.width, Hh = c.height;
      g.fillStyle = '#bcb7ae'; g.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 14000; i++) { const v = (rnd() - 0.5) * 0.22; g.fillStyle = `rgba(${v > 0 ? '255,250,240' : '0,0,0'},${Math.abs(v)})`; g.fillRect(rnd() * W, rnd() * Hh, 1 + rnd() * 3, 1 + rnd() * 2); }
      g.strokeStyle = '#8e887f'; g.lineWidth = 9; g.strokeRect(22, 22, W - 44, Hh - 44);
      g.strokeStyle = '#a7a198'; g.lineWidth = 3; g.strokeRect(40, 40, W - 80, Hh - 80);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.022, d), new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 1 }));
      u.add(at(m, CX, CY, 0.011)); u.done();
    }

    // ---- facing 3-seaters (south wall faces north, north wall faces south)
    const SA = 2.95, SB = 5.15, SD = 0.95;
    const sofa3 = (name, yb, s) => {
      const u = unit(name), r = (mat, a0, a1, d0, d1, z0, z1, rad) => u.rb(mat, a0, yb + s * d0, z0, a1, yb + s * d1, z1, rad);
      u.box(sofaPlinth, SA + 0.06, yb + s * 0.06, 0, SB - 0.06, yb + s * (SD - 0.06), 0.06);
      r(sofaFab, SA, SB, 0, SD, 0.06, 0.3, 0.03);
      r(sofaFab, SA, SB, 0, 0.18, 0.28, 0.8, 0.05);                                  // back
      r(sofaFab, SA, SA + 0.2, 0, SD, 0.28, 0.62, 0.06); r(sofaFab, SB - 0.2, SB, 0, SD, 0.28, 0.62, 0.06);   // arms
      const a = SA + 0.2, b = SB - 0.2;
      for (let i = 0; i < 3; i++) {
        const p = a + ((b - a) * i) / 3, q = a + ((b - a) * (i + 1)) / 3;
        r(sofaFab, p + 0.004, q - 0.004, 0.17, SD + 0.012, 0.3, 0.46, 0.045);            // seat cushions
        r(sofaFab, p + 0.006, q - 0.006, 0.16, 0.38, 0.44, 0.82, 0.07);                 // back cushions
      }
      const yaw = s > 0 ? Math.PI : 0;
      [[a + 0.26, cushOlive, 0.08], [a + 0.62, cushSand, -0.05], [b - 0.62, cushSand, 0.05], [b - 0.26, cushRust, -0.08]]
        .forEach(([x, m, rr]) => cushion(u, m, x, yb + s * 0.44, 0.66, yaw, 0.44, 0.3, rr));
      u.done();
    };
    sofa3('drw_sofa_south', Y0 + 0.03, 1);
    sofa3('drw_sofa_north', Y1 - 0.03, -1);

    // ---- club chairs: two by the sit-out glazing facing in, two lounge chairs angled at the open side
    club = (name, x, y, yaw, lounge) => {
      const u = unit(name), g = new THREE.Group(), W = lounge ? 0.8 : 0.86, Dp = lounge ? 0.8 : 0.86, hw = W / 2, hd = Dp / 2;
      const zb = lounge ? 0.14 : 0.06;
      if (lounge) {
        for (const [lx, lz] of [[-hw + 0.06, -hd + 0.06], [hw - 0.06, -hd + 0.06], [-hw + 0.06, hd - 0.06], [hw - 0.06, hd - 0.06]]) {
          const l = cyl(0.022, 0.014, zb, walnut, 14); l.position.set(lx, zb / 2, lz); g.add(l);
        }
        rbm(g, walnut, -hw, hw, zb - 0.02, zb + 0.02, -hd, hd, 0.012);                    // walnut tray frame
      } else {
        rbm(g, sofaPlinth, -hw + 0.05, hw - 0.05, 0, zb, -hd + 0.05, hd - 0.05, 0.01);
      }
      rbm(g, sofaFab, -hw, hw, zb, 0.3, -hd, hd, 0.03);
      rbm(g, sofaFab, -hw, hw, 0.28, lounge ? 0.74 : 0.8, -hd, -hd + 0.17, 0.05);
      for (const sx of [-1, 1]) rbm(g, sofaFab, sx > 0 ? hw - 0.16 : -hw, sx > 0 ? hw : -hw + 0.16, 0.28, 0.6, -hd, hd, 0.06);
      rbm(g, sofaFab, -hw + 0.165, hw - 0.165, 0.3, 0.46, -hd + 0.16, hd + 0.01, 0.045);
      rbm(g, sofaFab, -hw + 0.17, hw - 0.17, 0.44, lounge ? 0.72 : 0.78, -hd + 0.15, -hd + 0.34, 0.07);
      const c = new THREE.Mesh(cushionGeo(0.4, 0.3, 0.13), lounge ? cushTaupe : cushRust);
      c.position.set(0, 0.6, -hd + 0.38); c.rotation.x = -0.3; g.add(c);
      g.position.copy(P(x, y, 0)); g.rotation.y = yaw; u.add(g); u.done();
    };
    face = (x, y, tx, ty) => Math.atan2(tx - x, -(ty - y));        // yaw so local +z faces (tx, ty)
    club('drw_armchair_1', 2.68, 14.05, Math.PI / 2, false);
    club('drw_armchair_2', 2.68, 16.22, Math.PI / 2, false);
    club('drw_lounge_1', 5.62, 13.8, face(5.62, 13.8, CX, CY), true);
    club('drw_lounge_2', 5.62, 16.48, face(5.62, 16.48, CX, CY), true);

    // ---- dark walnut corner tables with ceramic lamps (p27: dark squares with round lamps in both glazing corners)
    for (const [nm, y] of [['s', Y0 + 0.33], ['n', Y1 - 0.33]]) {
      const u = unit(`drw_side_${nm}`), x = 2.46, h = 0.55, s = 0.26;
      u.box(darkBronze, x - s + 0.03, y - s + 0.03, 0, x + s - 0.03, y + s - 0.03, 0.03);
      u.rb(walnutDark, x - s, y - s, 0.03, x + s, y + s, h, 0.01);
      u.box(brass, x - s - 0.001, y - s - 0.001, h - 0.03, x + s + 0.001, y + s + 0.001, h - 0.022);
      const base = lathe([[0, 0], [0.06, 0], [0.1, 0.06], [0.11, 0.16], [0.075, 0.27], [0.025, 0.3], [0.02, 0.35], [0, 0.35]], ceramic, 40);
      u.add(at(base, x, y, h));
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.25, 40, 1, true), linen); sh.material = sh.material.clone(); sh.material.side = THREE.DoubleSide;
      sh.material.emissive = new THREE.Color(1, 0.8, 0.55); sh.material.emissiveIntensity = 0.25;
      u.add(at(sh, x, y, h + 0.35 + 0.08)); lampShades.push(sh);
      const bk = books([[0.24, 0.18, 0.03, 0xd9cfbf, 0.3], [0.2, 0.16, 0.025, 0x2f5f8a, 0.15]]); u.add(at(bk, x + 0.07, y + (nm === 's' ? 0.09 : -0.09), h, 0.4));
      u.done();
    }

    // ---- coffee table: blue-grey stone top (p27), brass edge, walnut plinth, styled
    {
      const u = unit('drw_ctable'), w = 0.47, d = 0.65, TZc = 0.4;
      u.box(darkBronze, CX - w + 0.1, CY - d + 0.1, 0, CX + w - 0.1, CY + d - 0.1, 0.025);
      u.rb(walnut, CX - w + 0.12, CY - d + 0.12, 0.025, CX + w - 0.12, CY + d - 0.12, TZc - 0.045, 0.01);
      u.box(brass, CX - w + 0.01, CY - d + 0.01, TZc - 0.05, CX + w - 0.01, CY + d - 0.01, TZc - 0.042);
      u.rb(blueStone, CX - w, CY - d, TZc - 0.042, CX + w, CY + d, TZc, 0.008);
      const b = books([[0.34, 0.26, 0.04, 0xe6dfd2, 0.05], [0.3, 0.23, 0.032, 0x6b4a36, -0.1], [0.26, 0.2, 0.028, 0xc9a25e, 0.12]]);
      u.add(at(b, CX - 0.12, CY + 0.3, TZc, 0.1));
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.06, 32, 20), stone); u.add(at(sph, CX - 0.12, CY + 0.3, TZc + b.userData.h + 0.06));
      const tray = lathe([[0, 0], [0.16, 0], [0.17, 0.012], [0.172, 0.028], [0.166, 0.028], [0.158, 0.008], [0, 0.008]], brass, 48);
      u.add(at(tray, CX + 0.08, CY - 0.28, TZc));
      [[0.04, 0.05, 0.1], [-0.06, -0.02, 0.07], [0.05, -0.07, 0.05]].forEach(([dx, dy, h]) => {
        const c = cyl(0.028, 0.028, h, wax, 20); u.add(at(c, CX + 0.08 + dx, CY - 0.28 + dy, TZc + 0.008 + h / 2));
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 5), flame); f.scale.y = 2; candleFlames.push(f); u.add(at(f, CX + 0.08 + dx, CY - 0.28 + dy, TZc + 0.014 + h));
      });
      // low succulent bowl (p27 shows a green accent on the table)
      const pot = lathe([[0, 0], [0.06, 0], [0.11, 0.04], [0.125, 0.075], [0.118, 0.078], [0, 0.07]], darkBronze, 40); u.add(at(pot, CX - 0.18, CY - 0.1, TZc));
      for (let i = 0; i < 9; i++) {
        const a = rnd() * Math.PI * 2, rr = rnd() * 0.07, s = new THREE.Mesh(new THREE.SphereGeometry(0.022 + rnd() * 0.012, 10, 8), leafMat);
        s.scale.y = 0.7; u.add(at(s, CX - 0.18 + Math.cos(a) * rr, CY - 0.1 + Math.sin(a) * rr, TZc + 0.08));
      }
      u.done();
    }

    // ---- art: one wide canvas over the north sofa, a pair over the south sofa
    {
      const u = unit('drw_art'), palN = ['#ebe4d8', '#5d6f7d', '#c99a5c', '#2f2b28', '#a9b4bb'], palS = ['#e7dfd1', '#77838e', '#b5653f', '#d8b27a'];
      const hang = (x, yWall, s, w, h, z0, pal, kind) => {
        u.box(walnut, x - w / 2 - 0.025, yWall, z0 - 0.025, x + w / 2 + 0.025, yWall + s * 0.045, z0 + h + 0.025);
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artTex(w, h, pal, kind));
        pl.position.copy(P(x, yWall + s * 0.047, z0 + h / 2)); pl.rotation.y = s > 0 ? Math.PI : 0; u.add(pl);
      };
      hang(CX, Y1, -1, 1.7, 1.0, 1.25, palN, 'blobs');
      hang(CX - 0.48, Y0, 1, 0.78, 1.02, 1.24, palS, 'arcs');
      hang(CX + 0.48, Y0, 1, 0.78, 1.02, 1.24, palS, 'arcs');
      u.done();
    }

    // ---- branch chandelier over the coffee table (also the tappable "Chandelier" fixture, see furnish proxy)
    {
      const u = unit('drw_chandelier'), g = new THREE.Group(), zb = 2.02;
      const canopy = cyl(0.11, 0.11, 0.02, brass, 40); canopy.position.y = H - 0.01; g.add(canopy);
      const stem = cyl(0.012, 0.012, H - zb, brass, 12); stem.position.y = (H + zb) / 2; g.add(stem);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 14), brass); fin.position.y = zb; g.add(fin);
      [[0.5, 2.12, 8, 0], [0.3, 2.34, 6, 0.4]].forEach(([r, z, n, off]) => {
        const hub = cyl(0.04, 0.04, 0.05, brass, 24); hub.position.y = z; g.add(hub);
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 + off, cx = Math.cos(a), cz = Math.sin(a);
          const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(cx * 0.04, z, cz * 0.04),
            new THREE.Vector3(cx * r * 0.75, z - 0.08, cz * r * 0.75), new THREE.Vector3(cx * r, z + 0.02, cz * r));
          g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.006, 8), brass));
          const cup = lathe([[0, 0], [0.012, 0], [0.032, 0.02], [0.034, 0.026], [0, 0.026]], brass, 24); cup.position.set(cx * r, z + 0.02, cz * r); g.add(cup);
          const sh = cyl(0.03, 0.036, 0.11, opal, 24); sh.position.set(cx * r, z + 0.04 + 0.055, cz * r); g.add(sh);
        }
      });
      u.add(at(g, CX, CY, 0)); u.done();
    }
    drwL = new THREE.PointLight(0xffc98a, 0, 6.5, 1.6); drwL.position.copy(P(CX, CY, 2.0)); lights.add(drwL);

    // ---- sit-out slider: full sheer + ivory drapes stacked at both ends, ceiling track
    {
      const u = unit('drw_curtains'), o = plan.openings.find((q) => q.id === 'drawing_slider');
      const y0 = (o ? o.rect[1] : Y0) - 0.12, y1 = (o ? o.rect[3] : Y1) + 0.12;
      const sheer = new THREE.MeshStandardMaterial({ color: srgb('#f3efe7'), roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      const drape = material('curtain_ivory').clone(); drape.side = THREE.DoubleSide;
      const wave = (w, h, mat, pitch, amp) => {
        const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / pitch * 8), 1), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / pitch) * Math.PI * 2) * amp);
        g.computeVertexNormals(); return new THREE.Mesh(worldUV(g, 0.8), mat);
      };
      const sh = wave(y1 - y0, CZ - 0.04, sheer, 0.11, 0.03); sh.position.copy(P(X0 + 0.16, (y0 + y1) / 2, (CZ - 0.04) / 2 + 0.015)); sh.rotation.y = Math.PI / 2; u.add(sh);
      for (const [a, b] of [[y0 - 0.05, y0 + 0.5], [y1 - 0.5, y1 + 0.05]]) {
        const dr = wave(b - a, CZ - 0.03, drape, 0.075, 0.045); dr.position.copy(P(X0 + 0.26, (a + b) / 2, (CZ - 0.03) / 2 + 0.01)); dr.rotation.y = Math.PI / 2; u.add(dr);
      }
      u.box(blackMetal, X0 + 0.12, y0 - 0.08, CZ - 0.03, X0 + 0.3, y1 + 0.08, CZ - 0.005);
      u.done();
    }

    // ---- foyer: dark-marble + brass inlay band marking the passage, floating console + brass mirror on the east wall
    {
      const u = unit('drw_foyer_inlay'), FXi = 6.2;
      u.box(darkMarble, FXi - 0.04, Y0 + 0.02, 0.0005, FXi + 0.04, Y1 - 0.02, 0.0025);
      for (const xx of [FXi - 0.052, FXi + 0.04]) u.box(brass, xx, Y0 + 0.02, 0.0006, xx + 0.012, Y1 - 0.02, 0.0026);
      u.done();
      const c = unit('drw_foyer_console'), Cx = X1 - 0.005, Cd = 0.34, C0 = 12.92, C1 = 14.05;
      c.box(walnut, Cx - Cd, C0, 0.3, Cx, C1, 0.8);
      for (let s = C0 + 0.012; s < C1 - 0.03; s += 0.032) c.rb(walnut, Cx - Cd - 0.014, s, 0.33, Cx - Cd + 0.004, s + 0.022, 0.77, 0.008);
      c.box(slab, Cx - Cd - 0.025, C0 - 0.01, 0.8, Cx, C1 + 0.01, 0.825);
      c.box(brass, Cx - Cd - 0.016, C0, 0.292, Cx, C1, 0.3);
      c.box(LEDsoft, Cx - Cd + 0.03, C0 + 0.05, 0.288, Cx - 0.05, C1 - 0.05, 0.291);
      const my = (C0 + C1) / 2, mw = 0.36, mz0 = 1.05, mz1 = 2.15;
      c.box(brass, Cx - 0.03, my - mw - 0.025, mz0 - 0.025, Cx, my + mw + 0.025, mz1 + 0.025);
      const mir = new THREE.Mesh(new THREE.PlaneGeometry(mw * 2, mz1 - mz0), new THREE.MeshStandardMaterial({ color: srgb('#8a847c'), roughness: 0.06, metalness: 1 }));   // bronze-tint mirror
      mir.position.copy(P(Cx - 0.032, my, (mz0 + mz1) / 2)); mir.rotation.y = -Math.PI / 2; c.add(mir);
      c.add(at(vaseStems(0.4, 0.1, ceramic, 9), Cx - 0.17, C0 + 0.25, 0.825));
      const bowl = lathe([[0, 0], [0.06, 0], [0.13, 0.04], [0.15, 0.07], [0.145, 0.073], [0.12, 0.045], [0, 0.01]], darkBronze, 48);
      c.add(at(bowl, Cx - 0.17, C1 - 0.3, 0.825));
      const bk = books([[0.28, 0.22, 0.035, 0xe3dacb, 0.1], [0.24, 0.19, 0.03, 0x2f5f8a, -0.1]]); c.add(at(bk, Cx - 0.17, my + 0.02, 0.825, 1.4));
      c.done();
    }
  }

  // ================================================================ TV LOUNGE
  // p27: ivory U-shaped sofa with its back under the north window, opening south to the TV wall (which is back to back
  // with the living room's feature wall), white square coffee table with a dark sculpture + greenery, one armchair angled
  // in at the open south-east corner. Detailing: Nero-marble TV panel between walnut flutes, floating media unit, roman
  // blind in the window, arc floor lamp, art on the east wall, olive tree in the corner by the drawing-room opening.
  const Tv = R('tv');
  let tvL = null;
  if (Tv && club) {
    const X0 = Tv.x0, X1 = Tv.x1, Y0 = Tv.y0, Y1 = Tv.y1;
    const nero = new THREE.MeshStandardMaterial({ color: srgb('#2c2826'), roughness: 0.12 });
    const veinCanvas = (() => {                                     // Nero-Marquina-style white veins
      const [c, g] = canvas(512, 1024); g.fillStyle = '#26221f'; g.fillRect(0, 0, 512, 1024);
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {                                 // soft flowing veins with fine branching
        let x = rnd() * 512, y = -40 + rnd() * 200; const main = i < 4;
        g.strokeStyle = `rgba(232,226,216,${main ? 0.55 : 0.28})`; g.lineWidth = main ? 2.2 : 1;
        g.shadowColor = 'rgba(232,226,216,0.6)'; g.shadowBlur = main ? 6 : 3;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 5; k++) {
          const nx = x + (rnd() - 0.5) * 260, ny = y + 160 + rnd() * 120;
          g.quadraticCurveTo(x + (rnd() - 0.5) * 200, (y + ny) / 2, nx, ny); x = nx; y = ny;
          if (main && rnd() < 0.6) {                                 // hairline branch
            g.stroke(); g.save(); g.lineWidth = 0.6; g.shadowBlur = 2; g.beginPath(); g.moveTo(x, y);
            g.quadraticCurveTo(x + (rnd() - 0.5) * 120, y + 40, x + (rnd() - 0.5) * 180, y + 80 + rnd() * 60); g.stroke(); g.restore();
            g.beginPath(); g.moveTo(x, y);
          }
        }
        g.stroke();
      }
      g.shadowBlur = 0;
      return ctex(c);
    })();
    nero.map = veinCanvas; nero.color.set(0xffffff);
    const whiteLac = new THREE.MeshStandardMaterial({ color: srgb('#f1eee8'), roughness: 0.18 });
    const screen = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.06, metalness: 0.4 });

    // ---- rug under the front of the U (warm taupe, fine border)
    {
      const u = unit('tvl_rug'), x0 = 8.72, x1 = 11.52, y0 = 14.15, y1 = 16.8, w = x1 - x0, d = y1 - y0;
      const [c, g] = canvas(512, Math.round(512 * d / w)), W = c.width, Hh = c.height;
      g.fillStyle = '#a3978a'; g.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 16000; i++) { const v = (rnd() - 0.5) * 0.24; g.fillStyle = `rgba(${v > 0 ? '255,248,236' : '0,0,0'},${Math.abs(v)})`; g.fillRect(rnd() * W, rnd() * Hh, 1 + rnd() * 3, 1 + rnd() * 2); }
      g.strokeStyle = '#d9d0c2'; g.lineWidth = 4; g.strokeRect(26, 26, W - 52, Hh - 52);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.022, d), new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 1 }));
      u.add(at(m, (x0 + x1) / 2, (y0 + y1) / 2, 0.011)); u.done();
    }

    // ---- U-sofa: back run along the north wall, west + east returns running south to R0
    const A0 = 7.93, A1 = 12.3, B1 = Y1 - 0.04, DD = 0.9, R0 = 15.25, ZS = 0.43;
    {
      const u = unit('tvl_sofa_n');
      u.box(sofaPlinth, A0 + 0.05, B1 - DD + 0.05, 0, A1 - 0.05, B1 - 0.05, 0.07);
      u.rb(sofaFab, A0, B1 - DD, 0.07, A1, B1, 0.3, 0.03);
      u.rb(sofaFab, A0, B1 - 0.14, 0.28, A1, B1, 0.66, 0.05);
      const sx0 = A0 + 0.34, sx1 = A1 - 0.34, n = Math.round((sx1 - sx0) / 0.86);
      for (let i = 0; i < n; i++) {
        const a = sx0 + ((sx1 - sx0) * i) / n, b = sx0 + ((sx1 - sx0) * (i + 1)) / n;
        u.rb(sofaFab, a + 0.004, B1 - DD - 0.015, 0.3, b - 0.004, B1 - 0.34, ZS + 0.02, 0.045);
      }
      const bx0 = A0 + 0.12, bx1 = A1 - 0.12, nb = Math.round((bx1 - bx0) / 0.95);
      for (let i = 0; i < nb; i++) {
        const a = bx0 + ((bx1 - bx0) * i) / nb, b = bx0 + ((bx1 - bx0) * (i + 1)) / nb;
        u.rb(sofaFab, a + 0.005, B1 - 0.34, 0.42, b - 0.005, B1 - 0.13, 0.84, 0.07);
      }
      for (const [c0, c1] of [[A0 + 0.12, A0 + 0.34], [A1 - 0.34, A1 - 0.12]]) u.rb(sofaFab, c0, B1 - DD - 0.015, 0.3, c1, B1 - 0.34, ZS + 0.02, 0.04);
      [[8.35, cushSand, 0.08], [8.8, cushOlive, -0.06], [9.85, cushTaupe, 0.04], [10.4, cushSand, -0.04], [11.45, cushOlive, 0.06], [11.9, cushRust, -0.08]]
        .forEach(([x, m, r]) => cushion(u, m, x, B1 - 0.42, 0.66, 0, 0.46, 0.3, r));
      u.done();
      for (const [side, x0, x1] of [['w', A0, A0 + DD], ['e', A1 - DD, A1]]) {
        const v = unit(`tvl_sofa_${side}`), back = side === 'w' ? [x0, x0 + 0.14] : [x1 - 0.14, x1];
        const seat = side === 'w' ? [x0 + 0.34, x1 + 0.015] : [x0 - 0.015, x1 - 0.34];
        const bc = side === 'w' ? [x0 + 0.13, x0 + 0.34] : [x1 - 0.34, x1 - 0.13];
        v.box(sofaPlinth, x0 + 0.05, R0 + 0.05, 0, x1 - 0.05, B1 - DD, 0.07);
        v.rb(sofaFab, x0, R0, 0.07, x1, B1 - DD + 0.02, 0.3, 0.03);
        v.rb(sofaFab, back[0], R0, 0.28, back[1], B1 - DD + 0.02, 0.66, 0.05);
        v.rb(sofaFab, x0, R0, 0.28, x1, R0 + 0.2, 0.62, 0.06);                         // arm at the open end
        const y0 = R0 + 0.2, y1 = B1 - DD - 0.015, m = Math.max(1, Math.round((y1 - y0) / 0.8));
        for (let i = 0; i < m; i++) { const a = y0 + ((y1 - y0) * i) / m, b = y0 + ((y1 - y0) * (i + 1)) / m; v.rb(sofaFab, seat[0], a + 0.004, 0.3, seat[1], b - 0.004, ZS + 0.02, 0.045); }
        v.rb(sofaFab, bc[0], R0 + 0.2, 0.42, bc[1], B1 - 0.34, 0.84, 0.07);
        const yaw = side === 'w' ? Math.PI / 2 : -Math.PI / 2, cx = side === 'w' ? x0 + 0.42 : x1 - 0.42;
        cushion(v, side === 'w' ? cushRust : cushTaupe, cx, R0 + 0.55, 0.66, yaw, 0.44, 0.3, 0.06);
        if (side === 'e') {                                                         // knitted throw over the east arm
          v.rb(cushSand, x0 + 0.06, R0 + 0.2, 0.3, x1 - 0.06, R0 + 0.42, 0.47, 0.03);
          v.rb(cushSand, x0 + 0.06, R0 - 0.012, 0.36, x1 - 0.06, R0 + 0.21, 0.635, 0.02);
        }
        v.done();
      }
    }

    // ---- white square coffee table (p27), dark sculpture + greenery
    const TX = 10.17, TY = 15.52;
    {
      const u = unit('tvl_ctable'), s = 0.5, TZc = 0.38;
      u.box(darkBronze, TX - s + 0.12, TY - s + 0.12, 0, TX + s - 0.12, TY + s - 0.12, 0.02);
      u.rb(whiteLac, TX - s + 0.14, TY - s + 0.14, 0.02, TX + s - 0.14, TY + s - 0.14, TZc - 0.04, 0.01);
      u.rb(slab, TX - s, TY - s, TZc - 0.04, TX + s, TY + s, TZc, 0.008);
      u.box(brass, TX - s + 0.135, TY - s + 0.135, TZc - 0.045, TX + s - 0.135, TY + s - 0.135, TZc - 0.04);
      const sc = new THREE.Group();                                  // abstract bronze sculpture: stacked offset forms
      const f1 = new THREE.Mesh(new THREE.TorusKnotGeometry(0.06, 0.022, 96, 12, 2, 3), darkBronze); f1.position.y = 0.16; sc.add(f1);
      const pl = cyl(0.012, 0.012, 0.08, darkBronze, 12); pl.position.y = 0.05; sc.add(pl);
      const ft = cyl(0.06, 0.07, 0.02, nero, 32); ft.position.y = 0.01; sc.add(ft);
      u.add(at(sc, TX - 0.15, TY + 0.14, TZc));
      const pot = lathe([[0, 0], [0.05, 0], [0.09, 0.05], [0.1, 0.1], [0.094, 0.104], [0, 0.09]], ceramic, 40); u.add(at(pot, TX + 0.16, TY - 0.14, TZc));
      for (let i = 0; i < 14; i++) {                                 // trailing greenery
        const a = rnd() * Math.PI * 2, rr = 0.02 + rnd() * 0.09, lf = new THREE.Mesh(new THREE.CircleGeometry(0.028, 8), leafMat);
        lf.scale.set(0.6, 1.3, 1); lf.position.copy(P(TX + 0.16 + Math.cos(a) * rr, TY - 0.14 + Math.sin(a) * rr, TZc + 0.1 + rnd() * 0.06));
        lf.rotation.set(-1.0 + rnd() * 0.7, a, rnd() - 0.5); u.add(lf);
      }
      const b = books([[0.3, 0.23, 0.035, 0xe6dfd2, 0.05], [0.26, 0.2, 0.03, 0x2f2b28, -0.12]]); u.add(at(b, TX + 0.14, TY + 0.18, TZc, -0.2));
      u.done();
    }

    // ---- armchair angled in at the open south-east corner (p27)
    club('tvl_armchair', 11.78, 14.6, face(11.78, 14.6, 10.0, 13.6), true);

    // ---- TV wall (south, back to back with the living feature wall): Nero panel between walnut flutes, 75" screen, floating unit
    {
      const u = unit('tvl_wall'), YS = Y0, TXc = 10.12, S0 = TXc - 1.15, S1 = TXc + 1.15, F0 = S0 - 0.75, F1 = S1 + 0.75;
      u.box(walnut, F0, YS, 0, F1, YS + 0.025, CZ);
      for (let s = F0 + 0.012; s < F1 - 0.03; s += 0.045) {
        if (s > S0 - 0.06 && s < S1 + 0.02) continue;
        u.rb(walnut, s, YS + 0.02, 0, s + 0.032, YS + 0.047, CZ, 0.012);
      }
      const panel = new THREE.Mesh(new THREE.BoxGeometry(S1 - S0, CZ, 0.03), nero);
      u.add(at(panel, TXc, YS + 0.035, CZ / 2));
      for (const xx of [S0 - 0.012, S1]) u.box(brass, xx, YS + 0.02, 0, xx + 0.012, YS + 0.055, CZ);
      u.box(LEDsoft, F0, YS + 0.05, CZ - 0.012, F1, YS + 0.06, CZ - 0.004);
      const tw = 1.68, th = 0.95, tz = 0.78;
      u.box(blackMetal, TXc - tw / 2, YS + 0.05, tz, TXc + tw / 2, YS + 0.08, tz + th);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(tw - 0.012, th - 0.012), screen);
      sc.position.copy(P(TXc, YS + 0.0805, tz + th / 2)); sc.rotation.y = Math.PI; u.add(sc);
      u.done();
      // floating media unit with soundbar
      const c = unit('tvl_media'), C0 = TXc - 1.5, C1 = TXc + 1.5, Cd = 0.42, Cb = YS + 0.05;
      c.box(walnut, C0, Cb, 0.22, C1, Cb + Cd, 0.52);
      for (let k = 1; k < 4; k++) { const s = C0 + ((C1 - C0) * k) / 4; c.box(carcassGap(), s - 0.002, Cb + Cd - 0.002, 0.23, s + 0.002, Cb + Cd + 0.001, 0.51); }
      c.box(slab, C0 - 0.01, Cb, 0.52, C1 + 0.01, Cb + Cd + 0.01, 0.545);
      c.box(brass, C0, Cb + Cd - 0.01, 0.215, C1, Cb + Cd + 0.002, 0.222);
      c.box(LEDsoft, C0 + 0.05, Cb + 0.05, 0.212, C1 - 0.05, Cb + Cd - 0.03, 0.215);
      c.rb(blackMetal, TXc - 0.5, Cb + 0.1, 0.545, TXc + 0.5, Cb + 0.2, 0.615, 0.02);
      c.add(at(vaseStems(0.34, 0.09, ceramic, 7), C0 + 0.3, Cb + 0.22, 0.545));
      const bk = books([[0.32, 0.24, 0.04, 0xd9cfbf, 0.05], [0.28, 0.22, 0.032, 0x6b4a36, -0.1]]); c.add(at(bk, C1 - 0.35, Cb + 0.22, 0.545, 0.1));
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.07, 32, 20), stone); c.add(at(sph, C1 - 0.35, Cb + 0.22, 0.545 + bk.userData.h + 0.07));
      c.done();
    }

    // ---- roman blind in the north window (sofa sits under it)
    {
      const o = plan.openings.find((q) => q.id === 'tv_window'), u = unit('tvl_blind');
      const x0 = o ? o.rect[0] : 9.16, x1 = o ? o.rect[2] : 10.96, yb = Y1 - 0.05;
      u.box(linen, x0 - 0.06, yb - 0.01, 2.32, x1 + 0.06, yb + 0.02, 2.4);
      for (let k = 0; k < 4; k++) { const z = 2.32 - k * 0.11; u.rb(linen, x0 - 0.05, yb - 0.045, z - 0.11, x1 + 0.05, yb + 0.01, z, 0.025); }
      u.box(brass, x0 - 0.05, yb - 0.05, 1.86, x1 + 0.05, yb - 0.035, 1.875);
      u.done();
    }

    // ---- art on the east wall over the armchair, arc floor lamp beside it
    {
      const u = unit('tvl_art'), w = 1.0, h = 1.3, z0 = 1.12, y = 14.45;
      u.box(walnut, X1 - 0.045, y - w / 2 - 0.025, z0 - 0.025, X1, y + w / 2 + 0.025, z0 + h + 0.025);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artTex(w, h, ['#ece5d9', '#2f2b28', '#c99a5c', '#77838e'], 'arcs'));
      pl.position.copy(P(X1 - 0.047, y, z0 + h / 2)); pl.rotation.y = -Math.PI / 2; u.add(pl);
      u.done();
      const l = unit('tvl_lamp'), bx = 12.08, by = 13.55, tipX = 11.55, tipY = 14.25;
      l.add(at(cyl(0.16, 0.17, 0.05, nero, 40), bx, by, 0.025));
      const curve = new THREE.CubicBezierCurve3(P(bx, by, 0.05), P(bx, by, 1.6), P(bx - 0.1, by + 0.2, 2.15), P(tipX, tipY, 1.95));
      l.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.011, 10), brass));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), brass); dome.material = brass.clone(); dome.material.side = THREE.DoubleSide;
      l.add(at(dome, tipX, tipY, 1.78));
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 12), opal); l.add(at(bulb, tipX, tipY, 1.76));
      l.done();
      tvL = new THREE.PointLight(0xffc98a, 0, 4.5, 1.6); tvL.position.copy(P(tipX, tipY, 1.6)); lights.add(tvL);
    }

    // ---- olive tree in the south-west corner, beside the drawing-room opening
    {
      const u = unit('tvl_plant'), x = X0 + 0.3, y = Y0 + 0.32;
      u.add(at(lathe([[0, 0], [0.15, 0], [0.2, 0.06], [0.21, 0.5], [0.2, 0.52], [0, 0.5]], darkBronze, 40), x, y, 0));
      const trunk = new THREE.CatmullRomCurve3([P(x, y, 0.45), P(x + 0.03, y + 0.02, 0.9), P(x - 0.02, y + 0.04, 1.3), P(x + 0.02, y + 0.02, 1.55)]);
      u.add(new THREE.Mesh(new THREE.TubeGeometry(trunk, 24, 0.025, 8), stemMat));
      for (let b = 0; b < 8; b++) {
        const a = rnd() * Math.PI * 2, len = 0.22 + rnd() * 0.2, z0 = 1.2 + rnd() * 0.35;
        const tip = P(x + Math.cos(a) * len, y + Math.sin(a) * len, z0 + 0.25 + rnd() * 0.2);
        u.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(P(x, y, z0), P(x + Math.cos(a) * len * 0.4, y + Math.sin(a) * len * 0.4, z0 + 0.18), tip), 10, 0.008, 6), stemMat));
        for (let k = 0; k < 110; k++) {
          const lf = new THREE.Mesh(new THREE.CircleGeometry(0.03, 6), leafMat); lf.scale.set(0.38, 1.5, 1);
          const r = Math.cbrt(rnd()) * 0.2, th = rnd() * 6.28, ph = Math.acos(2 * rnd() - 1);
          lf.position.copy(tip).add(new THREE.Vector3(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.8, r * Math.sin(ph) * Math.sin(th)));
          lf.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28); u.add(lf);
        }
      }
      u.done();
    }
  }

  // ================================================================ BEDROOM 4
  // p27: double bed with its headboard on the east wall, full-length wardrobe (latticed doors) on the south wall,
  // walnut media unit on the west wall facing the bed, two easy chairs + a round table under the north window.
  // p30: other bedrooms - imported marble flooring. Detailing: channel-tufted headboard wall with a walnut ledge,
  // floating bedsides with opal pendants, cane-panel sliding doors, upholstered bench, roman blind, corner plant.
  const B4 = R('bed4');
  let b4L = null;
  if (B4 && club) {
    const X0 = B4.x0, X1 = B4.x1, Y0 = B4.y0, Y1 = B4.y1, BY = 15.25;
    const linenN = linen.normalMap || null;
    const slate = new THREE.MeshStandardMaterial({ color: srgb('#6c7d8a'), roughness: 0.95, normalMap: linenN });
    const slateUph = new THREE.MeshStandardMaterial({ color: srgb('#7d8b95'), roughness: 0.96, normalMap: boucleN, normalScale: new THREE.Vector2(0.6, 0.6) });
    const sheet = new THREE.MeshStandardMaterial({ color: srgb('#f4f1ec'), roughness: 0.9, normalMap: linenN });
    const screen = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.06, metalness: 0.4 });

    // ---- rug under the lower two-thirds of the bed
    {
      const u = unit('b4_rug'), x0 = 16.25, x1 = 18.65, y0 = 13.8, y1 = 16.7, w = x1 - x0, d = y1 - y0;
      const [c, g] = canvas(512, Math.round(512 * d / w)), W = c.width, Hh = c.height;
      g.fillStyle = '#d3c9bb'; g.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 16000; i++) { const v = (rnd() - 0.5) * 0.2; g.fillStyle = `rgba(${v > 0 ? '255,250,240' : '0,0,0'},${Math.abs(v)})`; g.fillRect(rnd() * W, rnd() * Hh, 1 + rnd() * 3, 1 + rnd() * 2); }
      g.strokeStyle = '#8f8478'; g.lineWidth = 6; g.strokeRect(24, 24, W - 48, Hh - 48);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 1 }));
      u.add(at(m, (x0 + x1) / 2, (y0 + y1) / 2, 0.01)); u.done();
    }

    // ---- headboard wall: slate channel-tufted panels, walnut ledge with LED, art above
    const HX = X1 - 0.015;
    {
      const u = unit('b4_headwall'), h0 = 13.75, h1 = 16.75, n = 10;
      for (let i = 0; i < n; i++) {
        const a = h0 + ((h1 - h0) * i) / n, b = h0 + ((h1 - h0) * (i + 1)) / n;
        u.rb(slateUph, HX - 0.07, a + 0.004, 0.22, HX, b - 0.004, 1.32, 0.03);
      }
      u.box(walnut, HX - 0.15, h0 - 0.03, 1.32, HX, h1 + 0.03, 1.36);
      u.box(brass, HX - 0.152, h0 - 0.03, 1.355, HX - 0.146, h1 + 0.03, 1.36);
      u.box(LEDsoft, HX - 0.14, h0, 1.316, HX - 0.12, h1, 1.32);
      const w = 1.5, h = 0.75, z0 = 1.58;
      u.box(walnut, HX - 0.04, BY - w / 2 - 0.025, z0 - 0.025, HX, BY + w / 2 + 0.025, z0 + h + 0.025);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artTex(w, h, ['#ece6db', '#6c7d8a', '#c99a5c', '#3a3431'], 'arcs'));
      pl.position.copy(P(HX - 0.042, BY, z0 + h / 2)); pl.rotation.y = -Math.PI / 2; u.add(pl);
      u.done();
    }

    // ---- bed (1.8 m mattress), walnut frame on a shadow plinth, slate duvet + taupe runner, pillows
    {
      const u = unit('b4_bed'), xa = 17.05, xb = HX - 0.08, ya = BY - 0.95, yb = BY + 0.95;
      u.box(darkBronze, xa + 0.12, ya + 0.12, 0, xb - 0.08, yb - 0.12, 0.1);
      u.rb(walnut, xa, ya, 0.1, xb, yb, 0.32, 0.02);
      u.rb(sheet, xa + 0.05, ya + 0.05, 0.32, xb - 0.02, yb - 0.05, 0.55, 0.05);
      u.rb(slate, xa - 0.03, ya - 0.035, 0.27, xb - 0.55, yb + 0.035, 0.6, 0.07);          // duvet, draped over the sides + foot, turned back below the pillows
      u.rb(slate, xb - 0.6, ya - 0.03, 0.29, xb - 0.5, yb + 0.03, 0.63, 0.05);             // soft roll where it turns back
      u.rb(sheet, xb - 0.62, ya + 0.03, 0.55, xb - 0.5, yb - 0.03, 0.61, 0.02);          // folded sheet edge
      u.rb(cushSand, xa + 0.22, ya - 0.05, 0.25, xa + 0.68, yb + 0.05, 0.615, 0.012);      // runner across the foot, falling over both sides
      for (const [p0, p1] of [[ya + 0.1, BY - 0.04], [BY + 0.04, yb - 0.1]]) {
        u.rb(sheet, xb - 0.38, p0, 0.55, xb - 0.04, p1, 0.72, 0.06);                      // sleeping pillows
        u.rb(sheet, xb - 0.2, p0 + 0.03, 0.62, xb - 0.06, p1 - 0.03, 0.98, 0.07);         // euro shams, upright
      }
      cushion(u, slate, xb - 0.42, BY - 0.27, 0.82, -Math.PI / 2, 0.42, 0.3, 0.06);
      cushion(u, slate, xb - 0.42, BY + 0.27, 0.82, -Math.PI / 2, 0.42, 0.3, -0.06);
      cushion(u, cushRust, xb - 0.5, BY, 0.78, -Math.PI / 2, 0.36, 0.25, 0);
      u.done();
      // upholstered bench at the foot
      const b = unit('b4_bench'), bx0 = 16.55, bx1 = 16.98, by0 = BY - 0.68, by1 = BY + 0.68;
      for (const [lx, ly] of [[bx0 + 0.05, by0 + 0.05], [bx1 - 0.05, by0 + 0.05], [bx0 + 0.05, by1 - 0.05], [bx1 - 0.05, by1 - 0.05]]) b.add(at(cyl(0.018, 0.013, 0.3, walnut, 12), lx, ly, 0.15));
      b.rb(walnut, bx0, by0, 0.29, bx1, by1, 0.32, 0.01);
      b.rb(slateUph, bx0, by0, 0.32, bx1, by1, 0.45, 0.04);
      b.done();
    }

    // ---- floating bedsides + opal pendants
    for (const [nm, y0, y1] of [['s', 13.75, 14.22], ['n', 16.28, 16.75]]) {
      const u = unit(`b4_side_${nm}`), x0 = HX - 0.07 - 0.46, x1 = HX - 0.07, y = (y0 + y1) / 2;
      u.box(walnut, x0, y0, 0.34, x1, y1, 0.54);
      u.box(carcassGap(), x0 - 0.001, y0 + 0.01, 0.438, x0 + 0.002, y1 - 0.01, 0.442);
      u.box(brass, x0 - 0.012, y - 0.08, 0.48, x0, y + 0.08, 0.49);
      u.box(slab, x0 - 0.01, y0 - 0.01, 0.54, x1, y1 + 0.01, 0.56);
      u.box(LEDsoft, x0 + 0.05, y0 + 0.05, 0.335, x1 - 0.03, y1 - 0.05, 0.338);
      const bk = books([[0.22, 0.16, 0.03, 0xd9cfbf, 0.2], [0.19, 0.14, 0.025, 0x6c7d8a, 0.05]]); u.add(at(bk, x0 + 0.2, y, 0.56, 0.3));
      if (nm === 'n') u.add(at(vaseStems(0.18, 0.05, ceramic, 3), x0 + 0.12, y + 0.12, 0.56));
      else { const cl = lathe([[0, 0], [0.045, 0], [0.05, 0.1], [0.025, 0.16], [0.02, 0.2], [0, 0.2]], glassClear, 24); u.add(at(cl, x0 + 0.12, y - 0.12, 0.56)); }
      const px = x0 + 0.2, pz = 1.12;
      u.add(at(cyl(0.0012, 0.0012, CZ - pz - 0.1, steel, 4), px, y, (CZ + pz + 0.1) / 2));
      u.add(at(cyl(0.035, 0.035, 0.012, brass, 24), px, y, CZ - 0.006));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 8, 48), brass); u.add(at(ring, px, y, pz, 0));
      const cap = cyl(0.02, 0.025, 0.04, brass, 16); u.add(at(cap, px, y, pz + 0.1));
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 20), opal); u.add(at(gl, px, y, pz));
      u.done();
    }
    b4L = new THREE.PointLight(0xffc98a, 0, 4.5, 1.6); b4L.position.copy(P(HX - 0.5, BY, 1.15)); lights.add(b4L);

    // ---- wardrobe along the south wall: walnut carcass, three sliding doors with cane inset panels, brass pulls
    {
      const u = unit('b4_wardrobe'), W0 = 16.2, W1 = X1 - 0.01, Wd = 0.6, top = CZ - 0.02;
      const [c, g] = canvas(256, 256);                                 // woven cane: warm straw with dark open octagons
      g.fillStyle = '#c8ab7e'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#3b2c20';
      for (let yy = 0; yy < 256; yy += 32) for (let xx = 0; xx < 256; xx += 32) {
        g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; g.lineTo(xx + 16 + Math.cos(a) * 9, yy + 16 + Math.sin(a) * 9); } g.fill();
      }
      g.strokeStyle = 'rgba(90,64,40,0.5)'; g.lineWidth = 2;
      for (let k = -256; k < 512; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 256, 256); g.stroke(); g.beginPath(); g.moveTo(k + 256, 0); g.lineTo(k, 256); g.stroke(); }
      u.box(sofaPlinth, W0 + 0.02, Y0, 0, W1, Y0 + Wd - 0.04, 0.08);
      u.box(walnut, W0, Y0, 0.08, W1, Y0 + Wd - 0.05, top);
      const n = 3, pw = (W1 - W0) / n;
      for (let i = 0; i < n; i++) {
        const a = W0 + pw * i - (i ? 0.02 : 0), b = W0 + pw * (i + 1) + (i < n - 1 ? 0.02 : 0), yf = Y0 + Wd - 0.05 + (i % 2 ? 0.035 : 0), yb = yf + 0.025;
        u.box(walnut, a, yf, 0.08, b, yb, top);
        const iw = b - a - 0.16, ih = top - 0.08 - 0.32, t = ctex(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(iw / 0.16, ih / 0.16);
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(iw, ih), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }));
        pl.position.copy(P((a + b) / 2, yb + 0.001, 0.08 + 0.16 + ih / 2)); pl.rotation.y = Math.PI; u.add(pl);
        const px = i === 0 ? b - 0.06 : a + 0.05;
        u.box(brass, px, yb, 0.85, px + 0.012, yb + 0.03, 1.45);
      }
      u.done();
    }

    // ---- west wall: fluted walnut TV panel + floating unit, facing the bed
    {
      const u = unit('b4_media'), M0 = 13.95, M1 = 15.5, TYc = 14.8, ux = X0 + 0.005;
      for (let s = M0; s < M1 - 0.03; s += 0.045) u.rb(walnut, ux, s, 0.62, ux + 0.03, s + 0.032, 2.25, 0.012);
      u.box(walnut, ux, M0 - 0.01, 0.3, ux + 0.4, M1 + 0.01, 0.58);
      u.box(carcassGap(), ux + 0.399, (M0 + M1) / 2 - 0.002, 0.31, ux + 0.402, (M0 + M1) / 2 + 0.002, 0.57);
      u.box(slab, ux, M0 - 0.02, 0.58, ux + 0.41, M1 + 0.02, 0.6);
      u.box(brass, ux + 0.39, M0 - 0.01, 0.292, ux + 0.402, M1 + 0.01, 0.3);
      const tw = 1.23, th = 0.7, tz = 1.0;
      u.box(blackMetal, ux + 0.03, TYc - tw / 2, tz, ux + 0.055, TYc + tw / 2, tz + th);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(tw - 0.01, th - 0.01), screen); sc.position.copy(P(ux + 0.056, TYc, tz + th / 2)); sc.rotation.y = Math.PI / 2; u.add(sc);
      u.add(at(vaseStems(0.28, 0.08, ceramic, 6), ux + 0.2, M0 + 0.2, 0.6));
      const sph = new THREE.Mesh(new THREE.SphereGeometry(0.06, 32, 20), stone); u.add(at(sph, ux + 0.2, M1 - 0.22, 0.66));
      u.done();
    }

    // ---- window corner: two easy chairs + drum table (p27), corner plant, roman blind
    club('b4_chair_1', 15.55, Y1 - 0.45, 0, true);
    club('b4_chair_2', 16.85, Y1 - 0.45, 0, true);
    {
      const u = unit('b4_table'), x = 16.2, y = Y1 - 0.4;
      u.add(at(lathe([[0, 0], [0.19, 0], [0.19, 0.48], [0, 0.48]], walnut, 40), x, y, 0));
      u.add(at(cyl(0.2, 0.2, 0.02, slab, 40), x, y, 0.49));
      u.add(at(cyl(0.192, 0.192, 0.01, brass, 40), x, y, 0.475));
      const bk = books([[0.2, 0.15, 0.025, 0xe6dfd2, 0.3]]); u.add(at(bk, x, y, 0.5, 0.4));
      u.done();
      const p = unit('b4_plant'), qx = X0 + 0.28, qy = Y1 - 0.3;
      p.add(at(lathe([[0, 0], [0.13, 0], [0.17, 0.05], [0.18, 0.42], [0.17, 0.44], [0, 0.42]], ceramic, 40), qx, qy, 0));
      for (let k = 0; k < 7; k++) {
        const a = rnd() * Math.PI * 2, h = 0.9 + rnd() * 0.6, tip = P(qx + Math.cos(a) * 0.18, qy + Math.sin(a) * 0.18, h);
        p.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(P(qx, qy, 0.4), P(qx + Math.cos(a) * 0.05, qy + Math.sin(a) * 0.05, h * 0.7), tip), 10, 0.009, 6), stemMat));
        for (let j = 0; j < 6; j++) {
          const lf = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10), leafMat); lf.scale.set(0.8, 1.2, 1);
          lf.position.copy(tip).add(new THREE.Vector3((rnd() - 0.5) * 0.22, -j * 0.09 + (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.22));
          lf.rotation.set(-0.6 + rnd() * 1.2, rnd() * 6.28, (rnd() - 0.5) * 0.6); p.add(lf);
        }
      }
      p.done();
      const o = plan.openings.find((q) => q.id === 'bed4_window'), bl = unit('b4_blind');
      const x0 = o ? o.rect[0] : 15.91, x1 = o ? o.rect[2] : 18.31, yb = Y1 - 0.05;
      bl.box(linen, x0 - 0.06, yb - 0.01, 2.32, x1 + 0.06, yb + 0.02, 2.4);
      for (let k = 0; k < 4; k++) { const z = 2.32 - k * 0.11; bl.rb(linen, x0 - 0.05, yb - 0.045, z - 0.11, x1 + 0.05, yb + 0.01, z, 0.025); }
      bl.box(brass, x0 - 0.05, yb - 0.05, 1.86, x1 + 0.05, yb - 0.035, 1.875);
      bl.done();
    }
  }

  // ---------------------------------------------------------------- day / evening
  const extraLights = [];                                // [light, day, evening] - added by room_rest.js
  function setLevel(k) {
    const eve = k > 0;
    for (const [l, d, e] of extraLights) l.intensity = eve ? e : d;
    if (drwL) drwL.intensity = eve ? 2.2 : 0.45;
    if (tvL) tvL.intensity = eve ? 1.4 : 0.2;
    if (b4L) b4L.intensity = eve ? 1.2 : 0.15;
    livL.intensity = eve ? 2.4 : 0.5;
    dinL.forEach((l) => { l.intensity = eve ? 2.0 : 0.4; });
    opal.emissiveIntensity = eve ? 1.6 : 0.5;
    for (const r of ledRings) r.material.color.setRGB(1, 0.8, 0.55).multiplyScalar(eve ? 2.4 : 1.1);
    picLED.color.setRGB(1, 0.8, 0.55).multiplyScalar(eve ? 2.4 : 0.9);
    for (const s of lampShades) s.material.emissiveIntensity = eve ? 0.9 : 0.15;
    for (const f of candleFlames) f.visible = eve;
  }
  setLevel(0);
  // shared toolkit for room_rest.js (remaining rooms use the same pieces + materials)
  const kit = { unit, cushion, cushionGeo, books, vaseStems, candle, bouquet, artTex, ctex, canvas, at, cyl, lathe, rnd, rbGeo, shade,
    club, rbm, face, carcassGap, srgb, extraLights, lampShades, candleFlames, lights, H, CZ, R,
    m: { walnut, sofaFab, sofaPlinth, chairFab, cushRust, cushSand, cushOlive, cushTaupe, slab, darkBronze, LED, LEDsoft, opal, flame, wax, glassClear,
      porcelain, steel, stone, petal, mirrorMat, stemMat, linen, blackMetal, brass, ceramic, leafMat, charcoal, boucleN } };
  return { lights, setLevel, kit };
}
