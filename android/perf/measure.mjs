// On-device performance probe for the MAV Android app (debug build: WebView remote debugging on).
// Drives the page over CDP and the phone over adb, screen by screen, and records:
//   rAF frame deltas (main-thread cadence), dumpsys gfxinfo (HWUI/WebView frame times, jank),
//   CPU% of the app + WebView renderer processes, Adreno GPU busy %, JS heap, PSS / graphics memory.
// Usage: node measure.mjs <label> [--only=home,residence] [--shots] [--ablate]
import { execFileSync, spawnSync, execFile } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ADB = join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const PKG = 'com.raghava.mav';
const label = process.argv[2] || 'run';
const args = process.argv.slice(3);
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const SHOTS = args.includes('--shots');
const ABLATE = args.includes('--ablate');
const SAMPLE_MS = 3000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const NOADB = !!process.env.NOADB;   // dry run against a desktop Chrome (port in CDP_PORT), for testing this script
const sh = (cmd) => (NOADB ? '' : adb('shell', cmd));
// never send input unless the MAV app is the focused window (the phone may be in someone's hands)
const inFront = () => NOADB || /com\.raghava\.mav/.test((sh('dumpsys window').match(/mCurrentFocus=.*/) || [''])[0]);
const awake = () => { if (!NOADB) adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); };

// ---------------------------------------------------------------- minimal CDP client
async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  return { send, ev, close: () => ws.close() };
}

// ---------------------------------------------------------------- device probes
const pids = () => {
  const ps = sh('ps -A -o PID,NAME');
  const app = ps.split('\n').find((l) => l.trim().endsWith(' ' + PKG));
  const rend = ps.split('\n').filter((l) => /sandboxed_process|webview.*privileged|:sandboxed/.test(l));
  const appPid = app ? +app.trim().split(/\s+/)[0] : 0;
  // other apps (e.g. a messenger) have WebView renderers too: ours is the sandboxed process started after the app itself
  const start = (pid) => { try { return +sh(`cat /proc/${pid}/stat`).split(') ')[1].split(' ')[19]; } catch { return 0; } };
  const t0 = start(appPid);
  const mine = rend.map((l) => ({ pid: +l.trim().split(/\s+/)[0], name: l.trim().split(/\s+/)[1] })).filter((r) => /sandboxed_process/.test(r.name) && start(r.pid) >= t0);
  return { app: appPid, renderers: mine };
};
let P = null;
const ticks = (pid) => { try { const s = sh(`cat /proc/${pid}/stat`).split(') ')[1].split(' '); return +s[11] + +s[12]; } catch { return 0; } };
const gpuBusy = () => { if (NOADB) return null; try { const [b, t] = sh('cat /sys/class/kgsl/kgsl-3d0/gpubusy').trim().split(/\s+/).map(Number); return { b, t }; } catch { return null; } };
function gfx() {
  if (NOADB) return {};
  const o = sh(`dumpsys gfxinfo ${PKG}`);
  const num = (re) => { const m = o.match(re); return m ? +m[1] : null; };
  return { frames: num(/Total frames rendered: (\d+)/), janky: num(/Janky frames: (\d+)/), p50: num(/50th percentile: (\d+)ms/), p90: num(/90th percentile: (\d+)ms/),
    p95: num(/95th percentile: (\d+)ms/), p99: num(/99th percentile: (\d+)ms/), missedVsync: num(/Number Missed Vsync: (\d+)/), slowUI: num(/Number Slow UI thread: (\d+)/),
    slowDraw: num(/Number Slow issue draw commands: (\d+)/), deadline: num(/Number Frame deadline missed: (\d+)/), gpu50: num(/50th gpu percentile: (\d+)ms/), gpu95: num(/95th gpu percentile: (\d+)ms/) };
}
function mem() {
  const out = {}; if (NOADB) return out;
  const parse = (txt) => { const g = (re) => { const m = txt.match(re); return m ? Math.round(+m[1] / 1024) : null; };
    return { pss: g(/TOTAL PSS:\s+(\d+)/) ?? g(/TOTAL\s+(\d+)/), gfx: g(/Graphics:\s+(\d+)/), gl: g(/GL mtrack\s+(\d+)/), egl: g(/EGL mtrack\s+(\d+)/), native: g(/Native Heap:\s+(\d+)/) }; };
  out.app = parse(sh(`dumpsys meminfo ${P.app}`));
  out.renderers = P.renderers.map((r) => { try { return { pid: r.pid, ...parse(sh(`dumpsys meminfo ${r.pid}`)) }; } catch { return { pid: r.pid }; } });
  const mi = sh('cat /proc/meminfo'); const kb = (k) => +(mi.match(new RegExp(k + ':\\s+(\\d+)')) || [0, 0])[1];
  out.sysAvailMB = Math.round(kb('MemAvailable') / 1024);
  return out;
}
const gpuPct = (out) => { const v = out.trim().split(/\r?\n/).map((l) => l.trim().split(/\s+/).map(Number)).filter((x) => x.length === 2); if (!v.length) return null; return +(100 * v.reduce((a, [b, t]) => a + (t > 0 ? b / t : 0), 0) / v.length).toFixed(0); };
const stats = (a) => { if (!a.length) return {}; const s = [...a].sort((x, y) => x - y), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: a.length, med: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), max: +s[s.length - 1].toFixed(1), over33: a.filter((x) => x > 33.4).length, fps: +(1000 * a.length / a.reduce((x, y) => x + y, 0)).toFixed(1) }; };

