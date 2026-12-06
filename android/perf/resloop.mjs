// My Residence on the phone, over and over: open -> turn (finger drags) -> walk-through (full screen) -> tour -> exit -> back
// -> reopen; report-from-3D once; then background/foreground and a cold restart straight into My Residence.
// Records per cycle: time to 3D ready, frames while turning (rAF + gfxinfo), GL context state, memory; watches logcat.
// Usage: node resloop.mjs [cycles=4] [label]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ADB = join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const PKG = 'com.raghava.mav', ACT = `${PKG}/.MainActivity`;
const CYCLES = +(process.argv[2] || 4), LABEL = process.argv[3] || 'resloop';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const sh = (cmd) => adb('shell', cmd);
const inFront = () => /com\.raghava\.mav/.test((sh('dumpsys window').match(/mCurrentFocus=.*/) || [''])[0]);
const guard = (w) => { if (!inFront()) throw new Error(`MAV not in front, no input sent (${w})`); };
const out = { label: LABEL, cycles: [], extra: [] };
const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...a);

let c = null, errors = [];
async function attach(ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const pid = sh(`pidof ${PKG}`).trim();
      if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((t) => t.type === 'page' && /app\.html/.test(t.url));
        if (page) {
          const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
          let id = 0; const pend = new Map();
          ws.onmessage = (m) => { const d = JSON.parse(m.data);
            if (d.id && pend.has(d.id)) { const p = pend.get(d.id); pend.delete(d.id); p(d); }
            else if (d.method === 'Runtime.exceptionThrown') errors.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]);
            else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console.error ' + d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 160)); };
          ws.onclose = () => { c = null; };
          const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
          const ev = async (e) => { const d = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || 'eval error'); return d.result?.result?.value; };
          c = { ev, pid: +pid, close: () => ws.close() }; await send('Runtime.enable'); return c;
        }
      }
    } catch (e) {}
    await sleep(400);
  }
  throw new Error('could not attach');
}
async function waitFor(expr, ms, what) { const t0 = Date.now(); let k = 0; while (Date.now() - t0 < ms) { try { if (await c.ev(`!!(${expr})`)) return Date.now() - t0; } catch (e) {} if (++k % 60 === 0) adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); await sleep(200); } throw new Error('timeout: ' + what); }
// tap an element in the page, or (inIframe) in the 3D viewer's own document
async function tap(sel, inIframe = false) {
  const p = await c.ev(`(()=>{ const f=document.querySelector('#rHero iframe'); const doc=${inIframe ? 'f.contentDocument' : 'document'}; const e=${sel.startsWith('(') ? sel : `doc.querySelector(${JSON.stringify(sel)})`}; if(!e) return null;
    const r=e.getBoundingClientRect(), o=${inIframe ? 'f.getBoundingClientRect()' : '{left:0,top:0}'}; return [(o.left+r.left+r.width/2)*devicePixelRatio, (o.top+r.top+r.height/2)*devicePixelRatio, r.width]; })()`);
  if (!p || !p[2]) throw new Error('nothing to tap: ' + sel);
  guard(sel); adb('shell', 'input', 'tap', String(Math.round(p[0])), String(Math.round(p[1]))); await sleep(450);
}
const M = "document.querySelector('#rHero iframe').contentWindow.__mav";
async function turnStats(full) {
  // finger drags across the 3D for ~4 s; rAF in the page and gfxinfo for the app window
  sh(`dumpsys gfxinfo ${PKG} reset`);
  const f0 = await c.ev(`${M}.renderer.info.render.frame`);
  const raf = c.ev(`new Promise((res)=>{ const d=[]; let l=performance.now(); const t0=l; const f=(t)=>{ d.push(t-l); l=t; if(t-t0<4000) requestAnimationFrame(f); else res(d.slice(1)); }; requestAnimationFrame(f); })`);
  const y = full ? [1100, 1250] : [620, 760];
  const end = Date.now() + 3800; let i = 0; guard('drag');
  while (Date.now() < end) { const a = i++ % 2 ? ['820', String(y[1]), '260', String(y[0])] : ['260', String(y[0]), '820', String(y[1])]; adb('shell', 'input', 'swipe', ...a, '650'); }
  const d = await raf, f1 = await c.ev(`${M}.renderer.info.render.frame`);
  const g = sh(`dumpsys gfxinfo ${PKG}`); const num = (re) => +((g.match(re) || [0, 0])[1]);
  const s = [...d].sort((a, b) => a - b), q = (p) => +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1);
  return { rafMed: q(0.5), rafP95: q(0.95), rafFps: +(1000 * d.length / d.reduce((a, b) => a + b, 0)).toFixed(1), viewerFrames: f1 - f0,
    gfx: { frames: num(/Total frames rendered: (\d+)/), janky: num(/Janky frames: (\d+)/), p50: num(/50th percentile: (\d+)ms/), p95: num(/95th percentile: (\d+)ms/) } };
}
async function idleStats() {
  sh(`dumpsys gfxinfo ${PKG} reset`); const f0 = await c.ev(`${M}.renderer.info.render.frame`); await sleep(4000);
  const f1 = await c.ev(`${M}.renderer.info.render.frame`); const g = sh(`dumpsys gfxinfo ${PKG}`);
  return { viewerRenderCallsIn4s: f1 - f0, appFrames: +((g.match(/Total frames rendered: (\d+)/) || [0, 0])[1]) };
}
function memNow() {
  const pss = (pid) => { try { return Math.round(+(sh(`dumpsys meminfo ${pid}`).match(/TOTAL PSS:\s+(\d+)/) || [0, 0])[1] / 1024); } catch (e) { return null; } };
  const ps = sh('ps -A -o PID,NAME'); const appPid = +(ps.split('\n').find((l) => l.trim().endsWith(' ' + PKG)) || '0').trim().split(/\s+/)[0];
  const start = (pid) => { try { return +sh(`cat /proc/${pid}/stat`).split(') ')[1].split(' ')[19]; } catch (e) { return 0; } };
  const r = ps.split('\n').filter((l) => /sandboxed_process/.test(l)).map((l) => +l.trim().split(/\s+/)[0]).filter((p) => start(p) >= start(appPid));
  const mi = sh('cat /proc/meminfo');
  return { appPssMB: pss(appPid), pagePssMB: r.length ? pss(r[r.length - 1]) : null, availMB: Math.round(+(mi.match(/MemAvailable:\s+(\d+)/) || [0, 0])[1] / 1024) };
}
function logcatProblems() {
  const all = adb('logcat', '-d', '-b', 'main,system,crash,events');
  return all.split('\n').filter((l) => /ANR in com\.raghava|FATAL EXCEPTION|lowmemorykiller: Kill 'com\.raghava|am_proc_died.*com\.raghava\.mav|context lost via|RESET_KHR|Render process|onRenderProcessGone|MIUIScout App.*duration=\d{4,}/.test(l)).map((l) => l.slice(0, 220));
}
async function openResidence() {
  if (await c.ev("document.querySelector('.screen.on').id") !== 'more') { await tap('.tab[data-t=more]'); await waitFor("document.querySelector('#more.on')", 3000, 'More'); }
  const t0 = Date.now(); await tap('#moreHome .tile'); await waitFor("document.querySelector('#residence.on')", 3000, 'Residence');
  await waitFor(`document.querySelector('#rHero.ready') && ${M} && !${M}.renderer.getContext().isContextLost()`, 180000, '3D ready');
  return Date.now() - t0;
}

(async () => {
  adb('logcat', '-c');
  sh(`am force-stop ${PKG}`); adb('shell', 'am', 'start', '-W', '-n', ACT); await attach();
  await waitFor("document.querySelector('.screen.on') && !document.querySelector('.ml')", 15000, 'app up');
  await c.ev("(()=>{ if (!S.signedIn) enterHome(); S.intro={iris:1,wave:1}; closeSheet(); return 1; })()"); await sleep(1500);
  for (let n = 1; n <= CYCLES; n++) {
    const R = { cycle: n }; errors = [];
    try {
      R.openToReadyMs = await openResidence(); log(`cycle ${n}: 3D ready in ${R.openToReadyMs} ms`);
      await sleep(1500); R.idleHero = await idleStats();
      R.turnHero = await turnStats(false); log('  turn (hero)', JSON.stringify(R.turnHero));
      await tap('.r-top .circle.lit'); await waitFor("document.getElementById('rHero').classList.contains('full')", 3000, 'full'); await sleep(1500);
      R.idleFull = await idleStats();
      R.turnFull = await turnStats(true); log('  turn (full)', JSON.stringify(R.turnFull));
      await tap('#walk', true); await waitFor(`${M}.tour.active`, 5000, 'tour'); await sleep(6000);
      R.tourLost = await c.ev(`${M}.renderer.getContext().isContextLost()`);
      R.memTour = memNow(); log('  tour mem', JSON.stringify(R.memTour));
      await tap('#walk-exit', true); await waitFor(`!${M}.tour.active`, 5000, 'tour exit'); await sleep(1000);
      if (n === 1) {   // report a fitting from inside the 3D, as tapping a light does
        await c.ev(`(()=>{ document.querySelector('#rHero iframe').contentWindow.parent.postMessage({ type:'mav-report', fixture:{ id:'pendant', name:'Dining pendant', room:'Dining', issues:['Not switching on','Flickering'] } }, '*'); return 1; })()`);
        await waitFor("document.getElementById('sheetWrap').classList.contains('on') && document.getElementById('repIssue')", 4000, 'report sheet');
        await tap('#sheet .btn.primary'); await waitFor("D().tickets.length && D().tickets[0].status==='raised'", 3000, 'ticket raised');
        R.reportFrom3D = 'ok'; log('  report from 3D: ticket raised');
      } else {
        guard('back'); adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await waitFor("!document.getElementById('rHero').classList.contains('full')", 3000, 'collapsed by Back');
      }
      guard('back'); adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await sleep(800);
      await waitFor("document.querySelector('#more.on') || document.querySelector('#home.on')", 3000, 'left Residence');
      R.memAfter = memNow(); R.ok = true;
    } catch (e) { R.ok = false; R.error = String(e.message || e).slice(0, 200); log('  FAIL', R.error); try { if (!c) await attach(20000); } catch (e2) {} }
    R.pageErrors = errors.slice(0, 8);
    out.cycles.push(R); writeFileSync(join(HERE, `${LABEL}.json`), JSON.stringify(out, null, 1));
  }
  // background / foreground with My Residence open
  try {
    await openResidence(); const before = await c.ev('performance.timeOrigin');
    adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); await sleep(4000); adb('shell', 'am', 'start', '-n', ACT); await sleep(2500);
    if (!c) await attach(15000);
    const after = await c.ev('performance.timeOrigin'); await sleep(1500);
    const st = await idleStats(); const lost = await c.ev(`${M}.renderer.getContext().isContextLost()`);
    out.extra.push({ test: 'background/foreground on My Residence', samePage: before === after, glLost: lost, screen: await c.ev("document.querySelector('.screen.on').id"), idle: st });
    log('  bg/fg', JSON.stringify(out.extra.at(-1)));
  } catch (e) { out.extra.push({ test: 'background/foreground', error: String(e.message) }); log('  bg/fg FAIL', e.message); }
  // cold restart straight into My Residence
  try {
    sh(`am force-stop ${PKG}`); await sleep(800); const t0 = Date.now(); adb('shell', 'am', 'start', '-W', '-n', ACT); c = null; await attach();
    await waitFor("document.querySelector('#home.on') && !document.querySelector('.ml')", 20000, 'home');
    const homeMs = Date.now() - t0; const readyMs = await openResidence();
    out.extra.push({ test: 'cold restart into My Residence', homeInteractiveMs: homeMs, residence3DReadyMs: readyMs, mem: memNow() });
    log('  cold restart', JSON.stringify(out.extra.at(-1)));
  } catch (e) { out.extra.push({ test: 'cold restart', error: String(e.message) }); log('  cold FAIL', e.message); }
  out.logcat = logcatProblems(); log('logcat problems:', out.logcat.length); out.logcat.slice(0, 12).forEach((l) => log('   ', l));
  writeFileSync(join(HERE, `${LABEL}.json`), JSON.stringify(out, null, 1));
  process.exit(0);
})().catch((e) => { console.error(e); writeFileSync(join(HERE, `${LABEL}.json`), JSON.stringify(out, null, 1)); process.exit(1); });
