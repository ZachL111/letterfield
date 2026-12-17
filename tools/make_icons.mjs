// Draw the app icons (home screen, browser tab) in a headless browser.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import os from 'os';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const font = fs.readFileSync(path.join(root, 'assets/fonts/zilla-slab-latin-700-normal.woff2')).toString('base64');
const html = (size, pad) => `<!DOCTYPE html><html><head><style>
@font-face { font-family: Z; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 700; }
html, body { margin: 0; width: ${size}px; height: ${size}px; overflow: hidden; }
body { display: grid; place-items: center;
  background: radial-gradient(120% 90% at 50% 0%, #6f8f3e 0%, #3e5e26 55%, #24391a 100%); }
.t { --s: ${size * (1 - pad * 2)}px; width: var(--s); height: var(--s); border-radius: calc(var(--s) * .2);
  background: linear-gradient(180deg, #fcf7ee, #ecdcbf);
  box-shadow: 0 calc(var(--s) * .05) 0 #c4a77a, 0 calc(var(--s) * .09) calc(var(--s) * .12) rgba(0,0,0,.35);
  display: grid; place-items: center; position: relative; margin-top: calc(var(--s) * -.04);
  font: 700 calc(var(--s) * .66)/1 Z, serif; color: #2a231f; padding-bottom: calc(var(--s) * .14); box-sizing: border-box; }
.p { position: absolute; left: 0; right: 0; bottom: calc(var(--s) * .12); display: flex; justify-content: center; gap: calc(var(--s) * .07); }
.p i { width: calc(var(--s) * .095); height: calc(var(--s) * .095); border-radius: 50%; background: #2a231f; opacity: .85; }
.p i.h { background: transparent; box-shadow: inset 0 0 0 calc(var(--s) * .018) rgba(42,35,31,.55); }
</style></head><body><div class="t">L<div class="p"><i></i><i></i><i class="h"></i></div></div></body></html>`;

const browser = await puppeteer.launch({ executablePath: path.join(os.homedir(), '.local/opt/chrome-headless-shell/chrome-headless-shell'), headless: true });
const page = await browser.newPage();
const jobs = [
  ['icon-512.png', 512, 0.17],
  ['icon-192.png', 192, 0.17],
  ['icon-maskable-512.png', 512, 0.25],
  ['apple-touch-icon.png', 180, 0.17],
];
for (const [name, size, pad] of jobs) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(html(size, pad));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(root, 'assets/icons', name) });
  console.log(name);
}
await browser.close();
