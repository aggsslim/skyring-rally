// Take the four SkyRing Rally screenshots: serve game/ on :8123, capture each
// staged scene (?shot=) at 1280x720 with the headless shell, and save it as a
// JPEG in screenshots/ (each under the 256 KiB cap). Run: node take-shots.mjs
// (with `node serve.ts --port 8123` running in another shell).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const SHELL = join(
  homedir(),
  '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
);
const SHOTS = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));

const outDir = new URL('./screenshots/', import.meta.url).pathname;
const tmpDir = '/tmp/skyring-shots';
mkdirSync(tmpDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

for (const { name, query } of SHOTS) {
  const png = join(tmpDir, name.replace('.jpg', '.png'));
  const url = `http://127.0.0.1:8123/${query}`;
  console.log('capturing', url);
  execFileSync(
    SHELL,
    ['--headless', '--disable-gpu', '--no-sandbox', '--window-size=1280,720', `--screenshot=${png}`, '--virtual-time-budget=5000', url],
    { stdio: 'pipe' },
  );
  const jpg = join(outDir, name);
  execFileSync('python3', ['-c',
    `from PIL import Image; im = Image.open(${JSON.stringify(png)}).convert('RGB'); im.save(${JSON.stringify(jpg)}, 'JPEG', quality=88)`,
  ], { stdio: 'inherit' });
  console.log('saved', jpg, existsSync(jpg) ? '' : '(MISSING)');
}
console.log('done');
