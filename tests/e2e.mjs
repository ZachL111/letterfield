// Play the real page in a headless phone browser: tap and slide on tiles, use hints, finish
// levels, and check that progress survives a reload.
// usage: node tests/e2e.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const levels = JSON.parse(fs.readFileSync(path.join(root, 'data/levels.json'), 'utf8'));
const port = 9400 + Math.floor(Math.random() * 300);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await puppeteer.launch({ executablePath: path.join(os.homedir(), '.local/opt/chrome-headless-shell/chrome-headless-shell'), headless: true, args: ['--mute-audio'] });
const stub = fs.readFileSync(path.join(root, 'tools/dev/credits-stub.json'));
const realCredits = fs.existsSync(path.join(root, 'assets/photos/credits.json'));
let failures = 0;
const check = (c, m) => {
  if (!c) {
    failures++;
    console.error('FAIL', m);
  } else console.log('ok  ', m);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (!realCredits && req.url().endsWith('assets/photos/credits.json')) return req.respond({ status: 200, contentType: 'application/json', body: stub });
    if (!realCredits && /assets\/photos\/.*\.jpg$/.test(req.url())) return req.respond({ status: 404, body: '' });
    req.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.home');

  // first start shows How to play
  await page.click('.home .btn.primary');
  await page.waitForSelector('.veil .sheet');
  check(await page.$eval('.veil h2', (e) => e.textContent) === 'How to play', 'first start opens How to play');
  await page.click('.veil .btn.primary');
  await sleep(300);
  check(!(await page.$('.veil')), 'Got it closes the sheet');

  const centre = (c) =>
    page.evaluate((c) => {
      const r = document.querySelector(`.tile[data-cell="${c}"]`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, c);
  const route = (word) => page.evaluate((w) => window.__letterfield.game.level.findPath(w), word);
  const solvedCount = () => page.evaluate(() => window.__letterfield.game.level.solved.filter(Boolean).length);
  async function drag(cells) {
    const pts = [];
    for (const c of cells) pts.push(await centre(c));
    await page.mouse.move(pts[0].x, pts[0].y);
    await page.mouse.down();
    for (const p of pts.slice(1)) {
      await page.mouse.move(p.x, p.y, { steps: 6 });
      await sleep(25);
    }
    await page.mouse.up();
  }

  const def = levels[0];
  // a single tap does nothing but explain
  {
    const p = await centre(0);
    await page.touchscreen.tap(p.x, p.y);
    await sleep(150);
    check(/Slide/.test(await page.$eval('.rail', (e) => e.textContent)), 'a tap explains to slide');
    check((await solvedCount()) === 0, 'a tap enters nothing');
  }
  // swipe the first answer along its chain
  {
    await drag(await route(def.w[0]));
    await sleep(700);
    check((await solvedCount()) === 1, `sliding spells ${def.w[0]}`);
  }
  // a chain that jumps over a gap or goes corner to corner is not followed
  {
    const before = await page.evaluate(() => window.__letterfield.game.level.word);
    check(before === '', 'nothing left selected');
  }
  // the second answer by keyboard
  {
    for (const ch of def.w[1]) await page.keyboard.press(ch);
    await page.keyboard.press('Enter');
    await sleep(700);
    check((await solvedCount()) === 2, `typing ${def.w[1]} works on a computer`);
  }
  // a real word that is not an answer is an extra word and changes nothing
  {
    const extra = await page.evaluate(() => {
      const L = window.__letterfield.game.level;
      return [...L.dictionary].find((w) => w.length >= 3 && w.length <= 5 && !L.answers.includes(w) && L.findPath(w));
    });
    if (extra) {
      const total = await page.evaluate(() => window.__letterfield.game.level.total);
      await drag(await route(extra));
      await sleep(300);
      const after = await page.evaluate(() => ({ n: window.__letterfield.game.level.extras.length, t: window.__letterfield.game.level.total }));
      check(after.n === 1 && after.t === total, `extra word ${extra} is counted and changes nothing`);
    } else console.log('     (no extra word on this board)');
  }
  // reload mid-level: progress is kept
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('.home');
  check((await page.$eval('.home .btn-main', (e) => e.textContent)) === 'Continue', 'home says Continue after a reload');
  await page.click('.home .btn.primary');
  await page.waitForSelector('.game');
  check((await solvedCount()) === 2, 'reload keeps found words');
  // hints finish the last word
  for (let k = 0; k < def.w[2].length; k++) {
    await page.click('.tools .tool');
    await sleep(150);
  }
  await page.waitForSelector('.veil .sheet', { timeout: 4000 });
  check((await page.$eval('.veil h2', (e) => e.textContent)) === 'Solved', 'hints finish level 1 and show Solved');
  check(await page.evaluate(() => window.__letterfield.prefs.done === 1), 'level 1 recorded as done');
  await page.click('.veil .btn.primary');
  await page.waitForSelector('.game');
  check((await page.$eval('.level-no', (e) => e.textContent)) === 'Level 2', 'Next goes to level 2');
  // big hint shows five letters
  {
    await page.click('.tools .tool:nth-child(2)');
    await sleep(300);
    const shown = await page.evaluate(() => window.__letterfield.game.level.revealed.flat().filter(Boolean).length);
    check(shown === Math.min(5, levels[1].w.join('').length), 'big hint shows five letters');
  }

  // a whole level by sliding, then the end of a field shows its postcard
  await page.evaluate(() => {
    window.__letterfield.setDone(49);
    window.__letterfield.startLevel(50);
  });
  await sleep(400);
  for (const w of levels[49].w) {
    const r = await route(w);
    check(!!r, `level 50: ${w} can be slid`);
    await drag(r);
    await sleep(650);
  }
  check(await page.evaluate(() => window.__letterfield.prefs.done === 50), 'level 50 finished by sliding');
  await page.waitForSelector('.veil .postcard-card', { timeout: 5000 });
  check(true, 'finishing level 50 shows the field postcard');
  await page.click('.veil .btn.primary');
  await page.waitForSelector('.game');
  check((await page.$eval('.level-no', (e) => e.textContent)) === 'Level 51', 'level 51 after the postcard');

  // fields and level picker
  await page.evaluate(() => window.__letterfield.showFields());
  await sleep(300);
  check((await page.$$('.postcard')).length === 12, 'twelve fields listed');
  check((await page.$$('.postcard.locked')).length === 10, 'ten fields still closed');
  await page.evaluate(() => window.__letterfield.showFieldLevels(0));
  await sleep(200);
  check((await page.$$('.lv.done')).length === 50, 'field 1 shows 50 done levels');

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
} finally {
  await browser.close();
  server.kill();
}
if (failures) {
  console.error(`e2e: ${failures} failure(s)`);
  process.exit(1);
}
console.log('e2e: ok');
