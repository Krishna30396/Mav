// Where does the main-pass time go? (pixel-bound vs geometry/CPU-bound), rt vs baked, same camera.
//   node 3d/scripts/bake_diag.mjs [--dir living] [--size 1280x720]
import { launch } from './bake_cdp.mjs';
const A = process.argv.slice(2);
const opt = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d);
const [W, H] = opt('--size', '1280x720').split('x').map(Number);
const dir = opt('--dir', 'living');
const res = {};
for (const mode of ['rt', 'baked']) {
  const b = await launch({ port: 9371, width: W, height: H });
  try {
    await b.open(`http://localhost:5700/3d/web/index.html?clean=1${mode === 'baked' ? '&baked=' + dir : ''}`);
    if (mode === 'baked') for (let i = 0; i < 120 && !(await b.evaluate('!!window.__mavBaked')); i++) await new Promise((r) => setTimeout(r, 1000));
    res[mode] = await b.evaluate(`(async () => {
      const m = __mav, THREE = m.THREE, r = m.renderer, gl = r.getContext(), px = new Uint8Array(4);
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      m.startTour('living'); m.pause(true); if (m.tour.playing) m.tour.toggle();
      const ch = m.tour.chapters, i = ch.findIndex(c => c.id === 'living');
      m.tour.seek(ch[i + 1].t - 2.8); m.interior.snap(); r.shadowMap.needsUpdate = true;
      const time = (n = 11) => { for (let k = 0; k < 4; k++) { r.render(m.scene, m.camera); sync(); }
        const ts = []; for (let k = 0; k < n; k++) { const t0 = performance.now(); r.render(m.scene, m.camera); sync(); ts.push(performance.now() - t0); }
        ts.sort((a, b) => a - b); return +ts[n >> 1].toFixed(2); };
      const out = { pr: r.getPixelRatio(), size: [r.domElement.width, r.domElement.height] };
      out.full = time();
      const pr = r.getPixelRatio(); r.setPixelRatio(pr / 4); out.sixteenth = time(); r.setPixelRatio(pr);
      m.scene.overrideMaterial = new THREE.MeshBasicMaterial(); out.basic = time(); m.scene.overrideMaterial = null;
      // pixel share of baked meshes: draw only them
      let bakedN = 0; m.scene.traverse(o => { if (o.name?.startsWith('baked:')) bakedN++; });
      out.bakedMeshes = bakedN; out.calls = r.info.render.calls;
      return out; })()`);
    console.log(mode, JSON.stringify(res[mode]));
  } catch (e) { console.error(e.message, b.logs.slice(-10).join('\n')); }
  finally { await b.close(); }
}
