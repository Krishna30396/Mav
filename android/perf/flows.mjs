// Reliability run on the phone: every SOW flow, driven with real taps (adb input) located through the page (CDP), plus
// back button, background/foreground and restarts; repeated N times. Watches logcat (crash buffer, ANR, renderer death)
// and the page's console / exceptions. Usage: node flows.mjs [loops=3]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ADB = join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe');
const PKG = 'com.raghava.mav', ACT = `${PKG}/.MainActivity`;
const MODE = isNaN(+process.argv[2]) ? process.argv[2] : 'loops';
const LOOPS = +(MODE === 'loops' ? process.argv[2] || 3 : process.argv[3] || 3);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const sh = (cmd) => adb('shell', cmd);
// never send input unless the MAV app is the focused window (the phone may be in someone's hands)
const inFront = () => /com\.raghava\.mav/.test((sh('dumpsys window').match(/mCurrentFocus=.*/) || [''])[0]);
const guard = (what) => { if (!inFront()) throw new Error(`MAV not in front, no input sent (${what})`); };
const text = (t) => { guard('text'); adb('shell', 'input', 'text', t); };
const log = [];
const note = (...a) => { const s = `[${new Date().toISOString().slice(11, 19)}] ${a.join(' ')}`; console.log(s); log.push(s); };

let c = null, consoleErrors = [];
async function attach(timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0];
      if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
        adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
        const list = await (await fetch('http://127.0.0.1:9222/json')).json();
        const page = list.find((t) => t.type === 'page' && /app\.html/.test(t.url));
        if (page) {
          const ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
          let id = 0; const pend = new Map();
          ws.onmessage = (m) => { const d = JSON.parse(m.data);
            if (d.id && pend.has(d.id)) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
            else if (d.method === 'Runtime.exceptionThrown') consoleErrors.push('exception: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]);
            else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') consoleErrors.push('console.error: ' + d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 200));
            else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') consoleErrors.push('log: ' + d.params.entry.text.slice(0, 200) + ' ' + (d.params.entry.url || ''));
          };
          ws.onclose = () => { c = null; };
          const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
          const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
          c = { send, ev, pid, close: () => ws.close() };
          await send('Runtime.enable'); await send('Log.enable');
          return c;
        }
      }
    } catch (e) { /* not up yet */ }
    await sleep(300);
  }
  throw new Error('could not attach to the WebView');
}
async function waitFor(expr, ms = 10000, what = expr) {
  const t0 = Date.now(); let k = 0;
  while (Date.now() - t0 < ms) { if (++k % 100 === 0) adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); try { if (await c.ev(`!!(${expr})`)) return Date.now() - t0; } catch (e) {} await sleep(150); }
  throw new Error(`timeout waiting for ${what}`);
}
// tap the centre of an element on screen, as a finger would (CSS px x devicePixelRatio = screen px; the WebView is edge to edge)
async function tap(sel, what = sel) {
  const p = await c.ev(`(()=>{ const e = ${sel.startsWith('(') ? sel : `document.querySelector(${JSON.stringify(sel)})`}; if (!e) return null; e.scrollIntoView({block:'nearest'}); const r = e.getBoundingClientRect(); return [ (r.left + r.width/2) * devicePixelRatio, (r.top + r.height/2) * devicePixelRatio, r.width, r.height ]; })()`);
  if (!p || !p[2]) throw new Error(`nothing to tap: ${what}`);
  guard(what);
  adb('shell', 'input', 'tap', String(Math.round(p[0])), String(Math.round(p[1])));
  await sleep(350);
}
const key = async (k) => { if (k !== 'KEYCODE_HOME') guard(k); adb('shell', 'input', 'keyevent', k); await sleep(600); };
const screen = () => c.ev("document.querySelector('.screen.on') && document.querySelector('.screen.on').id");
async function expect(cond, what) { if (!(await c.ev(`!!(${cond})`))) throw new Error('expected ' + what); }
function logcatProblems() {
  const crash = adb('logcat', '-d', '-b', 'crash').trim();
  const main = adb('logcat', '-d', '-b', 'main,system', '-v', 'brief');
  const bad = main.split('\n').filter((l) => /ANR in com\.raghava|FATAL EXCEPTION|Renderer process (crashed|gone|was killed)|onRenderProcessGone|lowmemorykiller.*raghava|Kill.*com\.raghava|AndroidRuntime: Process: com\.raghava|chromium.*FATAL|SIG(SEGV|ABRT)/i.test(l));
  return { crash: crash.split('\n').filter((l) => l && !/^--------- beginning/.test(l)).slice(0, 20), bad: bad.slice(0, 20) };
}