// in-page rAF sampler: frame-to-frame deltas for ms milliseconds
const RAF = (ms) => `new Promise((res) => { const d = []; let last = performance.now(); const t0 = last;
  const f = (t) => { d.push(t - last); last = t; if (t - t0 < ${ms}) requestAnimationFrame(f); else res(d.slice(1)); }; requestAnimationFrame(f); })`;

// ---------------------------------------------------------------- scenarios
// px coordinates for 1080x2340 (dpr 2.75)
const SWIPE_V = [['540', '1750', '540', '850', '260'], ['540', '850', '540', '1750', '260']];
const SWIPE_3D = [['300', '760', '820', '700', '600'], ['820', '700', '300', '760', '600']];
const scenarios = [
  { id: 'home', go: "tab('home')" },
  { id: 'home-scroll', go: "tab('home')", swipe: SWIPE_V },
  { id: 'access', go: "tab('access')" },
  { id: 'concierge', go: "tab('concierge')" },
  { id: 'events', go: "tab('events')" },
  { id: 'events-scroll', go: "tab('events')", swipe: SWIPE_V },
  { id: 'more', go: "tab('more')" },
  { id: 'residence', go: "tab('more');go('residence')", settle: 9000, wait3d: true },
  { id: 'residence-drag', go: '0', swipe: SWIPE_3D },
  { id: 'residence-scroll', go: '0', swipe: SWIPE_V },
  { id: 'full3d', go: 'expand3D()', settle: 2500 },
  { id: 'full3d-drag', go: '0', swipe: SWIPE_3D },
  { id: 'tour', go: "document.querySelector('#rHero iframe').contentWindow.__mav.startTour()", settle: 8000 },
  { id: 'tour-later', go: '0', settle: 6000 },
  { id: 'home-after3d', go: "(()=>{ try { document.querySelector('#rHero iframe').contentWindow.__mav.tour.exit(); } catch(e){} collapse3D(); tab('home'); })()", settle: 3000 },
  { id: 'home-after3d-scroll', go: '0', swipe: SWIPE_V },
];

