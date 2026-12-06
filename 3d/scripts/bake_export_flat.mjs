// Whole-flat lightmap bake, step 1: export every bakeable mesh + context + lights from the running viewer (tour state).
//   python 3d/scripts/bake_receiver.py 3d/build/bake/flat/src 5791   (background)
//   node 3d/scripts/bake_export_flat.mjs      -> 3d/build/bake/flat/src/{scene.glb, manifest.json, tri.bin}
import { launch } from './bake_cdp.mjs';
const b = await launch({ port: 9352, width: 800, height: 600 });
try {
  console.log('ready in', await b.open('http://localhost:5700/3d/web/index.html'), 'ms');
  const info = await b.evaluate(`(async () => {
    const mod = await import('/3d/web/baked.js?v=' + Date.now());
    const { glb, manifest, tri } = await mod.exportFlat(window.__mav);
    await fetch('http://127.0.0.1:5791/scene.glb', { method: 'POST', body: glb });
    await fetch('http://127.0.0.1:5791/tri.bin', { method: 'POST', body: tri });
    await fetch('http://127.0.0.1:5791/manifest.json', { method: 'POST', body: JSON.stringify(manifest) });
    return { bytes: glb.byteLength, tri: tri.byteLength, counts: manifest.counts };
  })()`, 1800000);
  console.log(JSON.stringify(info));
} catch (e) { console.error(e.message); console.error(b.logs.slice(-20).join('\n')); process.exitCode = 1; }
finally { await b.close(); }
