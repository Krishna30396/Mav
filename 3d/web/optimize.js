// Lossless render optimisations for phones: same pixels, far less GPU work.
// - mergeStatic: thousands of small static meshes that share a material become one draw per material per
//   area of the flat (so frustum culling still drops what is behind you). Anything that changes at runtime
//   (tappable fixtures, mirrors, fans, candle flames) is left exactly as it was.
// - collectTextures: every texture in the scene, so they can be uploaded to the GPU during loading.

export function mergeStatic(THREE, mergeGeometries, boundaries, { exclude = new Set(), cell = 4 } = {}) {
  const isBoundary = new Set(boundaries);
  let before = 0, after = 0;
  const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), box = new THREE.Box3(), c = new THREE.Vector3();

  for (const B of boundaries) {
    B.updateMatrixWorld(true);
    inv.copy(B.matrixWorld).invert();
    const buckets = new Map();
    const visit = (o, ok) => {
      for (const ch of o.children) {
        if (isBoundary.has(ch) || exclude.has(ch) || ch.userData.mirrorFor) continue;
        const vis = ok && ch.visible;
        if (ch.isMesh) {
          before++;
          if (vis && mergeable(ch)) {
            const g = ch.geometry;
            box.copy(g.boundingBox || (g.computeBoundingBox(), g.boundingBox)).applyMatrix4(ch.matrixWorld).getCenter(c);
            // Pieces whose materials differ only in base colour share a bucket: the colour moves into a vertex
            // colour attribute (multiplied exactly like material.color), so the pixels are identical.
            const key = [matKey(ch.material), ch.castShadow, ch.receiveShadow, sig(g), Math.floor(c.x / cell), Math.floor(c.z / cell)].join('|');
            let b = buckets.get(key);
            if (!b) buckets.set(key, (b = { mat: ch.material, cast: ch.castShadow, recv: ch.receiveShadow, items: [] }));
            b.items.push(ch);
          }
        }
        visit(ch, vis);
      }
    };
    visit(B, true);

    for (const b of buckets.values()) {
      if (b.items.length < 2) continue;
      const colours = !b.mat.vertexColors && b.items.some((m) => !m.material.color.equals(b.mat.color));
      const geoms = b.items.map((m) => {
        rel.multiplyMatrices(inv, m.matrixWorld);
        const g = m.geometry.clone();
        if (!b.mat.vertexColors) g.deleteAttribute('color');          // unused by its material; never let it leak in
        if (colours) {
          const col = m.material.color, n = g.attributes.position.count, a = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
          g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        }
        g.applyMatrix4(rel);
        if (rel.determinant() < 0) flipWinding(g);     // mirrored pieces keep their front faces
        return g;
      });
      const merged = mergeGeometries(geoms, false);
      geoms.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingBox(); merged.computeBoundingSphere();
      let mat = b.mat;
      if (colours) { mat = b.mat.clone(); mat.color.setRGB(1, 1, 1); mat.vertexColors = true; mat.name = b.mat.name + '+vc'; }
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
      mesh.name = 'merged';
      B.add(mesh);
      for (const m of b.items) m.parent.remove(m);
    }
  }
  for (const B of boundaries) B.traverse((o) => { if (o.isMesh) after++; });
  return { before, after };

  function mergeable(m) {
    if (m.isInstancedMesh || m.isSkinnedMesh || m.isPoints || m.isLine) return false;
    if (Array.isArray(m.material) || !m.material || m.material.visible === false) return false;
    const mt = m.material;
    if (mt.transparent || mt.opacity < 1 || mt.transmission > 0 || mt.alphaTest > 0) return false;   // keep draw order
    if (m.renderOrder !== 0 || m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return false;
    if (m.userData.fixture || m.userData.base) return false;     // tappable fittings stay separate (finish styles are fixed now, so styled pieces merge)
    if (m.geometry.morphAttributes && Object.keys(m.geometry.morphAttributes).length) return false;
    if (Object.values(m.geometry.attributes).some((a) => a.isInterleavedBufferAttribute)) return false;
    return true;
  }
  function sig(g) {
    return (g.index ? 'i' : 'n') + Object.keys(g.attributes).filter((k) => k !== 'color').sort().map((k) => k + g.attributes[k].itemSize + (g.attributes[k].normalized ? 'n' : '')).join(',');
  }
  /** Everything about a material that changes its pixels except the base colour. Anything unusual keeps its own bucket. */
  function matKey(mt) {
    const std = mt.type === 'MeshStandardMaterial', phys = mt.type === 'MeshPhysicalMaterial', basic = mt.type === 'MeshBasicMaterial';
    const plainDefines = !mt.defines || Object.keys(mt.defines).every((k) => k === 'STANDARD' || k === 'PHYSICAL');
    if (!(std || phys || basic) || mt.vertexColors || !plainDefines || mt.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
        mt.userData && Object.keys(mt.userData).some((k) => k !== 'scale')) return mt.uuid;
    const t = (x) => (x ? x.uuid : '-');
    const common = [mt.type, t(mt.map), t(mt.alphaMap), t(mt.envMap), t(mt.lightMap), t(mt.aoMap), mt.side, mt.depthTest, mt.depthWrite, mt.colorWrite,
      mt.polygonOffset, mt.polygonOffsetFactor, mt.polygonOffsetUnits, mt.wireframe, mt.fog, mt.toneMapped, mt.dithering, mt.clipShadows,
      mt.clippingPlanes ? 'clip' : '-', mt.shadowSide, mt.blending, mt.aoMapIntensity, mt.lightMapIntensity];
    if (basic) return [...common, mt.reflectivity, mt.refractionRatio, mt.combine].join('|');
    const k = [...common, t(mt.normalMap), t(mt.roughnessMap), t(mt.metalnessMap), t(mt.emissiveMap), t(mt.bumpMap), t(mt.displacementMap),
      mt.roughness, mt.metalness, mt.emissive.getHexString(), mt.emissiveIntensity, mt.envMapIntensity, mt.flatShading,
      mt.normalScale.x, mt.normalScale.y, mt.normalMapType, mt.bumpScale];
    if (phys) k.push(mt.clearcoat, mt.clearcoatRoughness, t(mt.clearcoatMap), t(mt.clearcoatNormalMap), mt.sheen, mt.sheenRoughness,
      mt.sheenColor.getHexString(), t(mt.sheenColorMap), mt.transmission, mt.thickness, mt.ior, mt.specularIntensity, mt.specularColor.getHexString(),
      mt.iridescence, mt.anisotropy, mt.dispersion, mt.attenuationDistance, mt.attenuationColor.getHexString());
    return k.join('|');
  }

  function flipWinding(g) {
    if (g.index) {
      const a = g.index.array;
      for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
      g.index.needsUpdate = true;
    } else {
      for (const attr of Object.values(g.attributes)) {
        const n = attr.itemSize, arr = attr.array;
        for (let v = 0; v < attr.count; v += 3) for (let k = 0; k < n; k++) {
          const i1 = (v + 1) * n + k, i2 = (v + 2) * n + k, t = arr[i1]; arr[i1] = arr[i2]; arr[i2] = t;
        }
      }
    }
  }
}

export function collectTextures(scene) {
  const out = new Set();
  scene.traverse((o) => {
    for (const m of [].concat(o.material || [])) for (const k in m) { const v = m[k]; if (v && v.isTexture) out.add(v); }
  });
  return [...out];
}
