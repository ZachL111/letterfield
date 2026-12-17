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
const browser = await puppeteer.launch({ executablePath: path.join(os.homedir(), '.local/opt/chrome-headless-shell/chrome-headless-shell'), headless: true });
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

  const centre = (id) =>
    page.evaluate((id) => {
      const r = document.querySelector(`.tile[data-id="${id}"]`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, id);
  // choose tiles for a word the way a player would: any tile of each letter with uses available
  const plan = (word) =>
    page.evaluate((word) => {
      const L = window.__letterfield.game.level;
      const held = {};
      return [...word].map((ch) => {
        const t = L.tiles.find((t) => t.letter === ch && L.available(t.id) - (held[t.id] || 0) > 0);
        held[t.id] = (held[t.id] || 0) + 1;
        return t.id;
      });
    }, word);
  const solvedCount = () => page.evaluate(() => window.__letterfield.game.level.solved.filter(Boolean).length);

  // level 1: first word by tapping, second by sliding, third by keyboard
  const def = levels[0];
  {
    const ids = await plan(def.w[0]);
    for (const id of ids) {
      const p = await centre(id);
      await page.touchscreen.tap(p.x, p.y);
      await sleep(60);
    }
    await sleep(150);
    const word = await page.evaluate(() => window.__letterfield.game.level.word);
    if (word) await page.click('.stick .ok'); // the word waits when a longer answer starts with it
    await sleep(700);
    check((await solvedCount()) === 1, `tapping spells ${def.w[0]}`);
  }
  {
    // slide: the same tile twice in a row is not possible by sliding, so use a word that allows it
    const ids = await plan(def.w[1]);
    const distinctRun = ids.every((id, k) => k === 0 || id !== ids[k - 1]);
    if (distinctRun) {
      const pts = [];
      for (const id of ids) pts.push(await centre(id));
      await page.mouse.move(pts[0].x, pts[0].y);
      await page.mouse.down();
      for (const p of pts.slice(1)) {
        await page.mouse.move(p.x, p.y, { steps: 8 });
        await sleep(30);
      }
      await page.mouse.up();
      await sleep(700);
      check((await solvedCount()) === 2, `sliding spells ${def.w[1]}`);
    } else {
      for (const ch of def.w[1]) await page.keyboard.press(ch);
      await page.keyboard.press('Enter');
      await sleep(700);
      check((await solvedCount()) === 2, `keyboard spells ${def.w[1]}`);
    }
  }
  // a real word that is not an answer is an extra word and uses nothing
  {
    const extra = await page.evaluate(() => {
      const L = window.__letterfield.game.level;
      const budget = {};
      L.tiles.forEach((t) => (budget[t.letter] = (budget[t.letter] || 0) + t.left));
      const words = ['set', 'its', 'sit', 'tot', 'lot', 'sol', 'too', 'oat', 'eat', 'tea', 'ate', 'hat', 'the', 'pot', 'top', 'ops'];
      return words.find((w) => !L.answers.includes(w) && [...w].every((c) => (budget[c] || 0) >= [...w].filter((x) => x === c).length));
    });
    if (extra) {
      const left = await page.evaluate(() => window.__letterfield.game.level.lettersLeft);
      for (const ch of extra) await page.keyboard.press(ch);
      await page.keyboard.press('Enter');
      await sleep(300);
      const after = await page.evaluate(() => ({ n: window.__letterfield.game.level.extras.length, left: window.__letterfield.game.level.lettersLeft }));
      check(after.n === 1 && after.left === left, `extra word ${extra} is counted and uses nothing`);
      check(await page.$eval('.extras-btn .count', (e) => e.textContent) === '1', 'star shows 1 extra word');
    }
  }
  // not a word
  {
    const letters = await page.evaluate(() => window.__letterfield.game.level.tiles.filter((t) => t.left > 0).map((t) => t.letter));
    const junk = letters.slice(0, 3).join('');
    const isWord = await page.evaluate((w) => window.__letterfield.game.level.dictionary.has(w) || window.__letterfield.game.level.answers.includes(w), junk);
    if (!isWord && new Set(junk).size === 3) {
      for (const ch of junk) await page.keyboard.press(ch);
      await page.keyboard.press('Enter');
      await sleep(120);
      check(await page.$('.rail.miss'), 'a non-word shakes');
      await sleep(700);
    }
  }
  // reload mid-level: progress is kept
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('.home');
  check((await page.$eval('.home .btn-main', (e) => e.textContent)) === 'Continue', 'home says Continue after a reload');
  await page.click('.home .btn.primary');
  await page.waitForSelector('.game');
  check((await solvedCount()) === 2, 'reload keeps found words');
  // hints finish the last word
  const lastLen = def.w[2].length;
  for (let k = 0; k < lastLen; k++) {
    await page.click('.tools .tool');
    await sleep(120);
  }
  await page.waitForSelector('.veil .sheet', { timeout: 4000 });
  check((await page.$eval('.veil h2', (e) => e.textContent)) === 'Solved', 'hints finish level 1 and show Solved');
  check(await page.evaluate(() => window.__letterfield.prefs.done === 1), 'level 1 recorded as done');
  await page.click('.veil .btn.primary');
  await page.waitForSelector('.game');
  check((await page.$eval('.level-no', (e) => e.textContent)) === 'Level 2', 'Next goes to level 2');

  // shuffle keeps tiles and counts
  const before = await page.evaluate(() => window.__letterfield.game.level.lettersLeft);
  await page.click('.tools .tool:nth-child(2)');
  await sleep(500);
  check((await page.evaluate(() => window.__letterfield.game.level.lettersLeft)) === before, 'shuffle keeps the counts');
  check((await page.$$eval('.tray .tile', (els) => els.length)) === levels[1].t.length, 'shuffle keeps every tile on screen');

  // a whole level by tapping only, then the end of a field shows its postcard
  await page.evaluate(() => {
    window.__letterfield.setDone(49);
    window.__letterfield.startLevel(50);
  });
  await sleep(400);
  for (const w of levels[49].w) {
    const ids = await plan(w);
    for (const id of ids) {
      const p = await centre(id);
      await page.touchscreen.tap(p.x, p.y);
      await sleep(40);
    }
    await sleep(100);
    if (await page.evaluate(() => window.__letterfield.game.level.word)) await page.click('.stick .ok');
    await sleep(650);
  }
  await page.waitForSelector('.veil .postcard-card', { timeout: 5000 });
  check(true, 'finishing level 50 shows the field postcard');
  await page.click('.veil .btn.primary');
  await page.waitForSelector('.game');
  check((await page.$eval('.field-name', (e) => e.textContent)) !== '', 'postcard moves on to field 2');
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