const PROBE3D = "(()=>{ try { const f=document.querySelector('#rHero iframe'); const m=f&&f.contentWindow.__mav; return m ? { why: m.why, dpr: m.renderer.getPixelRatio(), size: [m.renderer.domElement.width, m.renderer.domElement.height], frame: m.renderer.info.render.frame, tex: m.renderer.info.memory.textures, geo: m.renderer.info.memory.geometries } : null; } catch(e) { return String(e); } })()";
async function measure(c, sc) {
  awake();
  let load = null;
  if (sc.wait3d) {
    // the viewer boots inside a same-origin iframe, i.e. on the app's own main thread: record how the UI copes meanwhile
    await c.ev("(()=>{ window.__lt=[]; window.__fr=[]; try { new PerformanceObserver((l)=>l.getEntries().forEach((e)=>__lt.push(e.duration))).observe({type:'longtask',buffered:false}); } catch(e){} let last=performance.now(); const f=(t)=>{ __fr.push(t-last); last=t; if(!document.querySelector('#rHero.ready') && __fr.length<20000) requestAnimationFrame(f); }; requestAnimationFrame(f); return 1; })()");
  }
  const tGo = Date.now();
  await c.ev(`(()=>{ try { ${sc.go}; } catch(e) { return String(e); } })()`);
  if (sc.wait3d) {
    const peak = { appRssMB: 0, rendRssMB: 0, minAvailMB: 1e9, minSwapFreeMB: 1e9 }; const rss = (pid) => { try { return Math.round(+(sh('cat /proc/' + pid + '/status').match(/VmRSS:\s+(\d+)/) || [0, 0])[1] / 1024); } catch { return 0; } };
    for (let i = 0; i < 180; i++) { if (await c.ev("!!(document.getElementById('rHero')||{}).classList?.contains('ready')")) break; if (i % 20 === 19) awake();
      if (!NOADB) { peak.appRssMB = Math.max(peak.appRssMB, rss(P.app)); for (const r of P.renderers) peak.rendRssMB = Math.max(peak.rendRssMB, rss(r.pid)); const mi = sh('cat /proc/meminfo'); peak.minAvailMB = Math.min(peak.minAvailMB, Math.round(+(mi.match(/MemAvailable:\s+(\d+)/) || [0, 0])[1] / 1024)); peak.minSwapFreeMB = Math.min(peak.minSwapFreeMB, Math.round(+(mi.match(/SwapFree:\s+(\d+)/) || [0, 0])[1] / 1024)); }
      await sleep(1000); }
    console.log('3d-load-mem', JSON.stringify(peak));
    const r = await c.ev('({ lt: __lt, fr: __fr })');
    load = { peak, readyS: +((Date.now() - tGo) / 1000).toFixed(1), longTasks: r.lt.length, longTaskMs: Math.round(r.lt.reduce((a, b) => a + b, 0)), maxTaskMs: Math.round(Math.max(0, ...r.lt)), frames: stats(r.fr) };
    console.log('3d-load', JSON.stringify(load));
  }
  await sleep(sc.settle || 2000);
  const pm0 = Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const th0 = await c.ev(PROBE3D);
  sh(`dumpsys gfxinfo ${PKG} reset`);
  // Adreno busy %: kgsl reports busy/total for its latest sampling window, so sample it through the measurement window (0 0 = GPU asleep)
  const gpuP = NOADB ? Promise.resolve('') : new Promise((res) => execFile(ADB, ['shell', `for i in $(seq 1 ${Math.round(SAMPLE_MS / 100)}); do cat /sys/class/kgsl/kgsl-3d0/gpubusy; sleep 0.1; done`], { encoding: 'utf8' }, (e, out) => res(out || '')));
  const g0 = null, t0 = { app: ticks(P.app), r: P.renderers.map((r) => ticks(r.pid)) }, w0 = Date.now();
  const rafP = c.ev(RAF(SAMPLE_MS));
  if (sc.swipe && !NOADB) { const end = Date.now() + SAMPLE_MS - 200; let i = 0; if (!inFront()) throw new Error('MAV is not in front: no input sent'); while (Date.now() < end) { adb('shell', 'input', 'swipe', ...sc.swipe[i++ % sc.swipe.length]); await sleep(120); } }
  const raf = await rafP;
  const wall = (Date.now() - w0) / 1000, g1 = null, t1 = { app: ticks(P.app), r: P.renderers.map((r) => ticks(r.pid)) };
  const fr = gfx();
  const pm1 = Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const d = (k) => +((pm1[k] - pm0[k]) || 0).toFixed(3);
  const why = await c.ev(PROBE3D); if (why && th0 && typeof why === 'object') why.renderCallsPerSec = +((why.frame - th0.frame) / wall).toFixed(0);
  return {
    id: sc.id, raf: stats(raf), gfx: fr,
    cpu: { app: +(100 * (t1.app - t0.app) / 100 / wall).toFixed(0), renderer: +(100 * t1.r.reduce((s, v, i) => s + v - t0.r[i], 0) / 100 / wall).toFixed(0) },
    gpuBusy: gpuPct(await gpuP),
    page: { layouts: d('LayoutCount'), styles: d('RecalcStyleCount'), layoutMs: +(1000 * d('LayoutDuration')).toFixed(0), styleMs: +(1000 * d('RecalcStyleDuration')).toFixed(0), scriptMs: +(1000 * d('ScriptDuration')).toFixed(0), taskMs: +(1000 * d('TaskDuration')).toFixed(0), heapMB: +(pm1.JSHeapUsedSize / 1048576).toFixed(1), nodes: pm1.Nodes },
    three: why, load,
  };
}

async function shot(name) { if (NOADB) return; const r = spawnSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }); writeFileSync(join(HERE, 'shots', `${label}_${name}.png`), r.stdout); }
// freeze every CSS animation at one moment so before/after screenshots are comparable
const FREEZE = "document.getAnimations().forEach((a)=>{ try { a.currentTime = 600; a.pause(); } catch(e){} }); 1";
const THAW = "document.getAnimations().forEach((a)=>{ try { a.play(); } catch(e){} }); 1";

