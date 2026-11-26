// Live play test for SkyRing Rally: drives the real game in headless Chrome
// over CDP — loads it with no staged scene, presses Enter, holds throttle and
// pitch, and checks the game actually flies: no page errors, no request
// leaves localhost, the status line reports play, speed and altitude rise.
// Run: node play-test.mjs (with `node serve.ts --port 8123` running).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const SHELL = join(
  homedir(),
  '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
);
const PORT = 9223;
const GAME_URL = 'http://127.0.0.1:8123/';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const out = await fn();
    if (out) return out;
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${label}`);
}

const browser = spawn(SHELL, [
  '--headless', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${PORT}`, '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

try {
  await waitFor(async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      return res.ok;
    } catch { return false; }
  }, 15000, 'devtools endpoint');

  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let nextId = 1;
  const pending = new Map();
  const errors = [];
  const requests = [];
  let loaded = false;
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description ?? ''));
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push(msg.params.entry.text);
    }
    if (msg.method === 'Network.requestWillBeSent') {
      requests.push(msg.params.request.url);
    }
    if (msg.method === 'Page.loadEventFired') loaded = true;
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = nextId;
    nextId += 1;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (res.result?.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(res.result.exceptionDetails));
    return res.result?.result?.value;
  };
  const key = async (type, code, k, vk) => send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: vk });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');
  await send('Page.navigate', { url: GAME_URL });
  await waitFor(async () => loaded, 15000, 'page load');
  await sleep(1500);

  const status0 = await evaluate(`document.getElementById('status').textContent`);
  check('game loads on the title screen', status0.includes('title'), status0);
  check('no page errors on load', errors.length === 0, errors.join(' | '));

  // Start the sortie and fly: Enter, then hold W (throttle) and ArrowUp (pitch).
  await key('keyDown', 'Enter', 'Enter', 13);
  await key('keyUp', 'Enter', 'Enter', 13);
  await key('keyDown', 'KeyW', 'w', 87);
  await key('keyDown', 'ArrowUp', 'ArrowUp', 38);
  await sleep(5000);
  await key('keyUp', 'ArrowUp', 'ArrowUp', 38);
  await key('keyUp', 'KeyW', 'w', 87);
  const status1 = await evaluate(`document.getElementById('status').textContent`);
  const speed = Number(/speed (\d+) knots/.exec(status1)?.[1] ?? 0);
  const alt = Number(/altitude ([\d.]+) feet/.exec(status1)?.[1] ?? 0);
  check('Enter starts the sortie', status1.includes('play'), status1);
  check('throttle builds speed', speed > 30, `${speed} kt`);
  check('pitch climbs', alt > 100, `${alt} ft`);
  check('no page errors while flying', errors.length === 0, errors.join(' | '));

  const resources = await evaluate(`performance.getEntriesByType('resource').map(r => r.name)`);
  const external = [...requests, ...resources].filter((u) => !u.startsWith('http://127.0.0.1:8123') && !u.startsWith('data:') && !u.startsWith('about:'));
  check('zero network requests off localhost', external.length === 0, external.join(', '));
  check('game loads only its own files', resources.length > 0 && resources.every((u) => u.startsWith('http://127.0.0.1:8123/')), resources.join(', '));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync('/tmp/skyring-playtest.png', Buffer.from(shot.result.data, 'base64'));
  console.log('live screenshot saved to /tmp/skyring-playtest.png');

  // Restart with R and confirm the sortie resets.
  await key('keyDown', 'KeyR', 'r', 82);
  await key('keyUp', 'KeyR', 'r', 82);
  await sleep(500);
  const status2 = await evaluate(`document.getElementById('status').textContent`);
  check('R restarts the sortie', status2.includes('play') && /score 0/.test(status2), status2);

  ws.close();
} finally {
  browser.kill('SIGKILL');
}

console.log(failures === 0 ? 'ALL PLAY TESTS PASSED' : `${failures} PLAY TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
