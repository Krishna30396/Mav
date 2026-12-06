// Minimal Chrome DevTools Protocol driver for the lightmap-bake pilot (no npm deps; Node >= 22).
// Launches its own headless Chrome (real GPU, ANGLE/D3D11), opens a page, waits for window.__mavReady.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9333, width = 1600, height = 900, headless = true } = {}) {
  const prof = join(tmpdir(), `mavbake_${port}`);
  mkdirSync(prof, { recursive: true });
  const args = [`--remote-debugging-port=${port}`, '--remote-allow-origins=*', `--user-data-dir=${prof}`,
    `--window-size=${width},${height}`, '--force-device-scale-factor=1', '--hide-scrollbars', '--ignore-gpu-blocklist',
    '--enable-gpu-rasterization', '--use-angle=d3d11', '--disable-gpu-watchdog', '--disable-features=CalculateNativeWinOcclusion', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--no-first-run', '--no-default-browser-check', 'about:blank'];
  if (headless) args.unshift('--headless=new');
  const proc = spawn(CHROME, args, { stdio: 'ignore', detached: false });
  let ws;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const pg = list.find((t) => t.type === 'page');
      if (pg) { ws = pg.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(500);
  }
  if (!ws) throw new Error('chrome did not start');
  const sock = new WebSocket(ws);
  await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
  let id = 0; const pending = new Map(); const logs = [];
  sock.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
    else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + JSON.stringify(m.params.exceptionDetails).slice(0, 400));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); sock.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const evaluate = async (expr, timeout = 600000) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout });
    if (r.exceptionDetails) throw new Error('page: ' + (r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)).slice(0, 2000));
    return r.result.value;
  };
  async function open(url, readyTimeout = 300000) {
    await send('Page.navigate', { url });
    const t0 = Date.now();
    while (Date.now() - t0 < readyTimeout) {
      await sleep(1000);
      try { if (await evaluate('!!(window.__mavReady && window.__mav)')) return Date.now() - t0; } catch {}
    }
    throw new Error('viewer not ready: ' + logs.slice(-10).join('\n'));
  }
  const close = async () => { try { await send('Browser.close'); } catch {} try { proc.kill(); } catch {} };
  return { send, evaluate, open, close, logs };
}
