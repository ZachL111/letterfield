// Take screenshots of the game in a headless browser.
// usage: node tools/shot.mjs <shots.json | inline JSON> [outDir]
// Each shot: { name, w=412, h=915, scale=2, mobile=true, prefs?: {...}, js?: "code run after load", wait=600, after?: "code", afterWait=400 }
// While the real photographs are missing, a stand-in credits file and flat images are served.
import puppeteer from 'puppeteer-core';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = process.argv[2];
const shots = JSON.parse(fs.existsSync(arg) ? fs.readFileSync(arg, 'utf8') : arg);
const outDir = process.argv[3] || path.join(root, 'shots');
fs.mkdirSync(outDir, { recursive: true });

const port = 8900 + Math.floor(Math.random() * 400);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await puppeteer.launch({
  executablePath: path.join(os.homedir(), '.local/opt/chrome-headless-shell/chrome-headless-shell'),
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const stub = fs.readFileSync(path.join(root, 'tools/dev/credits-stub.json'));
const realCredits = fs.existsSync(path.join(root, 'assets/photos/credits.json'));

try {
  for (const s of shots) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.setViewport({ width: s.w || 412, height: s.h || 915, deviceScaleFactor: s.scale || 2, isMobile: s.mobile !== false, hasTouch: s.mobile !== false });
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const u = req.url();
      if (!realCredits && u.endsWith('assets/photos/credits.json')) return req.respond({ status: 200, contentType: 'application/json', body: stub });
      if (!realCredits && /assets\/photos\/.*\.jpg$/.test(u)) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc2e0"/><stop offset=".55" stop-color="#e9d8a6"/><stop offset=".56" stop-color="#7d9a4a"/><stop offset="1" stop-color="#3f5a26"/></linearGradient></defs><rect width="1600" height="1200" fill="url(#g)"/></svg>`;
        return req.respond({ status: 200, contentType: 'image/svg+xml', body: svg });
      }
      req.continue();
    });
    await page.evaluateOnNewDocument((prefs) => {
      localStorage.clear();
      if (prefs) localStorage.setItem('letterfield.v2', JSON.stringify(prefs));
    }, s.prefs || null);
    await page.goto(`http://127.0.0.1:${port}/${s.query || ''}`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => window.__letterfield && document.querySelector('.screen'));
    await page.evaluate(() => document.fonts.ready);
    if (s.js) await page.evaluate(s.js);
    await new Promise((r) => setTimeout(r, s.wait ?? 700));
    if (s.after) {
      await page.evaluate(s.after);
      await new Promise((r) => setTimeout(r, s.afterWait ?? 500));
    }
    const file = path.join(outDir, `${s.name}.png`);
    await page.screenshot({ path: file });
    console.log(file + (errors.length ? `  ERRORS: ${errors.join(' | ')}` : ''));
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
