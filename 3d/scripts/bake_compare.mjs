// Step 4 of the lightmap pilot: same window, same cameras, real-time vs ?baked=1.
//   node 3d/scripts/bake_compare.mjs [--modes rt,baked] [--size 1600x900]
// Writes 3d/build/bake/compare/{rt,baked}_<view>.png and metrics.json
import { launch } from './bake_cdp.mjs';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'build', 'bake', 'compare');
mkdirSync(out, { recursive: true });
const A = process.argv.slice(2);
const opt = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d);
const modes = opt('--modes', 'rt,baked').split(',');
const [W, H] = opt('--size', '1600x900').split('x').map(Number);
const N = Number(opt('--n', 9));
const BDIR = opt('--dir', '1');
const TAG = opt('--tag', '');
const metricsPath = join(out, 'metrics.json');
const metrics = existsSync(metricsPath) ? JSON.parse(readFileSync(metricsPath, 'utf8')) : {};

const PAGE = `(() => {
  const m = window.__mav;
  const gl = m.renderer.getContext();
  const px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  window.__bk = {
    // put the camera at tour time t with the lights settled (the fade normally runs in the render loop)
    seek(t) { if (!m.tour.active) m.startTour('living'); m.pause(true); if (m.tour.playing) m.tour.toggle(); m.tour.seek(t); m.interior.snap(); m.renderer.shadowMap.needsUpdate = true; return m.tour.room?.id; },
    dollhouse() { if (m.tour.active) m.tour.exit(); m.pause(true); m.interior.snap(); m.renderer.shadowMap.needsUpdate = true; return 'dollhouse'; },
    async shot() { const b = await m.capture(); const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); },
    // main pass only: renderer.render + 1-pixel readPixels (forces the GPU to finish), median of n after warm-up
    timeRender(n) {
      for (let i = 0; i < 3; i++) { m.renderer.render(m.scene, m.camera); sync(); }
      const ts = [];
      for (let i = 0; i < n; i++) { const t0 = performance.now(); m.renderer.render(m.scene, m.camera); sync(); ts.push(performance.now() - t0); }
      const info = { calls: m.renderer.info.render.calls, triangles: m.renderer.info.render.triangles, programs: m.renderer.info.programs.length };
      ts.sort((a, b) => a - b);
      return { median: ts[Math.floor(n / 2)], min: ts[0], max: ts[n - 1], ...info };
    },
    // full composer frame (GTAO, bloom, output, SMAA): the viewer's own loop, kept busy, timed with rAF + a sync per frame
    async timeFrame(n) {
      const cam = m.camera.position.clone(), q = m.camera.quaternion.clone();
      const ts = []; let last = 0;
      m.pause(false);
      await new Promise((res) => {
        let k = 0;
        const step = (now) => {
          sync();
          const t = performance.now();
          if (last && k > 3) ts.push(t - last);
          last = t; k++;
          window.dispatchEvent(new Event('pointermove'));      // the loop only draws when something changed
          if (ts.length >= n) return res();
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      m.pause(true);
      m.camera.position.copy(cam); m.camera.quaternion.copy(q);
      ts.sort((a, b) => a - b);
      return { median: ts[Math.floor(ts.length / 2)], min: ts[0], max: ts[ts.length - 1] };
    },
  };
  return true;
})()`;

for (const mode of modes) {
  const b = await launch({ port: 9361 + modes.indexOf(mode), width: W, height: H });
  try {
    const url = `http://localhost:5700/3d/web/index.html?clean=1${mode === 'baked' ? '&baked=' + BDIR : ''}`;
    console.log(mode, 'ready', await b.open(url), 'ms');
    if (mode === 'baked') {
      for (let i = 0; i < 120 && !(await b.evaluate('!!window.__mavBaked')); i++) await new Promise((r) => setTimeout(r, 1000));
      console.log('baked', await b.evaluate('JSON.stringify(window.__mavBaked)'));
    }
    await b.evaluate(PAGE);
    // tour timeline: times when the camera is inside the living room
    const tl = await b.evaluate(`(() => { const m = __mav; m.startTour('living'); m.pause(true);
      const ch = m.tour.chapters, i = ch.findIndex(c => c.id === 'living'), t0 = ch[i].t, t1 = ch[i + 1].t;
      let enter = null; for (let t = t0; t < t1; t += 0.1) { m.tour.seek(t); if (m.tour.room?.id === 'living') { enter = t; break; } }
      return { t0, t1, enter }; })()`);
    const views = [
      ['living_ch+2s', tl.t0 + 2], ['living_ch+5s', tl.t0 + 5],
      ['living_enter+1s', tl.enter + 1], ['living_pan_start', tl.t1 - 5.2], ['living_pan_mid', tl.t1 - 2.8], ['living_pan_end', tl.t1 - 0.3],
      ['dollhouse', null],
    ];
    metrics[mode + TAG] = { size: [W, H], timeline: tl, views: {} };
    for (const [name, t] of views) {
      const room = t == null ? await b.evaluate('__bk.dollhouse()') : await b.evaluate(`__bk.seek(${t})`);
      await new Promise((r) => setTimeout(r, 300));
      const png = await b.evaluate('__bk.shot()');
      writeFileSync(join(out, `${mode}${TAG}_${name}.png`), Buffer.from(png, 'base64'));
      const render = await b.evaluate(`__bk.timeRender(${N})`);
      const frame = await b.evaluate(`__bk.timeFrame(${N + 6})`);
      if (t != null) await b.evaluate(`__bk.seek(${t})`);
      metrics[mode + TAG].views[name] = { t, room, render, frame };
      console.log(mode, name, room, 'render', render.median.toFixed(1), 'ms', 'frame', frame.median.toFixed(1), 'ms', render.calls, 'calls', render.triangles, 'tris');
    }
  } catch (e) { console.error(e.message); console.error(b.logs.slice(-20).join('\n')); process.exitCode = 1; }
  finally { await b.close(); }
}
writeFileSync(metricsPath, JSON.stringify(metrics, null, 1));
