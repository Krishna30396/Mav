// Lived-in details, anchored to real furniture and walls (nothing floats):
// sofa cushions, framed IRIS photography found by ray-casting to the wall behind a piece,
// bedside lamps, ceiling fans, books / vases on tables, towels in bathrooms, extra plants.

export function createDecor(ctx) {
  const { THREE, P, groups, furnish, plan, pxToPlan, loadModel, ASSET_FILE, material, RoundedBoxGeometry, ROOT } = ctx;
  const H = plan.wall_height;
  const byId = {};
  groups.furniture.children.forEach((o) => { byId[o.name] = o; });
  groups.fitted.children.forEach((o) => { byId[o.name] = o; });
  const items = Object.fromEntries(furnish.furniture.map((i) => [i.id, i]));
  const styled = [];          // { mesh, colors: {contemporary, warm} }
  const add = (parent, obj) => { parent.add(obj); obj.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); return obj; };
  const lin = (hex) => new THREE.Color(hex);

  // ---------------------------------------------------------------- cushions
  const linenN = material('uph_boucle').normalMap;
  const CUSHION = {
    raghava: ['#d6d0c7', '#8a847d', '#c4b49a', '#5c564f'],
    contemporary: ['#cfc4b3', '#3d3b38', '#e8e1d5', '#b8a58a'],
    warm: ['#c99a3a', '#8a3b22', '#e6d7bd', '#4e5a3a'],
  };
  function cushionMat() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, normalMap: linenN });
    m.normalScale.set(0.6, 0.6);
    return m;
  }
  const cushionGeo = new RoundedBoxGeometry(0.46, 0.44, 0.15, 5, 0.07);
  for (const it of furnish.furniture) {
    if (!['sofa_3seat', 'sectional_sofa'].includes(it.kind) || !byId[it.id]) continue;
    const w = it.params?.width || (it.kind === 'sectional_sofa' ? 3.0 : 2.2);
    const depth = it.kind === 'sectional_sofa' ? 0.95 : (it.params?.depth || 0.95);
    const n = w > 2.4 ? 4 : w > 1.9 ? 3 : 2;
    const xs = n === 2 ? [-w * 0.3, w * 0.3] : n === 3 ? [-w * 0.33, w * 0.05, w * 0.33] : [-w * 0.36, -w * 0.2, w * 0.2, w * 0.36];
    xs.forEach((x, i) => {
      const m = cushionMat();
      const c = new THREE.Mesh(cushionGeo, m);
      c.position.set(x, 0.66, -depth / 2 + 0.34);
      c.rotation.set(-0.3, (i % 2 ? 0.12 : -0.1), (i % 2 ? -0.05 : 0.06));
      add(byId[it.id], c);
      const k = (i + it.id.length) % 4;
      styled.push({ mesh: c, colors: { raghava: CUSHION.raghava[k], contemporary: CUSHION.contemporary[k], warm: CUSHION.warm[k] } });
    });
  }

  // ---------------------------------------------------------------- framed IRIS photography
  const art = ['towers-dusk', 'sky-island-water-garden', 'sky-island-aerial', 'towers-lake-hero', 'sky-island-forest-meander',
    'amphitheatre-lawn', 'clubhouse-rooftop-pool', 'sky-island-social-pod'];
  const texL = new THREE.TextureLoader();
  const frameMat = { contemporary: new THREE.MeshStandardMaterial({ color: '#1d1b19', roughness: 0.5 }),
    warm: new THREE.MeshStandardMaterial({ color: '#b48a4a', roughness: 0.35, metalness: 0.6 }) };
  const matMat = new THREE.MeshStandardMaterial({ color: '#f3efe7', roughness: 0.9 });
  const ray = new THREE.Raycaster();
  const walls = groups.wallsFull.children.filter((o) => o.isMesh);
  groups.wallsFull.updateMatrixWorld(true);
  const frames = [];
  function hang(itemId, { w = 1.0, h = 0.7, z = 1.55, side = 'back', artIdx = 0, maxDist = 2.2 } = {}) {
    const obj = byId[itemId];
    if (!obj) return;
    obj.updateMatrixWorld(true);
    const origin = new THREE.Vector3(); obj.getWorldPosition(origin); origin.y = z;
    const back = new THREE.Vector3(0, 0, side === 'back' ? -1 : 1).applyQuaternion(obj.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    ray.set(origin, back); ray.far = maxDist;
    const hit = ray.intersectObjects(walls, false)[0];
    if (!hit) return;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).setY(0).normalize();
    const f = new THREE.Group();
    const fm = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), frameMat.contemporary);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.05, h - 0.05), matMat);
    mat.position.z = 0.0181;
    const t = texL.load(`${ROOT}/assets/art/${art[artIdx % art.length]}.jpg`);
    t.colorSpace = THREE.SRGBColorSpace;
    const ratio = 1.5;
    const pw = Math.min(w - 0.16, (h - 0.16) * ratio), ph = pw / ratio;
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }));
    photo.position.z = 0.0185;
    f.add(fm, mat, photo);
    f.position.copy(hit.point).addScaledVector(n, 0.02);
    f.position.y = z;
    f.lookAt(f.position.clone().add(n));
    add(groups.furniture, f);
    frames.push(fm);
  }
  let ai = 0;
  for (const id of ['mbed_bed', 'bed2_bed', 'bed3_bed', 'bed4_bed']) hang(id, { w: 1.3, h: 0.85, z: 1.62, artIdx: ai++, maxDist: 1.6 });
  hang('drawing_sofa_n', { w: 1.4, h: 0.9, z: 1.6, artIdx: ai++ });
  hang('tv_sofa', { w: 1.2, h: 0.8, z: 1.6, artIdx: ai++ });
  hang('dining_console', { w: 1.2, h: 0.8, z: 1.55, artIdx: ai++ });
  hang('sitout_w_sofa', { w: 1.0, h: 0.7, z: 1.55, artIdx: ai++ });

  // ---------------------------------------------------------------- bedside lamps (warm glow)
  const shadeMat = new THREE.MeshStandardMaterial({ color: '#f4ead8', emissive: lin('#ffcf8f'), emissiveIntensity: 3.2, roughness: 0.9, side: THREE.DoubleSide });
  const baseMat = { contemporary: new THREE.MeshStandardMaterial({ color: '#e9e4dc', roughness: 0.25 }),
    warm: new THREE.MeshStandardMaterial({ color: '#b48a4a', roughness: 0.3, metalness: 0.7 }) };
  const lamps = [];
  for (const it of furnish.furniture) {
    if (it.kind !== 'bedside_table' || !byId[it.id]) continue;
    const top = (it.params?.height || 0.5);
    const lamp = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.26, 32), baseMat.contemporary);
    base.position.y = top + 0.13;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.22, 40, 1, true), shadeMat);
    shade.position.y = top + 0.37;
    lamp.add(base, shade);
    lamp.position.set(0.04, 0, 0.02);
    add(byId[it.id], lamp);
    shade.castShadow = false;
    lamps.push(base);
  }

  // ---------------------------------------------------------------- objects placed on top of furniture
  async function onTop(hostId, assetId, { dx = 0, dz = 0, rot = 0, scale = 1 } = {}) {
    const host = byId[hostId];
    if (!host) return;
    const src = await loadModel(ASSET_FILE(assetId));
    if (!src) return;
    host.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(host);
    const o = src.clone(true);
    o.scale.setScalar(scale);
    const c = box.getCenter(new THREE.Vector3());
    o.position.set(c.x + dx, box.max.y + 0.002, c.z + dz);
    o.rotation.y = rot;
    add(groups.furniture, o);
  }
  const jobs = [
    onTop('drawing_table', 'book_encyclopedia_set_01', { dx: 0.18, rot: 0.4, scale: 0.8 }),
    onTop('drawing_table', 'ceramic_vase_01', { dx: -0.25 }),
    onTop('tv_table', 'ceramic_vase_03', {}),
    onTop('living_table_1', 'book_encyclopedia_set_01', { rot: -0.3, scale: 0.75 }),
    onTop('dining_console', 'ceramic_vase_01', { dx: 0.0, dz: -0.35 }),
    onTop('dining_console', 'brass_vase_01', { dz: 0.35 }),
    onTop('mbed_dresser', 'ceramic_vase_03', { dz: 0.4 }),
    onTop('mbed_dresser', 'book_encyclopedia_set_01', { dz: -0.3, rot: 1.2, scale: 0.7 }),
    onTop('kitchen_island', 'ceramic_vase_01', { dz: 0.2 }),
    onTop('bed4_desk', 'book_encyclopedia_set_01', { dx: 0.3, scale: 0.7 }),
  ];

  // ---------------------------------------------------------------- ceiling fans in bedrooms
  const fanRooms = ['bed2', 'bed3', 'bed4'];   // master bedroom has pendants instead (room_mbed.js)
  const roomRect = (id) => {
    const r = plan.rooms.find((q) => q.id === id);
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  };
  jobs.push(loadModel(ASSET_FILE('ceiling_fan')).then((src) => {
    if (!src) return;
    for (const id of fanRooms) {
      const [x, y] = roomRect(id);
      const fan = src.clone(true);
      const b = new THREE.Box3().setFromObject(fan);
      const h = b.max.y - b.min.y;
      const s = Math.min(1, 0.45 / h);
      fan.scale.setScalar(s);
      fan.position.copy(P(x, y, H - h * s));
      fan.userData.spin = 0.9;
      add(groups.furniture, fan);
      fans.push(fan);
    }
  }));
  const fans = [];

  // ---------------------------------------------------------------- towels in bathrooms
  const towelGeo = new RoundedBoxGeometry(0.36, 0.06, 0.26, 4, 0.025);
  const towelMat = { contemporary: new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 1, normalMap: linenN }),
    warm: new THREE.MeshStandardMaterial({ color: '#e7d8c1', roughness: 1, normalMap: linenN }) };
  const towels = [];
  for (const it of furnish.furniture) {
    if (it.kind !== 'vanity_basin' || !byId[it.id]) continue;
    const host = byId[it.id];
    host.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(host);
    // vanity counter is the top of the cabinet part (~0.85 m); stack two towels at one end
    const w = it.params?.width || 0.9;
    for (let k = 0; k < 2; k++) {
      const t = new THREE.Mesh(towelGeo, towelMat.contemporary);
      t.position.set(-w / 2 + 0.22, 0.87 + k * 0.06, 0.05);
      t.rotation.y = k * 0.06;
      add(host, t);
      towels.push(t);
    }
  }

  // ---------------------------------------------------------------- extra plants (corners)
  const plantSpots = [['potted_plant_02', [822, 1203]], ['potted_plant_04', [655, 896]], ['potted_plant_01', [430, 1180]], ['potted_plant_02', [205, 1176]]];
  for (const [id, px] of plantSpots) {
    jobs.push(loadModel(ASSET_FILE(id)).then((src) => {
      if (!src) return;
      const o = src.clone(true);
      const [x, y] = pxToPlan(px);
      o.position.copy(P(x, y, 0));
      add(groups.furniture, o);
    }));
  }

  function applyStyle(style) {
    for (const s of styled) s.mesh.material.color.set(s.colors[style] || s.colors.contemporary);
    const st = style in frameMat ? style : 'contemporary';
    frames.forEach((f) => { f.material = frameMat[st]; });
    lamps.forEach((b) => { b.material = baseMat[st]; });
    towels.forEach((t) => { t.material = towelMat[st]; });
  }
  function tick(dt) { fans.forEach((f) => { f.rotation.y += dt * f.userData.spin; }); }

  // pieces whose material is swapped by style, or that move: kept out of mesh merging
  const dynamic = () => [...frames, ...lamps, ...towels, ...fans];
  return { ready: Promise.all(jobs), applyStyle, tick, dynamic, fans, fanRooms };
}
