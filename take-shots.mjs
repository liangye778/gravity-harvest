// Take Gravity Harvest's screenshots over CDP: for each scene in shots.json, navigate
// to ?shot=…, wait for the game to set window.__shotReady (the staged scene is painted),
// then capture the viewport and save it as a JPEG. Plain --screenshot with
// --virtual-time-budget never paints the canvas on this machine (rAF never fires before
// the shot), so the shot is taken through the debugger instead. Node 22+, no dependencies.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = process.env.REPO ?? process.cwd();
const PORT = Number(process.env.SHOT_PORT ?? 8901);
const CHROME = process.env.CHROME ?? `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const SHOTS = JSON.parse(readFileSync(join(REPO, 'shots.json'), 'utf8'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--remote-debugging-port=${PORT + 400}`, '--window-size=1280,720',
  '--user-data-dir=/tmp/gravity-shots-profile', 'about:blank',
], { stdio: 'ignore' });

let ws;
try {
  let pageUrl = null;
  for (let i = 0; i < 40 && !pageUrl; i += 1) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT + 400}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) pageUrl = page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
  }
  if (!pageUrl) throw new Error('Chrome DevTools did not come up');

  ws = new WebSocket(pageUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    const timer = setTimeout(() => { pending.delete(mid); reject(new Error(`CDP timeout: ${method}`)); }, 20000);
    pending.set(mid, (msg) => { clearTimeout(timer); resolve(msg); });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(`page exception: ${JSON.stringify(r.result.exceptionDetails).slice(0, 300)}`);
    return r.result?.result?.value;
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

  // Convert a captured PNG to JPEG with Python (Pillow): quality 82 keeps each shot
  // well under the 256 KiB cap.
  const { execFileSync } = await import('node:child_process');
  const toJpeg = (pngPath, jpgPath) => {
    execFileSync('python3', ['-c',
      `from PIL import Image; Image.open(${JSON.stringify(pngPath)}).convert("RGB").save(${JSON.stringify(jpgPath)}, quality=82)`,
    ], { stdio: 'ignore' });
  };

  for (const shot of SHOTS) {
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html${shot.query}` });
    let ready = false;
    for (let i = 0; i < 60 && !ready; i += 1) {
      await sleep(500);
      ready = await evalJs('!!window.__shotReady');
    }
    if (!ready) throw new Error(`${shot.name}: __shotReady never set`);
    const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown');
    if (errors.length > 0) throw new Error(`${shot.name}: page exceptions: ${JSON.stringify(errors).slice(0, 400)}`);
    const cap = await send('Page.captureScreenshot', { format: 'png' });
    if (!cap.result?.data) throw new Error(`${shot.name}: no screenshot data`);
    const pngPath = `/tmp/gravity-${shot.name}.png`;
    const jpgPath = join(REPO, 'screenshots', shot.name);
    writeFileSync(pngPath, Buffer.from(cap.result.data, 'base64'));
    toJpeg(pngPath, jpgPath);
    const state = await evalJs(`JSON.stringify({score: window.__gravityHarvest?.world?.state?.score, wave: window.__gravityHarvest?.world?.state?.wave, lives: window.__gravityHarvest?.world?.state?.lives})`);
    console.log(`${shot.name}: ${state}`);
  }
  console.log('done');
} catch (err) {
  console.error('TAKE-SHOTS ERROR:', err.message);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  chrome.kill();
}