(async () => {
  const port = process.env.CDP_PORT || 9222;
  if (NOADB) P = { app: 0, renderers: [] };
  else {
    P = pids(); if (!P.app) throw new Error('app not running');
    const pidLine = sh('cat /proc/net/unix').split('\n').find((l) => l.includes(`webview_devtools_remote_${P.app}`));
    if (!pidLine) throw new Error('no devtools socket (debug build?)');
    adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${P.app}`);
  }
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((t) => t.type === 'page' && /app\.html/.test(t.url));
  const c = await cdp(page.webSocketDebuggerUrl);
  await c.send('Performance.enable'); await c.send('Runtime.enable');
  // start from a known state: signed in, intro seen, guest waiting at the gate (the radiating row on Home)
  await c.ev("(()=>{ if (typeof closeSheet==='function') closeSheet(); if (!S.signedIn) enterHome(); S.intro={iris:1,wave:1}; if (!D().guest) { D().guest = ROHAN(); refresh(); } closeSheet(); return 1; })()");
  await sleep(2500);
  mkdirSync(join(HERE, 'shots'), { recursive: true });
  const out = { label, at: new Date().toISOString(), pids: P, results: [], mem: {} };
  out.mem.start = mem();
  if (ABLATE) {
    // switch one suspect off at a time (runtime CSS override) and re-measure the same screens: the drop is that suspect's cost
    const AB = {
      none: '',
      noBackdrop: '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
      noLight: '.light{display:none!important}',
      noRayBlur: '.light::before{filter:none!important}',
      noGrain: '.light::after{display:none!important}',
      noAnim: '.h-guest.waiting,.w-now.waiting,.spot::before{animation:none!important}',
      noPhotoFilter: '.photo,.bgphoto{filter:none!important}',
      noMasks: '.bgphoto,.light::before{-webkit-mask-image:none!important;mask-image:none!important}',
      noRing: '.h-guest.waiting::after,.h-guest.waiting{animation:none!important}',
      ringOpacityOnly: '.h-guest.waiting::after{animation:fadeop 2.4s ease-out infinite!important} @keyframes fadeop{70%{opacity:.4}}',
      ringNoWillChange: '.h-guest.waiting::after{will-change:auto!important}',
      noCardBlur: '.content .glass,.content .btn.secondary,.content .daybar,.content .glass::before{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
      noBarBlur: '.tabbar{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
      noHomeBg: '.home-bg{display:none!important}',
      noMist: '.mist{display:none!important}',
    };
    const which = (args.find((a) => a.startsWith('--ab=')) || '').slice(5).split(',').filter(Boolean);
    const scs = scenarios.filter((s) => (only.length ? only : ['home', 'home-scroll', 'events-scroll']).includes(s.id));
    for (const [k, css] of Object.entries(AB)) {
      if (which.length && !which.includes(k)) continue;
      await c.ev(`(()=>{ let s=document.getElementById('abl'); if(!s){s=document.createElement('style');s.id='abl';document.head.appendChild(s);} s.textContent=${JSON.stringify(css)}; return 1; })()`);
      for (const sc of scs) { const r = await measure(c, sc); r.ablation = k; out.results.push(r); console.log(JSON.stringify(r)); }
    }
    await c.ev("(()=>{ const s=document.getElementById('abl'); s&&s.remove(); return 1; })()");
    writeFileSync(join(HERE, `${label}.json`), JSON.stringify(out, null, 1));
    c.close(); return;
  }
  for (const sc of scenarios) {
    if (only.length && !only.some((o) => sc.id.startsWith(o))) continue;
    const r = await measure(c, sc);
    out.results.push(r);
    console.log(JSON.stringify(r));
    if (['home', 'events', 'more', 'access', 'concierge', 'residence', 'full3d', 'tour-later', 'home-after3d'].includes(sc.id)) {
      out.mem[sc.id] = mem(); console.log('mem', sc.id, JSON.stringify(out.mem[sc.id]));
      if (SHOTS) { await c.ev(FREEZE); await sleep(400); await shot(sc.id); await c.ev(THAW); }
    }
  }
  writeFileSync(join(HERE, `${label}.json`), JSON.stringify(out, null, 1));
  c.close();
})().catch((e) => { console.error(e); process.exit(1); });