async function coldStart(fresh) {
  if (fresh) sh(`pm clear ${PKG}`); else sh(`am force-stop ${PKG}`);
  await sleep(800);
  const t0 = Date.now();
  const am = adb('shell', 'am', 'start', '-W', '-n', ACT);
  const total = +(am.match(/TotalTime: (\d+)/) || [0, 0])[1];
  await attach(30000);
  // interactive: the launch loader has gone and the first screen (sign-in or Home) is on and taking taps
  const target = fresh ? "document.querySelector('#signin.on') && !document.querySelector('.ml')" : "document.querySelector('#home.on') && !document.querySelector('.ml')";
  await waitFor(target, 20000, 'first screen');
  const tti = Date.now() - t0;
  return { activityMs: total, interactiveMs: tti };
}

async function loop(n) {
  const R = { loop: n, steps: [] };
  const step = async (name, f) => { const t0 = Date.now(); try { const v = await f(); R.steps.push({ name, ok: true, ms: Date.now() - t0, v }); note(`  ok   ${name}${v ? ' ' + JSON.stringify(v) : ''}`); }
    catch (e) { R.steps.push({ name, ok: false, err: String(e.message || e).slice(0, 300) }); note(`  FAIL ${name}: ${e.message}`); try { if (!c) await attach(15000); } catch (e2) {} } };
  adb('logcat', '-c'); adb('logcat', '-b', 'crash', '-c'); consoleErrors = [];
  note(`loop ${n}`);
  await step('first open (fresh install state): loader -> sign-in', async () => coldStart(true));
  await step('sign in: number, continue, passkey, welcome -> Home', async () => {
    await tap('#siNum'); text('9876543210'); await sleep(500);
    await expect("!document.getElementById('siGo').classList.contains('off')", 'Continue enabled');
    await tap('#siGo'); await waitFor("document.querySelectorAll('.si-stage')[1].classList.contains('on')", 3000, 'found your home');
    await tap(".si-stage.on .btn.primary"); await waitFor("document.querySelector('#home.on')", 8000, 'Home');
    await waitFor("document.getElementById('sheetWrap').classList.contains('on')", 5000, 'manager intro sheet');
    await tap('.sheet .btn.secondary'); await waitFor("!document.getElementById('sheetWrap').classList.contains('on')", 2000, 'intro closed');
  });
  await step('guest arrives by itself (~4.5 s) and radiates on Home', async () => {
    const ms = await waitFor("D().guest && D().guest.status==='waiting' && !document.getElementById('homeNow').classList.contains('gone')", 9000, 'guest row');
    await expect("getComputedStyle(document.getElementById('homeNow'),'::after').animationName==='radiate' || getComputedStyle(document.getElementById('homeNow')).animationName==='radiate'", 'radiating');
    return { arrivedAfterMs: ms };
  });
  const approve = n % 2 === 1;
  await step(`Access: ${approve ? 'Approve' : 'Decline'} the guest`, async () => {
    await tap('#homeNow'); await waitFor("document.querySelector('#access.on')", 3000, 'Access');
    await tap(approve ? '#accessBody .g-btns .btn.secondary' : '#accessBody .g-btns .btn.primary');
    await waitFor(`D().guest.status==='${approve ? 'approved' : 'declined'}'`, 2000, 'decision');
  });
  await step('back button: Access -> Home', async () => { await key('KEYCODE_BACK'); await waitFor("document.querySelector('#home.on')", 2000, 'Home'); });
  await step('Concierge: suggestion chip + typed message, both answered', async () => {
    await tap('.tab[data-t=concierge]'); await waitFor("document.querySelector('#concierge.on') && document.querySelector('#sugg .chip')", 3000, 'chips');
    const n0 = await c.ev('D().chat.length'); await tap('#sugg .chip');
    await waitFor(`D().chat.length >= ${n0 + 2}`, 4000, 'reply to chip');
    await tap('#draft'); text('Car%swash%stomorrow%smorning'); await sleep(400); await tap('.composer .send');
    await waitFor("D().chat.some((m)=>m.from==='sys' && /Car wash/.test(m.title))", 4000, 'car wash confirmed');
    guard('escape'); adb('shell', 'input', 'keyevent', 'KEYCODE_ESCAPE'); await sleep(300);
  });
  await step('back button: Concierge -> Home', async () => { await key('KEYCODE_BACK'); if (await screen() !== 'home') await key('KEYCODE_BACK'); await waitFor("document.querySelector('#home.on')", 2000, 'Home'); });
  await step('My Residence: first open, 3D ready', async () => {
    await tap('.tab[data-t=more]'); await waitFor("document.querySelector('#more.on')", 2000, 'More');
    await tap("#moreHome .tile"); await waitFor("document.querySelector('#residence.on')", 2000, 'Residence');
    const ms = await waitFor("document.querySelector('#rHero.ready')", 180000, '3D ready'); return { readyMs: ms };
  });
  await step('walk-through full screen, back button collapses it', async () => {
    await tap('.r-top .circle.lit'); await waitFor("document.getElementById('rHero').classList.contains('full')", 2000, 'full');
    await sleep(1500); await key('KEYCODE_BACK'); await waitFor("!document.getElementById('rHero').classList.contains('full')", 2000, 'collapsed');
  });
  await step('report from 3D: fitting tapped in the viewer -> report sheet -> send', async () => {
    await tap('.r-top .circle.lit'); await waitFor("document.getElementById('rHero').classList.contains('full')", 2000, 'full');
    await c.ev("(()=>{ const w=document.querySelector('#rHero iframe').contentWindow; w.parent.postMessage({ type:'mav-report', fixture:{ id:'pendant', name:'Dining pendant', room:'Dining', issues:['Not switching on','Flickering'] } }, '*'); return 1; })()");
    await waitFor("document.getElementById('sheetWrap').classList.contains('on') && document.getElementById('repIssue')", 3000, 'report sheet');
    await expect("!document.getElementById('rHero').classList.contains('full')", '3D collapsed behind the sheet');
    await tap('#sheet .btn.primary'); await waitFor("D().tickets.length && D().tickets[0].status==='raised'", 2000, 'ticket raised');
  });
  await step('ticket: assigned -> on the way -> arrived -> fixed -> confirmed -> rated', async () => {
    for (const s of ['assigned', 'on_way', 'arrived', 'done']) { await c.ev(`stepTicket('${s}');1`); await sleep(250); }
    await tap("(()=>[...document.querySelectorAll('#requests .btn.primary')].find((b)=>/fixed/i.test(b.textContent)))()", 'Yes, it is fixed');
    await waitFor("D().tickets[0].confirmed===true", 2000, 'confirmed');
    await tap("(()=>document.querySelectorAll('#requests .stars .ic')[3])()", '4th star'); await waitFor("D().tickets[0].status==='rated' && D().tickets[0].stars===4", 2000, 'rated');
  });
  await step('back button: open sheet closes first, then a screen back', async () => {
    await c.ev("reportSheet('pendant');1"); await waitFor("document.getElementById('sheetWrap').classList.contains('on')", 2000, 'sheet');
    await key('KEYCODE_BACK'); await waitFor("!document.getElementById('sheetWrap').classList.contains('on')", 2000, 'sheet closed');
    await expect("document.querySelector('#residence.on')", 'still on Residence');
  });
  await step('Promise Ledger: open a promise, raise a query, it is answered', async () => {
    await tap("(()=>[...document.querySelectorAll('.r-acts .click')].find((e)=>/Ledger/.test(e.textContent)))()", 'Promise Ledger');
    await waitFor("document.querySelector('#passport.on')", 2000, 'Ledger'); await tap('#ledgerBody .glass.row.click');
    await waitFor("document.querySelector('#promise.on')", 2000, 'Promise'); await tap("#promiseBody .btn.secondary");
    await waitFor("document.getElementById('qText')", 2000, 'query sheet'); await tap('#qText'); text('Is%sthe%sstudy%sunit%scovered'); await sleep(400);
    await expect("!document.getElementById('qGo').classList.contains('off')", 'send enabled'); await tap('#qGo');
    await waitFor("D().queries.length && D().queries[0].status==='open'", 2000, 'query open'); await c.ev('answerQuery();1');
    await waitFor("D().queries[0].status==='answered'", 2000, 'answered');
  });
  await step('back button walks the stack back to the tab root', async () => {
    for (let i = 0; i < 6 && (await screen()) !== 'home'; i++) await key('KEYCODE_BACK');
    await waitFor("document.querySelector('#home.on')", 2000, 'Home');
  });
  await step('switch to Wave and back to IRIS (Profile)', async () => {
    await tap('#home .mono.click'); await waitFor("document.querySelector('#profile.on')", 2000, 'Profile');
    await tap("(()=>[...document.querySelectorAll('#profileBody .glass.row.click')].find((e)=>/Wave/.test(e.textContent)))()", 'Wave row');
    await waitFor("S.world==='wave' && document.querySelector('#wavehome.on')", 3000, 'Wave home');
    if (await c.ev("document.getElementById('sheetWrap').classList.contains('on')")) await tap('.sheet .btn.secondary');
    await sleep(800); await tap('#waveBody .mono.click'); await waitFor("document.querySelector('#profile.on')", 2000, 'Profile');
    await tap("(()=>[...document.querySelectorAll('#profileBody .glass.row.click')].find((e)=>/IRIS/.test(e.textContent)))()", 'IRIS row');
    await waitFor("S.world==='iris' && document.querySelector('#home.on')", 3000, 'IRIS home');
    if (await c.ev("document.getElementById('sheetWrap').classList.contains('on')")) await tap('.sheet .btn.secondary');
  });
  await step('background (Home key) and back: same page, same state', async () => {
    const before = await c.ev('performance.timeOrigin + "|" + D().tickets.length');
    await key('KEYCODE_HOME'); await sleep(2500);
    adb('shell', 'am', 'start', '-n', ACT); await sleep(1500);
    if (!c) await attach(15000);
    const after = await c.ev('performance.timeOrigin + "|" + D().tickets.length');
    if (before !== after) throw new Error(`page reloaded or state lost (${before} -> ${after})`);
    await waitFor("document.querySelector('.screen.on')", 2000, 'a screen');
  });
  await step('back button on Home leaves the app', async () => {
    await c.ev("tab('home');1"); await sleep(300); await key('KEYCODE_BACK'); await sleep(800);
    const top = sh('dumpsys activity activities').match(/topResumedActivity=.*\n?/)?.[0] || sh('dumpsys window').match(/mCurrentFocus=.*/)?.[0] || '';
    if (/com\.raghava\.mav/.test(top)) throw new Error('still in front: ' + top.trim());
  });
  await step('cold restart: signed in, straight to Home', async () => coldStart(false));
  await step('3D after restart (warm shader cache): ready time', async () => {
    await c.ev("tab('more');go('residence');1"); const ms = await waitFor("document.querySelector('#rHero.ready')", 180000, '3D ready'); await c.ev("tab('home');1"); return { readyMs: ms };
  });
  const lc = logcatProblems();
  R.logcat = lc; R.consoleErrors = consoleErrors.slice(0, 30);
  note(`  logcat crash lines: ${lc.crash.length}, ANR/renderer/fatal lines: ${lc.bad.length}, page errors: ${consoleErrors.length}`);
  lc.crash.concat(lc.bad).slice(0, 10).forEach((l) => note('    ' + l));
  consoleErrors.slice(0, 10).forEach((l) => note('    ' + l));
  return R;
}

