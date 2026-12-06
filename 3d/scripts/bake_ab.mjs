// Lightmap pilot, step 4: A/B in ONE page (same window, camera, GPU state): real-time lighting vs the bake.
//   node 3d/scripts/bake_ab.mjs [--dir living] [--size 1280x720] [--rounds 5] [--n 9] [--calibrate]
// Writes 3d/build/bake/compare/{<view>_rt,<view>_baked,<view>_sbs}.png + ab.json
import { launch } from './bake_cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'build', 'bake', 'compare');
mkdirSync(out, { recursive: true });
const A = process.argv.slice(2);
const opt = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d);
const [W, H] = opt('--size', '1280x720').split('x').map(Number);
const dir = opt('--dir', 'living'), ROUNDS = Number(opt('--rounds', 5)), N = Number(opt('--n', 9));
const VIEWS = (opt('--views', 'living_enter+1s,living_pan_start,living_pan_mid,living_pan_end,dollhouse')).split(',');

const PAGE = `(() => {
  const m = window.__mav, r = m.renderer, gl = r.getContext(), px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ch = () => { const c = m.tour.chapters, i = c.findIndex((q) => q.id === 'living'); return { t0: c[i].t, t1: c[i + 1].t }; };
  const T = () => { const { t0, t1 } = ch(); let enter = t0; for (let t = t0; t < t1; t += 0.1) { m.tour.seek(t); if (m.tour.room?.id === 'living') { enter = t; break; } }
    return { 'living_enter+1s': enter + 1, living_pan_start: t1 - 5.2, living_pan_mid: t1 - 2.8, living_pan_end: t1 - 0.3, dollhouse: null }; };
  let times = null;
  const blob2b64 = async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  window.__ab = {
    go(view) {
      if (!times) { m.startTour('living'); m.pause(true); if (m.tour.playing) m.tour.toggle(); times = T(); }
      const t = times[view];
      if (t == null) { if (m.tour.active) m.tour.exit(); m.pause(true); }
      else { if (!m.tour.active) { m.startTour('living'); m.pause(true); if (m.tour.playing) m.tour.toggle(); } m.tour.seek(t); }
      m.interior.snap(); r.shadowMap.needsUpdate = true; return { t, room: m.tour.room?.id || 'dollhouse' };
    },
    set(on) { window.__mavBakedSet(on); r.shadowMap.needsUpdate = true; },
    async shot() { return blob2b64(await m.capture()); },
    async lum() {   // mean relative luminance (sRGB-decoded) of the final frame
      const bm = await createImageBitmap(await m.capture()); const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d');
      x.drawImage(bm, 0, 0); const d = x.getImageData(0, 0, bm.width, bm.height).data; let s = 0;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      for (let i = 0; i < d.length; i += 16) s += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
      return s / (d.length / 16);
    },
    main(n) {     // main pass only: renderer.render + 1-px readPixels; returns sorted samples
      r.shadowMap.needsUpdate = true; r.render(m.scene, m.camera); sync();   // shadows drawn once, outside the timing
      for (let k = 0; k < 3; k++) { r.render(m.scene, m.camera); sync(); }
      const ts = []; for (let k = 0; k < n; k++) { const t0 = performance.now(); r.render(m.scene, m.camera); sync(); ts.push(performance.now() - t0); }
      return { ts, calls: r.info.render.calls, tris: r.info.render.triangles };
    },
    async frame(n) {   // the viewer's full frame (composer: GTAO, bloom, output, SMAA) via its own loop
      const ts = []; let last = 0; m.pause(false);
      await new Promise((res) => { let k = 0; const step = () => { sync(); const t = performance.now(); if (last && k > 3) ts.push(t - last); last = t; k++;
        dispatchEvent(new Event('pointermove')); if (ts.length >= n) return res(); requestAnimationFrame(step); }; requestAnimationFrame(step); });
      m.pause(true); return ts;
    },
  };
  return true;
})()`;
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const b = await launch({ port: 9381, width: W, height: H });
const res = { size: [W, H], dir, method: '', views: {} };
try {
  console.log('ready', await b.open(`http://localhost:5700/3d/web/index.html?clean=1&baked=${dir}`), 'ms');
  for (let i = 0; i < 180 && !(await b.evaluate('!!window.__mavBaked')); i++) await new Promise((r) => setTimeout(r, 1000));
  res.baked = await b.evaluate('window.__mavBaked');
  console.log('baked', JSON.stringify(res.baked));
  await b.evaluate(PAGE);
  if (A.includes('--calibrate')) {
    // gain so the in-room frames have the same mean luminance as real-time (bisection, log scale)
    const cal = ['living_enter+1s', 'living_pan_mid', 'living_pan_end'];
    const rt = []; for (const v of cal) { await b.evaluate(`__ab.go(${JSON.stringify(v)})`); await b.evaluate('__ab.set(false)'); rt.push(await b.evaluate('__ab.lum()')); }
    let lo = 0.3, hi = 1.5;
    for (let it = 0; it < 9; it++) {
      const g = Math.sqrt(lo * hi); await b.evaluate(`window.__mavBakedGain(${g})`);
      let s = 0; for (let k = 0; k < cal.length; k++) { await b.evaluate(`__ab.go(${JSON.stringify(cal[k])})`); await b.evaluate('__ab.set(true)'); s += (await b.evaluate('__ab.lum()')) / rt[k]; }
      s /= cal.length; console.log('gain', g.toFixed(3), 'lum ratio', s.toFixed(3));
      if (s > 1) hi = g; else lo = g;
    }
    res.calibratedGain = Math.sqrt(lo * hi);
    await b.evaluate(`window.__mavBakedGain(${res.calibratedGain})`);
    console.log('calibrated gain', res.calibratedGain.toFixed(3));
  }
  res.method = `one page, ${W}x${H} @ DPR 1, headless Chrome (ANGLE D3D11, Intel Iris Xe); per view: ${ROUNDS} interleaved rounds of rt/baked, each ${N} timed renderer.render(scene, camera) + 1-px gl.readPixels after 3 warm-up renders; median of all samples. Shadow maps redrawn before (not inside) the timing.`;
  for (const v of VIEWS) {
    const g = await b.evaluate(`__ab.go(${JSON.stringify(v)})`);
    const rec = { ...g, rt: [], baked: [] };
    for (const mode of ['rt', 'baked']) {
      await b.evaluate(`__ab.set(${mode === 'baked'})`);
      await new Promise((r) => setTimeout(r, 200));
      writeFileSync(join(out, `${v}_${mode}.png`), Buffer.from(await b.evaluate('__ab.shot()'), 'base64'));
      rec[mode + 'Lum'] = await b.evaluate('__ab.lum()');
    }
    for (let k = 0; k < ROUNDS; k++) for (const mode of (k % 2 ? ['baked', 'rt'] : ['rt', 'baked'])) {
      await b.evaluate(`__ab.set(${mode === 'baked'})`);
      const r = await b.evaluate(`__ab.main(${N})`);
      rec[mode].push(...r.ts); rec[mode + 'Calls'] = r.calls; rec[mode + 'Tris'] = r.tris;
    }
    for (const mode of ['rt', 'baked']) {
      await b.evaluate(`__ab.set(${mode === 'baked'})`);
      rec[mode + 'Frame'] = med(await b.evaluate(`__ab.frame(${N * 2})`));
      if (g.t != null) await b.evaluate(`__ab.go(${JSON.stringify(v)})`);
    }
    rec.rtMain = med(rec.rt); rec.bakedMain = med(rec.baked); delete rec.rt; delete rec.baked;
    res.views[v] = rec;
    console.log(v, `main rt ${rec.rtMain.toFixed(1)} / baked ${rec.bakedMain.toFixed(1)} ms`, `frame rt ${rec.rtFrame.toFixed(1)} / baked ${rec.bakedFrame.toFixed(1)} ms`,
      `calls ${rec.rtCalls}/${rec.bakedCalls}`, `tris ${rec.rtTris}/${rec.bakedTris}`, `lum ${rec.rtLum.toFixed(3)}/${rec.bakedLum.toFixed(3)}`);
  }
} catch (e) { console.error(e.message); console.error(b.logs.slice(-20).join('\n')); process.exitCode = 1; }
finally { await b.close(); }
writeFileSync(join(out, 'ab.json'), JSON.stringify(res, null, 1));
