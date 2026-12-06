// Master bedroom, dressed to the IRIS brochure "Guest Room":
// lime-plaster feature wall washed by hidden light, tall oak panel with a brown suede headboard,
// oak panelling with a slatted dado, white + grey bedding with a charcoal throw, channel-tufted
// velvet bench, fluted walnut bedsides, black/gold lattice pendants, wire clock, grey diptych,
// fig plant, grey loop-pile carpet, sheer curtains, shadow-gap ceiling.
// Everything is in plan metres (x east, y north, z up), measured off the room's real walls.

export function createRoomMbed(ctx) {
  const { THREE, P, planBox, mergeGeometries, material, worldUV, RoundedBoxGeometry, groups, plan } = ctx;
  const room = plan.rooms.find((q) => q.id === 'mbed');
  if (!room) return { lights: new THREE.Group(), setLevel() {} };
  const xs = room.poly.map((p) => p[0]), ys = room.poly.map((p) => p[1]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
  const H = plan.wall_height, CZ = H - 0.25;            // underside of the perimeter false ceiling
  const lights = new THREE.Group();
  const WARM = 0xffcf96;

  // ---------------------------------------------------------------- helpers
  let seed = 7;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shade = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
  const put = (o, name) => { o.name = name; groups.furniture.add(shade(o)); return o; };
  const boxMesh = (list, mat, uvScale) => new THREE.Mesh(
    worldUV(mergeGeometries(list.map((b) => planBox(...b).toNonIndexed())), uvScale ?? mat.userData.scale ?? 1), mat);
  const rbox = (w, h, d, r, mat, uv = 0.5) => new THREE.Mesh(worldUV(new RoundedBoxGeometry(w, h, d, 4, r), uv), mat);
  function pillowGeo(w, h, t, sq = 0.45) {
    const g = new THREE.SphereGeometry(1, 64, 40), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const px = Math.sign(x) * Math.pow(Math.abs(x), sq), py = Math.sign(y) * Math.pow(Math.abs(y), sq);
      const sag = 1 - 0.07 * (1 - py * py) * Math.abs(px);       // edges pull in a little between the corners
      const dent = 1 - 0.18 * Math.exp(-(px * px * 3 + py * py * 4));
      p.setXYZ(i, px * w / 2 * (1 - 0.05 * py * py), py * h / 2 * sag, z * t / 2 * Math.pow(1 - Math.min(1, px * px * py * py), 0.6) * (z > 0 ? dent : 1));
    }
    g.computeVertexNormals();
    return worldUV(g, 0.5);
  }
  const pillow = (w, h, t, mat) => new THREE.Mesh(pillowGeo(w, h, t), mat);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const ctex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };

  // ---------------------------------------------------------------- materials
  const oak = material('oak_pale');
  const walnut = material('wood_walnut');
  const suede = material('suede_brown');
  const linen = material('bedding_white');
  const linenN = linen.normalMap, boucleN = material('fabric_grey').normalMap;
  const greyLinen = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.55, 0.55, 0.54, THREE.SRGBColorSpace), roughness: 0.95, normalMap: linenN });
  const charcoal = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.24, 0.235, 0.23, THREE.SRGBColorSpace), roughness: 1, normalMap: boucleN });
  charcoal.normalScale.set(0.9, 0.9);
  const velvet = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.47, 0.47, 0.46, THREE.SRGBColorSpace), roughness: 0.75,
    sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(0.85, 0.85, 0.84), normalMap: boucleN });
  velvet.normalScale.set(0.25, 0.25);
  const blackMetal = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.38, metalness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc19a5b, roughness: 0.28, metalness: 1 });
  const shadowGap = new THREE.MeshBasicMaterial({ color: 0x1a1816 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xf1eee8, roughness: 0.42 });
  const driedMat = new THREE.MeshStandardMaterial({ color: 0x8b6d4e, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x31492c, roughness: 0.55, side: THREE.DoubleSide });
  // plain transparent glass: 'transmission' on a few tiny vases made three.js render the whole flat twice per frame
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.3 });
  const water = new THREE.MeshPhysicalMaterial({ color: 0xe1efe9, roughness: 0.02, transparent: true, opacity: 0.45 });

  // ---------------------------------------------------------------- lime-plaster feature wall (south wall, behind the bed)
  // Canvas: mottled lime wash, trowel sweeps and hairline cracks. The same relief drives a bump map,
  // so the light grazing down the wall picks out the texture.
  const PW = X1 - 22.30, PH = CZ;
  const [pc, pg] = canvas(1400, Math.round(1400 * PH / PW));
  const [bc, bg] = canvas(pc.width, pc.height);
  pg.fillStyle = '#c9c0b2'; pg.fillRect(0, 0, pc.width, pc.height);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, bc.width, bc.height);
  const blob = (g, x, y, r, col) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (const [n, r0, r1, a] of [[70, 140, 320, 0.13], [500, 30, 110, 0.09], [4000, 3, 14, 0.07]]) {
    for (let i = 0; i < n; i++) {
      const x = rnd() * pc.width, y = rnd() * pc.height, r = r0 + rnd() * (r1 - r0), light = rnd() < 0.5;
      blob(pg, x, y, r, light ? `rgba(246,240,229,${a})` : `rgba(122,108,92,${a})`);
      blob(bg, x, y, r, light ? `rgba(255,255,255,${a * 1.4})` : `rgba(0,0,0,${a * 1.4})`);
    }
  }
  for (let i = 0; i < 160; i++) {             // trowel sweeps: long thin arcs
    const x = rnd() * pc.width, y = rnd() * pc.height, len = 60 + rnd() * 220, a = rnd() * Math.PI;
    for (const [g, col] of [[pg, `rgba(${rnd() < 0.5 ? '240,233,220' : '140,126,110'},0.10)`], [bg, `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},0.07)`]]) {
      g.strokeStyle = col; g.lineWidth = 6 + rnd() * 18; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + 20, y + Math.sin(a) * len * 0.5 - 20, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
  }
  function crack(x, y, ang, steps, w) {
    let px = x, py = y;
    for (let s = 0; s < steps; s++) {
      ang += (rnd() - 0.5) * 0.9;
      const nx = px + Math.cos(ang) * (4 + rnd() * 7), ny = py + Math.sin(ang) * (4 + rnd() * 7);
      for (const [g, col, lw] of [[pg, 'rgba(96,84,72,0.32)', w], [bg, 'rgba(0,0,0,0.55)', w * 1.2]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      }
      px = nx; py = ny;
      if (rnd() < 0.06 && w > 0.5) crack(px, py, ang + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6), steps * 0.4 | 0, w * 0.6);
    }
  }
  for (let i = 0; i < 22; i++) crack(rnd() * pc.width, rnd() * pc.height, rnd() * Math.PI * 2, 10 + rnd() * 30 | 0, 0.5 + rnd() * 0.6);
  const plasterMat = new THREE.MeshStandardMaterial({ map: ctex(pc), bumpMap: ctex(bc, false), bumpScale: 1.4, roughness: 0.93 });
  {
    const g = new THREE.PlaneGeometry(PW, PH);
    const m = new THREE.Mesh(g, plasterMat);
    m.position.copy(P(22.30 + PW / 2, Y0 + 0.006, PH / 2));
    m.rotation.y = Math.PI;                      // face north, into the room
    put(m, 'mbed_plaster');
  }

  // ---------------------------------------------------------------- tall oak panel behind the bed (vertical reveals) + ledge
  const BX = 24.05, PANEL = [22.36, 25.76], PZ = 1.5, PT = 0.03;
  {
    const slabs = [], n = 9, w = (PANEL[1] - PANEL[0]) / n;
    for (let i = 0; i < n; i++) slabs.push([PANEL[0] + i * w + 0.004, Y0 + 0.008, 0, PANEL[0] + (i + 1) * w - 0.004, Y0 + 0.008 + PT, PZ]);
    const panel = boxMesh(slabs, oak);
    const back = boxMesh([[PANEL[0], Y0 + 0.004, 0, PANEL[1], Y0 + 0.012, PZ]], shadowGap, 1);
    const ledge = boxMesh([[PANEL[0] - 0.01, Y0 + 0.004, PZ, PANEL[1] + 0.01, Y0 + 0.11, PZ + 0.03]], oak);
    const g = new THREE.Group(); g.add(panel, back, ledge); put(g, 'mbed_panel');
    // warm LED hidden on the back of the ledge: washes the plaster upward
    const led = boxMesh([[PANEL[0] + 0.05, Y0 + 0.012, PZ + 0.03, PANEL[1] - 0.05, Y0 + 0.024, PZ + 0.036]],
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(3) }), 1);
    g.add(led);
  }

  // ---------------------------------------------------------------- oak panelling + slatted dado (west wall, up to the door)
  {
    const yA = Y0 + 0.02, yB = 5.07 - 0.12, x = X0 + 0.002;
    const slabs = [], n = Math.round((yB - yA) / 0.45), w = (yB - yA) / n;
    for (let i = 0; i < n; i++) slabs.push([x, yA + i * w + 0.004, 0.92, x + 0.025, yA + (i + 1) * w - 0.004, CZ - 0.02]);
    const slats = [];
    for (let y = yA; y + 0.03 <= yB; y += 0.05) slats.push([x, y, 0.06, x + 0.035, y + 0.03, 0.9]);
    const g = new THREE.Group();
    g.add(boxMesh(slabs, oak), boxMesh(slats, oak),
      boxMesh([[x, yA, 0.9, x + 0.045, yB, 0.92]], oak),                         // dado cap
      boxMesh([[x, yA, 0, x + 0.03, yB, 0.06]], shadowGap, 1),                    // recessed plinth
      boxMesh([[x, yA, 0.06, x + 0.004, yB, CZ]], shadowGap, 1));                 // reveal backing
    put(g, 'mbed_panelling');
  }

  // ---------------------------------------------------------------- shadow-gap line where walls meet the false ceiling
  {
    const t = 0.012, z0 = CZ - 0.014;
    const g = boxMesh([[X0, Y0, z0, X1, Y0 + t, CZ], [X0, Y1 - t, z0, X1, Y1, CZ], [X0, Y0, z0, X0 + t, Y1, CZ], [X1 - t, Y0, z0, X1, Y1, CZ]], shadowGap, 1);
    g.castShadow = false; groups.furniture.add(g);
  }

  // ---------------------------------------------------------------- bed (local: headboard face at z = 0, foot toward +z)
  const bed = new THREE.Group();
  {
    const add = (m, x, y, z, rx = 0, ry = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, 0); bed.add(m); return m; };
    for (const sx of [-1, 1]) add(rbox(0.975, 1.0, 0.09, 0.03, suede, 0.35), sx * 0.495, 0.88, -0.045);             // two suede panels
    add(rbox(1.96, 0.26, 2.15, 0.025, suede, 0.35), 0, 0.19, 1.095);                                                 // upholstered base
    add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 2.0), shadowGap), 0, 0.03, 1.1);                            // recessed kick
    add(rbox(1.86, 0.24, 2.06, 0.06, linen, 0.6), 0, 0.43, 1.07);                                                    // mattress
    add(rbox(1.98, 0.08, 1.62, 0.035, linen, 0.6), 0, 0.585, 1.41);                                                  // duvet
    for (const sx of [-1, 1]) add(rbox(0.04, 0.22, 1.62, 0.018, linen, 0.6), sx * 1.0, 0.49, 1.41);   // duvet hangs short of the
    add(rbox(1.98, 0.22, 0.04, 0.018, linen, 0.6), 0, 0.5, 2.22);                                        // upholstered base
    add(rbox(1.99, 0.09, 0.26, 0.04, linen, 0.6), 0, 0.625, 0.66);                                                   // turned-down fold
    add(rbox(2.06, 0.028, 0.5, 0.012, charcoal, 0.4), 0, 0.638, 1.72);                                               // charcoal throw
    for (const sx of [-1, 1]) add(rbox(0.025, 0.3, 0.5, 0.01, charcoal, 0.4), sx * 1.035, 0.5, 1.72);
    for (const sx of [-1, 1]) {
      add(pillow(0.68, 0.56, 0.22, greyLinen), sx * 0.47, 0.8, 0.16, -0.38, sx * -0.05);                             // grey euro shams
      add(pillow(0.78, 0.48, 0.22, linen), sx * 0.45, 0.72, 0.36, -0.72, sx * 0.06);                                  // white pillows, leaning back
    }
    add(pillow(0.52, 0.32, 0.17, charcoal), 0.1, 0.69, 0.56, -0.62, 0.08);                                          // dark cushion
    add(pillow(0.44, 0.44, 0.17, linen), -0.32, 0.72, 0.54, -0.6, -0.16);                                           // white cushion
    bed.position.copy(P(BX, Y0 + 0.008 + PT + 0.003, 0));
    bed.rotation.y = Math.PI;
    put(bed, 'mbed_bed_brochure');
  }

  // ---------------------------------------------------------------- fluted walnut bedside tables, styled
  function bedside(cx) {
    const t = new THREE.Group();
    const W = 0.5, D = 0.4, Ht = 0.5;
    const top = new THREE.Mesh(worldUV(new RoundedBoxGeometry(W + 0.02, 0.03, D + 0.02, 3, 0.008), 1), walnut); top.position.y = Ht + 0.015;
    const core = new THREE.Mesh(worldUV(new THREE.BoxGeometry(W - 0.03, Ht - 0.06, D - 0.03), 1), walnut); core.position.y = 0.06 + (Ht - 0.06) / 2;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.06, D - 0.08), shadowGap); plinth.position.y = 0.03;
    const flutes = [], r = 0.0125, h = Ht - 0.06;
    const fl = (x, z) => { const g = new THREE.CylinderGeometry(r, r, h, 10); g.translate(x, 0.06 + h / 2, z); flutes.push(g); };
    for (let x = -W / 2 + 0.015 + r; x <= W / 2 - 0.015 - r + 1e-6; x += 0.026) fl(x, D / 2 - 0.015);
    for (let z = -D / 2 + 0.015 + r; z <= D / 2 - 0.015 - r + 1e-6; z += 0.026) { fl(-W / 2 + 0.015, z); fl(W / 2 - 0.015, z); }
    const fm = new THREE.Mesh(worldUV(mergeGeometries(flutes), 1), walnut);
    t.add(top, core, plinth, fm);
    t.position.copy(P(cx, Y0 + 0.008 + PT + 0.02 + D / 2, 0));
    t.rotation.y = Math.PI;
    return t;
  }
  const sideL = put(bedside(BX - 1.36), 'mbed_side_l');
  const sideR = put(bedside(BX + 1.33), 'mbed_side_r');
  const TOP = 0.53;
  function onSide(side, obj, dx, dz, ry = 0) {   // dx along the wall, dz out from the wall
    const p = side.position; obj.position.set(p.x + dx, TOP, p.z - dz); obj.rotation.y = ry;
    groups.furniture.add(shade(obj)); return obj;
  }
  function books(spec) {
    const g = new THREE.Group(); let y = 0;
    for (const [w, d, h, col, rot] of spec) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }));
      const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.01, h - 0.006, d + 0.0005), new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.95 }));
      pages.position.x = 0.006; b.add(pages);
      b.position.y = y + h / 2; b.rotation.y = rot; y += h; g.add(b);
    }
    return g;
  }
  function budVase(h, stems) {
    const g = new THREE.Group();
    const pts = [[0, 0], [0.03, 0], [0.038, 0.02], [0.04, h * 0.45], [0.022, h * 0.8], [0.011, h * 0.92], [0.013, h]].map(([x, y]) => new THREE.Vector2(x, y));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), ceramic));
    for (let i = 0; i < stems; i++) {
      const len = 0.25 + rnd() * 0.22, a = rnd() * Math.PI * 2, tilt = 0.08 + rnd() * 0.22;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, h - 0.02, 0),
        new THREE.Vector3(Math.cos(a) * tilt * 0.3, h + len * 0.55, Math.sin(a) * tilt * 0.3),
        new THREE.Vector3(Math.cos(a) * tilt * len, h + len, Math.sin(a) * tilt * len));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0018, 5), driedMat));
      for (let k = 0; k < 5; k++) {                       // seed heads along the top of each stem
        const p = curve.getPoint(0.72 + k * 0.06);
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.006 + rnd() * 0.004, 6, 5), driedMat);
        s.position.copy(p).add(new THREE.Vector3((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.02)); g.add(s);
      }
    }
    return g;
  }
  function greenery() {
    const g = new THREE.Group(), h = 0.14;
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, h, 32, 1, true), glass); v.position.y = h / 2;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.008, 32), glass); b.position.y = 0.004;
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, h * 0.55, 32), water); w.position.y = h * 0.28;
    g.add(v, b, w);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd() * 0.4, len = 0.16 + rnd() * 0.12;
      const end = new THREE.Vector3(Math.cos(a) * 0.09, h + len, Math.sin(a) * 0.09);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0, 0.02, 0), end), 2, 0.0015, 4), leafMat));
      for (let k = 0; k < 4; k++) {
        const lf = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), leafMat);
        lf.scale.set(0.6, 1.3, 1);
        lf.position.lerpVectors(new THREE.Vector3(0, h, 0), end, 0.45 + k * 0.17);
        lf.rotation.set(rnd() * 1.2, a + rnd(), rnd() - 0.5); g.add(lf);
      }
    }
    return g;
  }
  onSide(sideL, books([[0.26, 0.19, 0.035, 0xd9d2c4, 0.05], [0.24, 0.17, 0.028, 0x4c5156, -0.12], [0.2, 0.15, 0.03, 0xa38f74, 0.2]]), -0.08, 0.02);
  onSide(sideL, budVase(0.2, 4), 0.14, 0.05);
  onSide(sideL, budVase(0.13, 2), 0.19, -0.06);
  onSide(sideR, greenery(), 0.1, 0.02);
  onSide(sideR, books([[0.22, 0.16, 0.025, 0x2f3235, 0.3]]), -0.1, 0.0);

  // ---------------------------------------------------------------- black drum pendants with a gold lattice
  const [lc, lg] = canvas(1024, 256);
  lg.fillStyle = '#121212'; lg.fillRect(0, 0, 1024, 256);
  lg.strokeStyle = '#c9a25a'; lg.lineWidth = 5;
  for (let i = -8; i < 24; i++) {
    lg.beginPath(); lg.moveTo(i * 64, 0); lg.lineTo(i * 64 + 256, 256); lg.stroke();
    lg.beginPath(); lg.moveTo(i * 64 + 256, 0); lg.lineTo(i * 64, 256); lg.stroke();
  }
  lg.fillStyle = '#c9a25a'; lg.fillRect(0, 0, 1024, 10); lg.fillRect(0, 246, 1024, 10);
  const latticeTex = ctex(lc); latticeTex.wrapS = THREE.RepeatWrapping;
  const drumMat = new THREE.MeshStandardMaterial({ map: latticeTex, metalnessMap: latticeTex, metalness: 1, roughness: 0.35 });
  const diffuser = new THREE.MeshStandardMaterial({ color: 0xfff4e2, emissive: new THREE.Color(1, 0.8, 0.55), emissiveIntensity: 2.5, roughness: 0.8 });
  const pendantLights = [];
  for (const side of [sideL, sideR]) {
    const p = new THREE.Group(), R = 0.14, Hd = 0.24, zBot = 1.12;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(R, R, Hd, 48, 1, true), drumMat); drum.position.y = zBot + Hd / 2;
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.004, R - 0.004, Hd, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xf3e6cf, roughness: 0.9, side: THREE.BackSide })); inner.position.y = zBot + Hd / 2;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.006, 48), blackMetal); lid.position.y = zBot + Hd;
    const diff = new THREE.Mesh(new THREE.CircleGeometry(R - 0.01, 40), diffuser); diff.rotation.x = Math.PI / 2; diff.position.y = zBot + 0.03;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, CZ - zBot - Hd, 6), blackMetal); cord.position.y = (CZ + zBot + Hd) / 2;
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 32), blackMetal); canopy.position.y = CZ - 0.015;
    p.add(drum, inner, lid, diff, cord, canopy);
    p.position.set(side.position.x, 0, side.position.z - 0.08);
    put(p, 'mbed_pendant');
    diff.castShadow = false;
    const L = new THREE.PointLight(WARM, 0, 3.2, 2); L.position.set(side.position.x, zBot - 0.02, side.position.z - 0.08);
    lights.add(L); pendantLights.push(L);
  }

  // ---------------------------------------------------------------- wire wall clock on the plaster
  {
    const c = new THREE.Group(), R = 0.23;
    c.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.0035, 8, 96), blackMetal));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, len = i % 3 ? 0.025 : 0.05;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.004, len, 0.004), blackMetal);
      m.position.set(Math.sin(a) * (R - 0.012 - len / 2), Math.cos(a) * (R - 0.012 - len / 2), 0); m.rotation.z = -a; c.add(m);
    }
    const hand = (len, w, a, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.003), blackMetal);
      m.geometry.translate(0, len / 2 - 0.02, 0); m.rotation.z = -a; m.position.z = z; c.add(m); };
    hand(0.13, 0.006, (4 + 10 / 60) / 12 * Math.PI * 2, 0.006);     // 4:10, the afternoon in the scene
    hand(0.19, 0.004, (10 / 60) * Math.PI * 2, 0.01);
    hand(0.2, 0.0016, 0.62 * Math.PI * 2, 0.013);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 20), brass); hub.rotation.x = Math.PI / 2; c.add(hub);
    c.position.copy(P(BX + 1.0, Y0 + 0.03, 2.12)); c.rotation.y = Math.PI;
    put(c, 'mbed_clock');
  }

  // ---------------------------------------------------------------- abstract grey diptych on the oak panelling
  {
    const [ac, ag] = canvas(1200, 840);
    ag.fillStyle = '#ebe7e0'; ag.fillRect(0, 0, 1200, 840);
    const stroke = (col, a, w, pts) => { ag.globalAlpha = a; ag.strokeStyle = col; ag.lineWidth = w; ag.lineCap = 'round';
      ag.beginPath(); ag.moveTo(pts[0], pts[1]); ag.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]); ag.stroke(); };
    for (let i = 0; i < 26; i++) {
      const col = ['#2e2e2e', '#6f6c68', '#a8a39b', '#c9c3b9', '#ffffff'][i % 5];
      const y = 120 + rnd() * 600;
      stroke(col, 0.12 + rnd() * 0.3, 20 + rnd() * 110, [rnd() * 300 - 100, y, 300 + rnd() * 200, y - 200 + rnd() * 400, 700 + rnd() * 200, y - 200 + rnd() * 400, 1100 + rnd() * 200, y + rnd() * 120 - 60]);
    }
    ag.globalAlpha = 1;
    const id = ag.getImageData(0, 0, 1200, 840);
    for (let i = 0; i < id.data.length; i += 4) { const n = (rnd() - 0.5) * 16; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
    ag.putImageData(id, 0, 0);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c1b1a, roughness: 0.5 });
    const matMat = new THREE.MeshStandardMaterial({ color: 0xf4f1eb, roughness: 0.92 });
    [0, 1].forEach((k) => {
      const t = ctex(ac); t.repeat.set(0.5, 1); t.offset.set(k * 0.5, 0);
      const f = new THREE.Group(), w = 0.56, h = 0.78;
      f.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), frameMat));
      const mt = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), matMat); mt.position.z = 0.0155;
      const art = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.13, h - 0.13), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })); art.position.z = 0.0158;
      f.add(mt, art);
      f.position.copy(P(X0 + 0.045, 3.02 + k * 0.64, 1.62)); f.rotation.y = Math.PI / 2;
      put(f, 'mbed_diptych');
    });
  }

  // ---------------------------------------------------------------- velvet channel-tufted bench at the foot of the bed
  {
    const b = new THREE.Group(), L = 1.4, D = 0.44, seatZ = 0.3;
    const n = 7, w = L / n;
    for (let i = 0; i < n; i++) {
      const ch = new THREE.Mesh(worldUV(new RoundedBoxGeometry(w - 0.004, 0.15, D, 4, 0.05), 0.4), velvet);
      ch.position.set(-L / 2 + w * (i + 0.5), seatZ + 0.075, 0); b.add(ch);
    }
    const legs = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const g = new THREE.BoxGeometry(0.025, seatZ, 0.025); g.translate(sx * (L / 2 - 0.06), seatZ / 2, sz * (D / 2 - 0.05)); legs.push(g); }
    for (const sz of [-1, 1]) { const g = new THREE.BoxGeometry(L - 0.12, 0.02, 0.02); g.translate(0, 0.06, sz * (D / 2 - 0.05)); legs.push(g); }
    const rail = new THREE.BoxGeometry(L - 0.04, 0.03, D - 0.04); rail.translate(0, seatZ - 0.015, 0); legs.push(rail);
    b.add(new THREE.Mesh(mergeGeometries(legs), blackMetal));
    // tray with magazines
    const tray = new THREE.Group();
    tray.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.3), walnut));
    for (const [sx, sz, ln] of [[-0.205, 0, 0.3], [0.205, 0, 0.3]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.03, ln), walnut); r.position.set(sx, 0.015, sz); tray.add(r); }
    for (const sz of [-0.145, 0.145]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.01), walnut); r.position.set(0, 0.015, sz); tray.add(r); }
    [[0xe7e2d8, 0, 0.12], [0x3d4247, 0.008, -0.2]].forEach(([col, y, rot]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.007, 0.22), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
      m.position.set(0.01, 0.008 + y, 0); m.rotation.y = rot; tray.add(m);
    });
    tray.position.set(0.32, seatZ + 0.152, 0.02); tray.rotation.y = -0.08;
    b.add(tray);
    b.position.copy(P(BX, Y0 + 0.04 + 2.26 + 0.12 + D / 2, 0));
    put(b, 'mbed_bench_brochure');
  }

  // ---------------------------------------------------------------- grey loop-pile carpet with a darker border
  {
    const RX = [22.5, 25.6], RY = [2.85, 5.55], tw = RX[1] - RX[0], td = RY[1] - RY[0];
    const W = 2048, Hh = Math.round(2048 * td / tw);
    const [cc, cg] = canvas(W, Hh);
    const img = cg.createImageData(W, Hh), px = img.data;
    const bpx = Math.round(0.075 / tw * W);
    const COS4 = [0, 1, 2, 3].map((k) => Math.cos(k / 4 * Math.PI * 2));   // same values, looked up instead of recomputed per pixel
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const loop = COS4[x % 4] * COS4[(y + ((x >> 2) % 2) * 2) % 4];
      const n = (rnd() - 0.5) * 22 + loop * 14;
      const edge = Math.min(x, y, W - 1 - x, Hh - 1 - y) < bpx;
      const base = edge ? 86 : 138;
      const i = (y * W + x) * 4;
      px[i] = base + n + 2; px[i + 1] = base + n; px[i + 2] = base + n - 3; px[i + 3] = 255;
    }
    cg.putImageData(img, 0, 0);
    const t = ctex(cc);
    const rugMat = new THREE.MeshStandardMaterial({ map: t, bumpMap: ctex(cc, false), bumpScale: 1.2, roughness: 1 });
    const g = new THREE.BoxGeometry(tw, 0.014, td);
    const m = new THREE.Mesh(g, rugMat);
    m.position.copy(P((RX[0] + RX[1]) / 2, (RY[0] + RY[1]) / 2, 0.007));
    m.castShadow = false; m.receiveShadow = true;
    m.name = 'mbed_carpet'; groups.furniture.add(m);
  }

  // ---------------------------------------------------------------- fiddle-leaf fig in a dark pot (north-east corner)
  {
    const f = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.15, 0], [0.19, 0.06], [0.2, 0.42], [0.185, 0.44], [0, 0.44]].map(([x, y]) => new THREE.Vector2(x, y)), 48),
      new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.55 }));
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), new THREE.MeshStandardMaterial({ color: 0x2d2219, roughness: 1 }));
    soil.rotation.x = -Math.PI / 2; soil.position.y = 0.425;
    f.add(pot, soil);
    const shape = new THREE.Shape();             // fiddle-leaf outline: narrow at the stalk, broad and wavy at the tip
    shape.moveTo(0, 0); shape.bezierCurveTo(0.06, 0.03, 0.05, 0.12, 0.09, 0.2); shape.bezierCurveTo(0.12, 0.28, 0.05, 0.34, 0, 0.33);
    shape.bezierCurveTo(-0.05, 0.34, -0.12, 0.28, -0.09, 0.2); shape.bezierCurveTo(-0.05, 0.12, -0.06, 0.03, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(shape, 8);
    const pos = leafGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, -Math.abs(pos.getX(i)) * 0.35 + Math.sin(pos.getY(i) * 9) * 0.008);   // folded along the midrib
    leafGeo.computeVertexNormals();
    for (const [ox, oz, top] of [[0.02, 0.01, 1.75], [-0.04, -0.02, 1.45]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, top - 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.9 }));
      trunk.position.set(ox, (top + 0.42) / 2, oz); f.add(trunk);
      const nLeaves = Math.round((top - 0.9) * 34);
      for (let i = 0; i < nLeaves; i++) {
        const y = 0.95 + (i / nLeaves) * (top - 0.95) + rnd() * 0.05, a = i * 2.4 + rnd() * 0.5, s = 0.85 + rnd() * 0.45;
        const lf = new THREE.Mesh(leafGeo, leafMat);
        lf.scale.setScalar(s);
        lf.position.set(ox + Math.cos(a) * 0.03, y, oz + Math.sin(a) * 0.03);
        lf.rotation.order = 'YXZ'; lf.rotation.set(-0.5 - rnd() * 0.7, -a + Math.PI / 2, (rnd() - 0.5) * 0.4);
        f.add(lf);
      }
    }
    f.position.copy(P(X1 - 0.33, Y1 - 0.35, 0));
    put(f, 'mbed_fig');
  }

  // ---------------------------------------------------------------- sheer curtains (east window + stacked beside the balcony slider)
  {
    const sheer = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 1, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, normalMap: linenN });
    function panel(w, h, folds) {
      const g = new THREE.PlaneGeometry(w, h, Math.round(folds * 8), 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w + 0.5) * folds * Math.PI * 2) * 0.03);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, sheer); m.castShadow = false; m.receiveShadow = true; m.renderOrder = 3;
      return m;
    }
    const zTop = CZ - 0.03, h = zTop - 0.015;
    for (const [y0, y1] of [[2.9, 3.6], [4.65, 5.35]]) {          // east window: drawn back to either side
      const m = panel(y1 - y0, h, (y1 - y0) / 0.11); m.position.copy(P(X1 - 0.12, (y0 + y1) / 2, 0.015 + h / 2)); m.rotation.y = -Math.PI / 2;
      m.name = 'mbed_sheer'; groups.furniture.add(m);
    }
    const s = panel(0.72, h, 7); s.position.copy(P(X0 + 0.5, Y0 + 0.12, 0.015 + h / 2)); s.name = 'mbed_sheer'; groups.furniture.add(s);
    const rods = boxMesh([[X1 - 0.135, 2.85, zTop, X1 - 0.115, 5.4, zTop + 0.02], [X0 + 0.05, Y0 + 0.11, zTop, 22.3, Y0 + 0.13, zTop + 0.02]], blackMetal, 1);
    rods.name = 'mbed_rods'; groups.furniture.add(rods);
  }

  // ---------------------------------------------------------------- brass lever handles on every door leaf (both faces)
  {
    const ang = THREE.MathUtils.degToRad(82);
    for (const o of plan.openings) {
      if (o.kind !== 'door') continue;
      const [x0, y0, x1, y1] = o.rect;
      const along = o.axis === 'x' ? [x0, x1] : [y0, y1], across = o.axis === 'x' ? [y0, y1] : [x0, x1];
      const mid = (across[0] + across[1]) / 2, L = along[1] - along[0];
      const g = new THREE.Group();
      for (const sz of [-1, 1]) {
        const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 28), brass);
        rose.rotation.x = Math.PI / 2; rose.position.set(L - 0.08, 1.05, sz * 0.025);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 12), brass);
        neck.rotation.x = Math.PI / 2; neck.position.set(L - 0.08, 1.05, sz * 0.05);
        const lever = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.018, 0.016, 2, 0.007), brass);
        lever.position.set(L - 0.08 - 0.06, 1.05, sz * 0.072);
        g.add(rose, neck, lever);
      }
      if (o.axis === 'x') { g.rotation.y = -ang; g.position.set(along[0] + 0.01, 0, -mid); }
      else { g.rotation.y = Math.PI / 2 - ang; g.position.set(mid, 0, -(along[0] + 0.01)); }
      g.name = 'door_lever'; groups.fitted.add(shade(g));
    }
  }

  // ---------------------------------------------------------------- light that makes the plaster read: up-wash from the ledge
  const grazers = [];
  for (const x of [BX - 1.1, BX + 1.1]) {
    const s = new THREE.SpotLight(WARM, 0, 4.5, THREE.MathUtils.degToRad(80), 1.0, 1.4);
    s.position.copy(P(x, Y0 + 0.3, CZ - 0.03));
    s.target.position.copy(P(x, Y0 - 0.2, 0.6));
    lights.add(s, s.target); grazers.push(s);
  }
  const [wc, wg] = canvas(16, 256);
  const wgr = wg.createLinearGradient(0, 256, 0, 0);
  wgr.addColorStop(0, 'rgba(255,196,128,0.9)'); wgr.addColorStop(0.18, 'rgba(255,190,120,0.35)'); wgr.addColorStop(1, 'rgba(255,190,120,0)');
  wg.fillStyle = wgr; wg.fillRect(0, 0, 16, 256);
  const washMat = new THREE.MeshBasicMaterial({ map: ctex(wc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 });
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(PANEL[1] - PANEL[0] - 0.1, 0.75), washMat);
  wash.position.copy(P((PANEL[0] + PANEL[1]) / 2, Y0 + 0.009, PZ + 0.03 + 0.375)); wash.rotation.y = Math.PI;
  wash.name = 'mbed_wash'; groups.furniture.add(wash);

  /** k: 0 = daylight (pendants softly on), 1 = evening */
  function setLevel(k) {
    const day = k < 0.5;
    pendantLights.forEach((L) => { L.intensity = day ? 0.35 : 1.6; });
    diffuser.emissiveIntensity = day ? 1.2 : 3;
    grazers.forEach((s) => { s.intensity = day ? 1.0 : 3.0; });
    washMat.opacity = day ? 0.22 : 0.6;
  }
  setLevel(0);
  return { lights, setLevel, room: { X0, X1, Y0, Y1 }, mats: { plasterMat, drumMat, velvet, walnut, oak, linen, charcoal, blackMetal, brass, ceramic, driedMat, leafMat } };
}