(async () => {
  if (MODE === 'coldstart') {
    // N cold starts of a signed-in app: Android's launch time (am start -W TotalTime) and until Home is on screen and the loader gone
    const runs = [];
    for (let i = 0; i < LOOPS; i++) { const r = await coldStart(false); runs.push(r); note('cold start', JSON.stringify(r)); try { c && c.close(); } catch (e) {} c = null; await sleep(1500); }
    const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[runs.length >> 1];
    note('median', JSON.stringify({ activityMs: med('activityMs'), interactiveMs: med('interactiveMs') }));
    writeFileSync(join(HERE, `coldstart_${process.argv[4] || 'run'}.json`), JSON.stringify(runs));
    process.exit(0);
  }
  const out = [];
  for (let i = 1; i <= LOOPS; i++) {
    out.push(await loop(i));
    writeFileSync(join(HERE, 'flows.json'), JSON.stringify(out, null, 1));
  }
  const fails = out.flatMap((r) => r.steps.filter((s) => !s.ok).map((s) => `loop ${r.loop}: ${s.name}: ${s.err}`));
  note(`DONE: ${out.length} loops, ${out.reduce((a, r) => a + r.steps.length, 0)} steps, ${fails.length} failed`);
  fails.forEach((f) => note('  ' + f));
  writeFileSync(join(HERE, 'flows.log'), log.join('\n'));
  try { c && c.close(); } catch (e) {}
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
