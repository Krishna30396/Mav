// Step 1 of the lightmap pilot: export the living room (tour evening state) from the running viewer.
//   node 3d/scripts/bake_export.mjs   -> 3d/build/bake/living/src/{scene.glb, manifest.json}
import { launch } from './bake_cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'build', 'bake', 'living', 'src');
mkdirSync(out, { recursive: true });
const b = await launch({ port: 9351, width: 800, height: 600 });
try {
  console.log('ready in', await b.open('http://localhost:5700/3d/web/index.html'), 'ms');
  // the page POSTs straight to a local receiver (scripts/bake_receiver.py): no 190 MB base64 through CDP
  const info = await b.evaluate(`(async () => {
    const mod = await import('/3d/web/baked.js?v=' + Date.now());
    const { glb, manifest } = await mod.exportBake(window.__mav);
    await fetch('http://127.0.0.1:5791/scene.glb', { method: 'POST', body: glb });
    await fetch('http://127.0.0.1:5791/manifest.json', { method: 'POST', body: JSON.stringify(manifest) });
    return { bytes: glb.byteLength, counts: manifest.counts };
  })()`);
  console.log(info);
  console.log('wrote', out);
} catch (e) { console.error(e.message); console.error(b.logs.slice(-20).join('\n')); process.exitCode = 1; }
finally { await b.close(); }
