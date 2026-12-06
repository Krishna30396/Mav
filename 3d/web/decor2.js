// Brochure-level detailing: IRIS by Raghava on the TVs, patterned carpets, dressed beds with sconces,
// glass vases with water and flowers, smart speakers, kids'-room art. Everything anchors to real pieces.

export function createDecor2(ctx) {
  const { THREE, groups, furnish, plan, ROOT, RoundedBoxGeometry } = ctx;
  const byId = {};
  groups.furniture.children.forEach((o) => { byId[o.name] = o; });
  groups.fitted.children.forEach((o) => { byId[o.name] = o; });
  const items = Object.fromEntries(furnish.furniture.map((i) => [i.id, i]));
  const shadow = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); return o; };
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };

  // ------------------------------------------------------------ IRIS by Raghava on every TV
  const logo = new Image();
  logo.src = `${ROOT}/assets/art/iris-logo-white.png`;
  const tvTex = canvasTex(1280, 720, (g, w, h) => {
    const gr = g.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, w * 0.7);
    gr.addColorStop(0, '#1b2a3a'); gr.addColorStop(1, '#05070b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  logo.onload = () => {
    const c = tvTex.image, g = c.getContext('2d'), w = c.width, h = c.height;
    const lw = 300, lh = lw * (logo.height / logo.width);
    g.drawImage(logo, (w - lw) / 2, h * 0.32 - lh / 2, lw, lh);
    g.fillStyle = 'rgba(255,255,255,0.88)'; g.textAlign = 'center';
    g.font = '300 40px Georgia, "Times New Roman", serif'; g.fillText('IRIS by Raghava', w / 2, h * 0.62);
    g.font = '24px Arial, sans-serif'; g.fillStyle = 'rgba(215,159,71,0.95)';
    g.fillText('Welcome home  ·  Tower 1 · Flat D', w / 2, h * 0.7);
    tvTex.needsUpdate = true;
  };
  const tvMat = new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false });
  const tvMat2 = tvMat.clone(); tvMat2.color.setScalar(0.85);
  for (const it of furnish.furniture) {
    if (it.kind !== 'tv_unit' || it.params?.tv === false || !byId[it.id]) continue;
    byId[it.id].traverse((m) => {
      if (!m.isMesh || !/^(role:screen|screen_black)$/.test(m.material?.name || '') || m.userData.tvDone) return;
      m.userData.tvDone = true;
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox;
      const sw = b.max.x - b.min.x, sh = b.max.y - b.min.y;
      if (sw < 0.6 || sh < 0.35) return;                         // the panel, not a trim
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(sw * 0.97, sh * 0.95), tvMat);
      plane.position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z + 0.002);
      m.parent.add(plane);
    });
  }

  // ------------------------------------------------------------ patterned carpets
  function rugPattern(kind) {
    return canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      const line = (c, lw) => { g.strokeStyle = c; g.lineWidth = lw; };
      if (kind === 'medallion') {                         // dining: ornate border + medallion
        g.fillStyle = '#e9e0d2'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#5a4433'; g.fillRect(40, 40, w - 80, h - 80);
        g.fillStyle = '#e9e0d2'; g.fillRect(90, 90, w - 180, h - 180);
        g.fillStyle = '#7d6450'; g.fillRect(120, 120, w - 240, h - 240);
        for (let r = 300; r > 40; r -= 52) { g.beginPath(); g.ellipse(w / 2, h / 2, r * 0.9, r * 0.62, 0, 0, Math.PI * 2); g.fillStyle = r % 104 ? '#c9b59a' : '#5a4433'; g.fill(); }
        for (let i = 0; i < 28; i++) { line('rgba(233,224,210,0.55)', 3); g.beginPath(); g.arc(120 + (i % 7) * 130, i < 14 ? 160 : h - 160, 26, 0, Math.PI * 2); g.stroke(); }
      } else if (kind === 'geo') {                        // living: hand-tufted geometric with border
        g.fillStyle = '#d8ccbb'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#6b5442'; g.fillRect(30, 30, w - 60, h - 60);
        g.fillStyle = '#d8ccbb'; g.fillRect(58, 58, w - 116, h - 116);
        line('rgba(107,84,66,0.55)', 6);
        for (let x = 100; x < w - 100; x += 110) for (let y = 100; y < h - 100; y += 110) {
          g.beginPath(); g.moveTo(x, y + 55); g.lineTo(x + 55, y); g.lineTo(x + 110, y + 55); g.lineTo(x + 55, y + 110); g.closePath(); g.stroke();
        }
      } else if (kind === 'kids') {                       // kids: soft pastel dots and stars
        g.fillStyle = '#eee7da'; g.fillRect(0, 0, w, h);
        const cols = ['#9fc3cf', '#e7c48f', '#c7d6b4', '#e6b7a8'];
        for (let i = 0; i < 70; i++) { g.fillStyle = cols[i % 4]; g.beginPath(); g.arc((i * 197) % w, (i * 331) % h, 22 + (i % 3) * 10, 0, Math.PI * 2); g.fill(); }
        line('#9fc3cf', 18); g.strokeRect(24, 24, w - 48, h - 48);
      } else {                                            // bedrooms: soft woven stripes
        g.fillStyle = '#e3ddd3'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 64) { g.fillStyle = (y / 64) % 3 ? 'rgba(160,148,132,0.25)' : 'rgba(120,108,94,0.4)'; g.fillRect(0, y, w, 18); }
        line('#a89a88', 14); g.strokeRect(20, 20, w - 40, h - 40);
      }
      // fibre noise
      const d = g.getImageData(0, 0, w, h);
      for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 18; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
      g.putImageData(d, 0, 0);
    });
  }
  const RUGS = { living_rug: 'geo', dining_rug: 'medallion', drawing_rug: 'geo', kids_rug: 'kids', mbed_rug: 'stripe', bed3_rug: 'stripe' };
  const patterns = {};
  const rugMats = [];
  for (const [id, kind] of Object.entries(RUGS)) {
    const inst = byId[id]; if (!inst) continue;
    patterns[kind] ||= rugPattern(kind);
    inst.traverse((m) => {
      if (!m.isMesh) return;
      m.geometry = m.geometry.clone();
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox, pos = m.geometry.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) - b.min.x) / (b.max.x - b.min.x);
        uv[i * 2 + 1] = (pos.getZ(i) - b.min.z) / (b.max.z - b.min.z);
      }
      m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const mat = new THREE.MeshStandardMaterial({ map: patterns[kind], roughness: 1.0 });
      m.material = mat; m.userData.lockMat = true;      // keep the pattern across style switches
      m.receiveShadow = true;
      rugMats.push(mat);
    });
  }

  // ------------------------------------------------------------ dressed beds + sconces
  const cushionGeo = new RoundedBoxGeometry(0.5, 0.42, 0.14, 5, 0.06);
  const lumbarGeo = new RoundedBoxGeometry(0.62, 0.26, 0.13, 5, 0.05);
  const bedCushion = [];
  const BEDW = { king: 1.83, queen: 1.52, single: 0.91 };
  for (const it of furnish.furniture) {
    if (it.kind !== 'bed' || !byId[it.id]) continue;
    const w = BEDW[it.params?.size || 'queen'];
    const top = 0.62, zHead = -1.0 + 0.62;                // in front of the pillows
    const set = w > 1.2 ? [[-0.32, cushionGeo, 0], [0.32, cushionGeo, 1], [0, lumbarGeo, 2]] : [[0, cushionGeo, 0]];
    for (const [x, geo, k] of set) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95 }));
      m.position.set(x, top + (geo === lumbarGeo ? 0.06 : 0.17), zHead + (geo === lumbarGeo ? 0.18 : 0.02));
      m.rotation.set(-0.35, x * 0.2, 0);
      byId[it.id].add(shadow(m));
      bedCushion.push({ m, k, kid: it.id.startsWith('kids') });
    }
    if (it.id === 'mbed_bed') {                           // brass wall sconces either side of the headboard
      for (const sx of [-1, 1]) {
        const s = new THREE.Group();
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 12), new THREE.MeshStandardMaterial({ color: '#b48a4a', metalness: 0.8, roughness: 0.3 }));
        arm.rotation.x = Math.PI / 2; arm.position.z = 0.08;
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 32, 1, true),
          new THREE.MeshStandardMaterial({ color: '#f2e7d4', emissive: '#ffd49a', emissiveIntensity: 2.2, side: THREE.DoubleSide, roughness: 0.9 }));
        shade.position.set(0, 0.02, 0.17);
        s.add(arm, shade);
        s.position.set(sx * (w / 2 + 0.42), 1.45, -1.12);
        byId[it.id].add(s);
      }
    }
  }

  // ------------------------------------------------------------ glass vases with water and white flowers
  // plain transparent glass: 'transmission' on a few tiny vases made three.js render the whole flat twice per frame
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.35, ior: 1.5 });
  const water = new THREE.MeshPhysicalMaterial({ color: 0xdff1ee, roughness: 0.02, transparent: true, opacity: 0.5 });
  const stemMat = new THREE.MeshStandardMaterial({ color: '#4f6b3a', roughness: 0.8 });
  const petal = new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.75 });
  const leaf = new THREE.MeshStandardMaterial({ color: '#5b7a43', roughness: 0.7, side: THREE.DoubleSide });
  function flowerVase(h = 0.26) {
    const v = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, h, 40, 1, true), glass);
    body.position.y = h / 2;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 40), glass); base.position.y = 0.006;
    const wat = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.054, h * 0.6, 40), water); wat.position.y = h * 0.3 + 0.01;
    v.add(body, base, wat);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = 0.03 + (i % 3) * 0.012, len = h + 0.12 + (i % 4) * 0.04;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, len, 6), stemMat);
      stem.position.set(Math.cos(a) * r * 0.5, len / 2 + 0.02, Math.sin(a) * r * 0.5);
      stem.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
      v.add(stem);
      const bloom = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8), petal);
        p.scale.set(1, 0.6, 1); p.position.set(Math.cos(k) * 0.012, k * 0.004, Math.sin(k) * 0.012);
        bloom.add(p);
      }
      bloom.position.set(Math.cos(a) * (r + 0.05), len + 0.02, Math.sin(a) * (r + 0.05));
      v.add(bloom);
      if (i % 3 === 0) {
        const lf = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.11), leaf);
        lf.position.set(Math.cos(a) * 0.07, h + 0.03, Math.sin(a) * 0.07); lf.rotation.set(0.5, a, 0.3);
        v.add(lf);
      }
    }
    return shadow(v);
  }
  function placeOn(hostId, obj, dx = 0, dz = 0) {
    const host = byId[hostId]; if (!host) return;
    host.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(host), c = b.getCenter(new THREE.Vector3());
    obj.position.set(c.x + dx, b.max.y + 0.002, c.z + dz);
    groups.furniture.add(obj);
  }
  placeOn('dining_table', flowerVase(0.3), 0, 0.35);
  placeOn('drawing_table', flowerVase(0.24));
  placeOn('living_table_2', flowerVase(0.24), -0.15);
  placeOn('kitchen_island', flowerVase(0.22), 0, -0.4);
  placeOn('mbed_side_2', flowerVase(0.2), 0.12);
  placeOn('bed2_side_1', flowerVase(0.2), 0.1);

  // ------------------------------------------------------------ smart speakers (home automation assistant)
  const fabric = new THREE.MeshStandardMaterial({ color: '#cfcac2', roughness: 1 });
  const ring = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.75, 1.0).multiplyScalar(2) });
  function speaker() {
    const s = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.15, 32), fabric); b.position.y = 0.075;
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.004, 8, 40), ring); t.rotation.x = Math.PI / 2; t.position.y = 0.152;
    s.add(b, t); return shadow(s);
  }
  placeOn('tv_unit', speaker(), 0.85);
  placeOn('dining_console', speaker(), 0, 0.6);
  placeOn('mbed_dresser', speaker(), 0, -0.6);

  // ------------------------------------------------------------ kids' room art (pastel prints above the beds)
  const kidsArt = canvasTex(600, 800, (g, w, h) => {
    g.fillStyle = '#f4efe6'; g.fillRect(0, 0, w, h);
    const cols = ['#9fc3cf', '#e7c48f', '#c7d6b4', '#e6b7a8'];
    g.fillStyle = cols[0]; g.beginPath(); g.arc(w * 0.5, h * 0.42, 150, Math.PI, 0); g.fill();
    g.fillStyle = cols[1]; g.beginPath(); g.arc(w * 0.5, h * 0.42, 100, Math.PI, 0); g.fill();
    g.fillStyle = cols[2]; g.beginPath(); g.arc(w * 0.5, h * 0.42, 50, Math.PI, 0); g.fill();
    g.fillStyle = '#6b6258'; g.font = '36px Georgia, serif'; g.textAlign = 'center'; g.fillText('dream big', w / 2, h * 0.7);
  });
  for (const id of ['kids_bed_1', 'kids_bed_2']) {
    const bed = byId[id]; if (!bed) continue;
    const f = new THREE.Group();
    f.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.6, 0.025), new THREE.MeshStandardMaterial({ color: '#e7dccb', roughness: 0.6 })));
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.53), new THREE.MeshStandardMaterial({ map: kidsArt, roughness: 0.8 }));
    pic.position.z = 0.0135; f.add(pic);
    f.position.set(0, 1.45, -1.1);
    bed.add(f);
  }

  const CUSH = { raghava: ['#cfc7bb', '#8e877f', '#b9a888'], contemporary: ['#cfc4b3', '#3d3b38', '#b8a58a'], warm: ['#c99a3a', '#8a3b22', '#4e5a3a'] };
  const KIDS = ['#9fc3cf', '#e7c48f', '#c7d6b4'];
  function applyStyle(style) {
    const pal = CUSH[style] || CUSH.raghava;
    for (const { m, k, kid } of bedCushion) m.material.color.set(kid ? KIDS[k % 3] : pal[k % 3]);
    const tint = style === 'warm' ? '#d9c3a6' : '#ffffff';
    rugMats.forEach((r) => r.color.set(tint));
  }
  return { applyStyle };
}
