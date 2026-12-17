// Screenshots in WebKit (the engine inside Safari) at iPad and iPhone sizes.
// usage: node tools/shot-webkit.mjs <outDir> [deviceFilter]
// Each device gets the same set of screens; file names are <device>__<screen>.png.
import { webkit, devices } from 'playwright-core';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = process.argv[2] || path.join(root, 'shots/webkit');
const filter = process.argv[3] ? new RegExp(process.argv[3], 'i') : null;
fs.mkdirSync(outDir, { recursive: true });

const custom = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: devices['iPad Pro 11'].userAgent });
const DEVICES = {
  'ipad-10-portrait-app': custom(820, 1180),
  'ipad-10-portrait-safari': custom(820, 1106),
  'ipad-10-landscape-safari': custom(1180, 746),
  'ipad-gen7-portrait': devices['iPad (gen 7)'],
  'ipad-gen7-landscape': devices['iPad (gen 7) landscape'],
  'ipad-mini-portrait': devices['iPad Mini'],
  'ipad-mini-landscape': devices['iPad Mini landscape'],
  'ipad-pro11-portrait': devices['iPad Pro 11'],
  'ipad-pro11-landscape': devices['iPad Pro 11 landscape'],
  'ipad-gen11-portrait': devices['iPad (gen 11)'],
  'ipad-gen11-landscape': devices['iPad (gen 11) landscape'],
  'iphone-15': devices['iPhone 15'],
  'iphone-15-promax': devices['iPhone 15 Pro Max'],
  'iphone-se3': devices['iPhone SE (3rd gen)'],
  'iphone-15-landscape': devices['iPhone 15 landscape'],
};
const SCREENS = [
  { name: 'home', prefs: { helped: true, done: 36 } },
  { name: 'help', js: '__letterfield.startLevel(1)', wait: 900 },
  { name: 'level1', prefs: { helped: true }, js: '__letterfield.startLevel(1)' },
  { name: 'late-swipe', prefs: { helped: true, done: 420 }, js: "__letterfield.startLevel(421); const L=__letterfield.game.level; __letterfield.swipe(L.answers[0]); __letterfield.swipe(L.answers[4]); setTimeout(()=>__letterfield.hold(L.answers[L.answers.length-1].slice(0,4)),700)", wait: 1300 },
  { name: 'solved', prefs: { helped: true, done: 12 }, js: '__letterfield.startLevel(13); const L=__letterfield.game.level; for (const w of [...L.answers]) __letterfield.swipe(w);', wait: 2600 },
  { name: 'fields', prefs: { helped: true, done: 130 }, js: '__letterfield.showFields()', wait: 900 },
  { name: 'menu', prefs: { helped: true, done: 60 }, js: '__letterfield.startLevel(61); __letterfield.showMenu()' },
];

const port = 9100 + Math.floor(Math.random() * 300);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await webkit.launch();
try {
  for (const [dname, dev] of Object.entries(DEVICES)) {
    if (filter && !filter.test(dname)) continue;
    for (const s of SCREENS) {
      const context = await browser.newContext({ ...dev });
      // always silent: these runs must not play sounds on the computer's speakers
      await context.addInitScript((prefs) => {
        localStorage.clear();
        localStorage.setItem('letterfield.v2', JSON.stringify({ ...prefs, sound: false }));
      }, s.prefs || {});
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__letterfield && document.querySelector('.screen'));
      await page.evaluate(() => document.fonts.ready);
      if (s.js) await page.evaluate(s.js);
      await page.waitForTimeout(s.wait ?? 700);
      // flag anything that spills off the screen
      const spill = await page.evaluate(() => {
        const W = innerWidth, H = innerHeight, bad = [];
        for (const sel of ['.bar', '.board .row', '.stick', '.tray', '.tools .tool', '.home-actions', '.logo', '.sheet']) {
          document.querySelectorAll(sel).forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`${sel} ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
          });
        }
        // rows overlapping the header or the word strip
        const bar = document.querySelector('.bar')?.getBoundingClientRect();
        const stick = document.querySelector('.stick')?.getBoundingClientRect();
        const rows = [...document.querySelectorAll('.board .row')].map((r) => r.getBoundingClientRect());
        if (bar && rows.length && rows[0].top < bar.bottom - 2) bad.push('rows under the header');
        const wide = document.querySelector('.screen.wide');
        if (stick && rows.length && !wide && rows[rows.length - 1].bottom > stick.top + 2) bad.push('rows over the word strip');
        return bad;
      });
      const file = path.join(outDir, `${dname}__${s.name}.png`);
      await page.screenshot({ path: file });
      console.log(`${dname}__${s.name}${errors.length ? '  ERRORS: ' + errors.join(' | ') : ''}${spill.length ? '  SPILL: ' + spill.join('; ') : ''}`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.kill();
}
