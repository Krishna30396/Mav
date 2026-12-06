// Default-on check: plain URL bakes inside the tour, ?baked=0 never loads it, dollhouse stays real-time.
import { launch } from './bake_cdp.mjs';
const b = await launch({ port: 9395, width: 960, height: 540 });
try {
  for (const q of ['', '?baked=0', '?tour=living']) {
    await b.open('http://localhost:5700/3d/web/index.html' + q);
    for (let i = 0; i < 60 && !(await b.evaluate('!!window.__mavBaked')) && q !== '?baked=0'; i++) await new Promise((r) => setTimeout(r, 1000));
    await new Promise((r) => setTimeout(r, 1500));
    const r = await b.evaluate(`(() => { const m = __mav; let lm = 0, n = 0; m.scene.traverse(o => { if (o.isMesh && o.material && o.material.lightMap) lm++; });
      return { stats: window.__mavBaked || null, tour: !!m.tour.active, meshesWithLightmap: lm }; })()`);
    console.log(JSON.stringify(q || '(plain)'), JSON.stringify(r));
    if (q === '') {
      const r2 = await b.evaluate(`(async () => { const m = __mav; m.startTour('kitchen'); await new Promise(r => setTimeout(r, 1500)); let lm = 0; m.scene.traverse(o => { if (o.isMesh && o.material && o.material.lightMap) lm++; });
        const a = lm; m.tour.exit(); await new Promise(r => setTimeout(r, 1500)); lm = 0; m.scene.traverse(o => { if (o.isMesh && o.material && o.material.lightMap) lm++; }); return { inTour: a, afterExit: lm }; })()`);
      console.log('  tour on/off', JSON.stringify(r2));
    }
  }
} catch (e) { console.error(e.message, b.logs.slice(-10).join('\n')); }
finally { await b.close(); }
