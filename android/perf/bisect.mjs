// Diagnostics: open My Residence with a given viewer query string, wait for ready, report GL context loss, load timings and memory.
// Usage: node bisect.mjs "<query>" [runs=1]
import { execFileSync } from 'node:child_process'; import { join } from 'node:path';
const ADB = join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe'); const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const query = process.argv[2] || 'app=1&clean&fanstep=1&lean=1', runs = +(process.argv[3] || 1);
async function connect() {
  for (let i = 0; i < 60; i++) { try { const pid = adb('shell', 'pidof com.raghava.mav').trim(); adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
    const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((t) => t.type === 'page' && /app\.html/.test(t.url));
    if (page) { const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const pend = new Map();
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
      const ev = (e) => new Promise((r) => { const i = ++id; pend.set(i, (res) => r(res?.result?.value)); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); });
      return { ev, pid, close: () => ws.close() }; } } catch (e) {} await sleep(500); }
  throw new Error('no page');
}
for (let n = 0; n < runs; n++) {
  adb('shell', 'am', 'force-stop', 'com.raghava.mav'); if (process.argv[4] === 'clear' && n === 0) adb('shell', 'pm', 'clear', 'com.raghava.mav'); adb('logcat', '-c');
  adb('shell', 'am', 'start', '-n', 'com.raghava.mav/.MainActivity');
  const c = await connect(); await sleep(5000);
  await c.ev(`(()=>{ if (!S.signedIn) enterHome(); S.intro={iris:1,wave:1}; closeSheet(); tab('more'); go('residence'); const f=document.querySelector('#rHero iframe'); f.src = f.src.split('?')[0] + '?${query}'; window.__t0 = performance.now(); return 1; })()`);
  let ready = false, t = 0, peakR = 0; const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    ready = await c.ev("!!(document.querySelector('#rHero iframe').contentWindow.__mavReady)"); if (ready) break;
    try { const r = adb('shell', 'cat /proc/meminfo').match(/MemAvailable:\s+(\d+)/); } catch (e) {}
    await sleep(1000);
  }
  await sleep(3000);
  const st = await c.ev("(()=>{ const sc=document.getElementById('rHero').getBoundingClientRect(); const w=document.querySelector('#rHero iframe').contentWindow, m=w.__mav; return m ? { lost: m.renderer.getContext().isContextLost(), frames: m.renderer.info.render.frame, readyMs: Math.round(performance.now()-__t0), tex: m.renderer.info.memory.textures } : 'no __mav'; })()");
  const lost = adb('logcat', '-d').split('\n').filter((l) => /context lost via|RESET_KHR/.test(l)).map((l) => l.slice(6, 18));
  const mi = adb('shell', `dumpsys meminfo ${c.pid}`), mem = mi.match(/TOTAL PSS:\s+(\d+)/);
  const g = (re) => { const m = mi.match(re); return m ? Math.round(+m[1] / 1024) : null; };
  if (typeof st === 'object') st.summaryMB = { java: g(/Java Heap:\s+(\d+)/), native: g(/Native Heap:\s+(\d+)/), graphics: g(/Graphics:\s+(\d+)/), privateOther: g(/Private Other:\s+(\d+)/), system: g(/System:\s+(\d+)/) };
  console.log(JSON.stringify({ query, run: n + 1, ready, ...st, gpuReset: lost, appPssMB: mem ? Math.round(+mem[1] / 1024) : null }));
  c.close();
}
process.exit(0);
