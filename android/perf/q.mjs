// one-off: evaluate an expression in the app page on the phone
import { execFileSync } from 'node:child_process'; import { join } from 'node:path';
const ADB = join(process.env.LOCALAPPDATA, 'Android/Sdk/platform-tools/adb.exe'); const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8' });
const pid = adb('shell', 'pidof com.raghava.mav').trim(); adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) { console.log(JSON.stringify(d.result.result.value ?? d.result, null, process.argv[3] ? 1 : 0)); ws.close(); process.exit(0); } };
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], awaitPromise: true, returnByValue: true } }));
