"""One-off patch: add brochure-specification details to web/interior.js."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, "..", "web", "interior.js")
s = open(P, encoding="utf-8").read()

s = s.replace("const COVE_ROOMS = ['living', 'dining', 'drawing', 'mbed', 'tv'];",
              "const COVE_ROOMS = ['living', 'dining', 'drawing', 'mbed', 'tv', 'bed2', 'bed3', 'bed4'];   // gypsum false ceilings (brochure)")

ADD = r"""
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
  if (R('mtoilet')) clad(R('mtoilet'), ['n', 's', 'e', 'w'], H - 0.4, 'marble_clad');
  for (const [id, feature] of [['toilet4', 'w'], ['toilet3', 's'], ['toilet2', 's'], ['powder', 'w']]) {
    const r = R(id); if (!r) continue;
    clad(r, [feature], H - 0.4, 'marble_clad');
    clad(r, ['n', 's', 'e', 'w'].filter((x) => x !== feature), H - 0.4, 'tile_large');
  }
  // Utility: glazed vitrified tile dado up to 3 ft
  if (R('utility')) clad(R('utility'), ['n', 's', 'e', 'w'], 0.915, 'tile_dado');
  // Bathroom false ceiling at 2.6 m (services boxed in)
  for (const id of ['mtoilet', 'toilet4', 'toilet3', 'toilet2', 'powder']) {
    const r = R(id); if (!r) continue;
    group.add(new THREE.Mesh(planBox(r.x0, r.y0, H - 0.4, r.x1, r.y1, H - 0.38), ceilMat));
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
  group.add(new THREE.Mesh(mergeGeometries(ac), grilleMat), new THREE.Mesh(mergeGeometries(slots), slotMat));
  const spr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.012, 0.035, 12),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 0.8, roughness: 0.3 }), sprinklers.length);
  sprinklers.forEach(([x, y, z], i) => { m4.makeTranslation(...P(x, y, z - 0.018).toArray()); spr.setMatrixAt(i, m4); });
  group.add(spr);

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

  return { group, focus, lightSpots };"""

old = "  return { group, focus, lightSpots };"
assert old in s
s = s.replace(old, ADD.lstrip("\n"), 1)
open(P, "w", encoding="utf-8").write(s)

V = os.path.join(HERE, "..", "web", "viewer.js")
v = open(V, encoding="utf-8").read()
v = v.replace("interior = createInterior({ THREE, plan, P, planBox, mergeGeometries, material });",
              "interior = createInterior({ THREE, plan, P, planBox, mergeGeometries, material, worldUV });")
open(V, "w", encoding="utf-8").write(v)
print("patched")
