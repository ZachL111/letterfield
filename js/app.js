import { Level, LEVELS_PER_FIELD, fieldOf } from './engine.js';
import * as store from './store.js';
import * as sfx from './audio.js';

// ---- tiny helpers ---------------------------------------------------------------------------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
const svg = (body, view = '0 0 24 24') =>
  `<svg viewBox="${view}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  star: svg('<path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z" fill="currentColor" stroke-width="1.4"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>'),
  shuffle: svg('<path d="M3 7h3.5c2.2 0 3.6 1.2 4.6 3l1.8 4c1 1.8 2.4 3 4.6 3H21M18 14l3 3-3 3M3 17h3.5c1.4 0 2.5-.5 3.3-1.3M13.7 8.3C14.5 7.5 15.6 7 17 7h4M18 4l3 3-3 3"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  erase: svg('<path d="M20 6H9.5L4 12l5.5 6H20a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1zM16 9.5l-5 5M11 9.5l5 5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', '0 0 24 24').replace('stroke-width="2"', 'stroke-width="3"'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  burst: svg('<path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M5.3 18.7l2.8-2.8M15.9 8.1l2.8-2.8"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>'),
};
const UP = (w) => w.toUpperCase();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- state ----------------------------------------------------------------------------------
let LEVELS = [];
let DICT = new Set();
let FIELDS = [];
let prefs = store.load();
let game = null; // { n, level, row, busy, gesture, els }
const app = document.getElementById('app');
const persist = () => store.save(prefs);
let lastKeyboard = false;
addEventListener('keydown', () => (lastKeyboard = true), true);
addEventListener('pointerdown', () => (lastKeyboard = false), true);
sfx.setEnabled(prefs.sound);

const total = () => LEVELS.length;
const nextLevel = () => (prefs.cur && prefs.cur.n <= prefs.done + 1 ? prefs.cur.n : clamp(prefs.done + 1, 1, total()));
const buzz = (ms) => {
  if (prefs.buzz && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* ignore */ }
};

// ---- the photograph -------------------------------------------------------------------------
let shownField = -1;
function setField(i) {
  const f = FIELDS[i];
  if (!f) return;
  const root = document.documentElement.style;
  root.setProperty('--accent', f.accent);
  root.setProperty('--panel', f.ink);
  root.setProperty('--focus', `${Math.round((f.focusY ?? 0.5) * 100)}%`);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', f.ink);
  wallLabel(i);
  if (i === shownField) return;
  shownField = i;
  const [a, b] = document.querySelectorAll('#bg img');
  const next = a.classList.contains('on') ? b : a;
  const prev = next === a ? b : a;
  const show = () => {
    next.classList.add('on');
    prev.classList.remove('on');
  };
  next.onload = show;
  next.src = `assets/photos/${f.slug}.jpg`;
  if (next.complete && next.naturalWidth) show();
}
function preloadField(i) {
  if (FIELDS[i]) new Image().src = `assets/photos/${FIELDS[i].slug}.jpg`;
}
function creditLine(f) {
  return h('span', null, `${f.place} · Photo: `, h('a', { href: f.sourceUrl, target: '_blank', rel: 'noopener' }, f.author), ' · ', h('span', { class: 'nowrap' }, f.license));
}
function wallLabel(i) {
  const f = FIELDS[i];
  const el = document.getElementById('wall-label');
  el.replaceChildren(h('b', null, f.field), creditLine(f));
}

// ---- screens --------------------------------------------------------------------------------
function screen(cls, ...kids) {
  closeVeil();
  game = cls.includes('game') ? game : null;
  document.body.dataset.screen = cls.split(' ')[0];
  const el = h('section', { class: `screen ${cls} enter` }, ...kids);
  app.replaceChildren(el);
  return el;
}

function logo() {
  const row = (word) => h('div', { class: 'logo-row' }, [...word].map((c) => h('span', { class: 'logo-tile' }, c)));
  return h('h1', { class: 'logo', 'aria-label': 'Letterfield' }, row('LETTER'), row('FIELD'));
}

function showHome() {
  const n = nextLevel();
  const fi = fieldOf(n);
  setField(fi);
  const finished = prefs.done >= total();
  const label = finished ? 'Play again' : prefs.done === 0 && !prefs.cur ? 'Start' : 'Continue';
  const sub = finished ? 'Every field is finished' : `Level ${n} · ${FIELDS[fi].field}`;
  screen(
    'home',
    h('div', { class: 'home-top shadowed' }, logo(), h('p', { class: 'tagline' }, 'A quiet word game')),
    h(
      'div',
      null,
      h(
        'div',
        { class: 'home-actions' },
        h('button', { class: 'btn primary big', onclick: () => (finished ? showFields() : startLevel(n)) }, h('span', { class: 'btn-main' }, label), h('span', { class: 'btn-sub' }, sub)),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn glass', onclick: showFields }, 'Fields'), h('button', { class: 'btn glass', onclick: () => showHelp() }, 'How to play')),
      ),
      h('p', { class: 'caption shadowed' }, creditLine(FIELDS[fi])),
    ),
  );
}

function showFields() {
  const cards = FIELDS.map((f, i) => {
    const first = i * LEVELS_PER_FIELD + 1;
    const last = Math.min(first + LEVELS_PER_FIELD - 1, total());
    const open = first <= prefs.done + 1;
    const count = clamp(prefs.done - first + 1, 0, LEVELS_PER_FIELD);
    return h(
      'button',
      { class: `postcard${open ? '' : ' locked'}`, onclick: () => (open ? showFieldLevels(i) : toastAt(null, `Finish ${FIELDS[i - 1].field} to open ${f.field}`)), 'aria-label': `${f.field}, levels ${first} to ${last}${open ? `, ${count} done` : ', not open yet'}` },
      h('img', { src: `assets/photos/${f.slug}-thumb.jpg`, alt: '', loading: i > 2 ? 'lazy' : null }),
      h(
        'div',
        { class: 'pc-text' },
        h('span', { class: 'pc-no' }, `Field ${i + 1} · Levels ${first} to ${last}`),
        h('span', { class: 'pc-name' }, f.field),
        !open
          ? h('span', { class: 'pc-count', html: `${ICON.lock}<span>Not open yet</span>` })
          : count >= LEVELS_PER_FIELD
            ? h('span', { class: 'pc-count done', html: `${ICON.check}<span>Finished</span>` })
            : h('span', { class: 'pc-count' }, `${count} of ${LEVELS_PER_FIELD}`),
        open && count < LEVELS_PER_FIELD ? h('span', { class: 'pc-bar', style: `--c:${f.accent}` }, h('i', { style: `width:${(count / LEVELS_PER_FIELD) * 100}%` })) : null,
      ),
    );
  });
  const el = screen(
    'list-screen',
    h('div', { class: 'list-head shadowed' }, h('button', { class: 'round', 'aria-label': 'Back', html: ICON.back, onclick: showHome }), h('h1', null, 'Fields'), h('span')),
    h('div', { class: 'scroller' }, h('div', { class: 'postcards' }, cards)),
  );
  // bring the field in progress into view
  const cur = fieldOf(nextLevel());
  requestAnimationFrame(() => el.querySelectorAll('.postcard')[cur]?.scrollIntoView({ block: 'center' }));
}

function showFieldLevels(i) {
  setField(i);
  const f = FIELDS[i];
  const first = i * LEVELS_PER_FIELD + 1;
  const buttons = [];
  for (let n = first; n < first + LEVELS_PER_FIELD && n <= total(); n++) {
    const state = n <= prefs.done ? 'done' : n === prefs.done + 1 ? 'now' : 'locked';
    buttons.push(
      h(
        'button',
        { class: `lv ${state}`, 'aria-label': `Level ${n}${state === 'done' ? ', done' : state === 'locked' ? ', not open yet' : ''}`, disabled: state === 'locked' ? true : null, onclick: () => startLevel(n) },
        h('span', null, String(n)),
        state === 'done' ? h('span', { class: 'lv-mark', html: ICON.check }) : null,
      ),
    );
  }
  screen(
    'list-screen',
    h('div', { class: 'list-head shadowed' }, h('button', { class: 'round', 'aria-label': 'Back to fields', html: ICON.back, onclick: showFields }), h('h1', null, f.field), h('span')),
    h('div', { class: 'scroller' }, h('div', { class: 'level-grid' }, buttons)),
  );
}

// ---- playing a level ------------------------------------------------------------------------
function startLevel(n) {
  n = clamp(n, 1, Math.min(prefs.done + 1, total()));
  const saved = prefs.cur && prefs.cur.n === n ? prefs.cur.s : null;
  const level = new Level(LEVELS[n - 1], DICT, saved);
  game = { n, level, row: -1, busy: false, gesture: null, els: {}, typed: '', msg: null };
  prefs.cur = { n, s: level.save() };
  persist();
  setField(fieldOf(n));
  if ((n - 1) % LEVELS_PER_FIELD >= LEVELS_PER_FIELD - 5) preloadField(fieldOf(n) + 1);
  buildGame();
  if (level.complete) return levelDone();
  if (!prefs.helped) {
    prefs.helped = true;
    persist();
    showHelp();
  }
}

function saveGame() {
  if (!game) return;
  prefs.cur = { n: game.n, s: game.level.save() };
  persist();
}

function buildGame() {
  const L = game.level;
  const f = FIELDS[fieldOf(game.n)];
  const els = game.els;
  els.extras = h('button', { class: 'round extras-btn', 'aria-label': 'Extra words', onclick: showExtras, html: ICON.star }, h('span', { class: 'count' }, '0'));
  els.board = h('div', { class: 'board', role: 'list', 'aria-label': 'Words to find' });
  els.rows = L.answers.map((w, i) => {
    const row = h('div', { class: 'row', role: 'listitem', onclick: () => chooseRow(i) }, [...w].map(() => h('span', { class: 'slot' })));
    els.board.append(row);
    return row;
  });
  els.rail = h('div', { class: 'rail', 'aria-live': 'polite' });
  els.stick = h('div', { class: 'stick' }, els.rail);
  els.tray = h('div', { class: 'tray', 'aria-label': 'Letters. Slide across touching letters to spell a word.', style: `--cols:${L.cols}` });
  els.trail = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  els.trail.setAttribute('class', 'trail');
  els.trail.setAttribute('aria-hidden', 'true');
  els.line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  els.trail.append(els.line);
  els.cells = Array.from({ length: L.cells }, () => h('div', { class: 'cell' }));
  els.tray.append(...els.cells, els.trail);
  els.tiles = L.letters.map((letter, c) =>
    h('div', { class: 'tile', 'data-cell': c }, h('span', { class: 'ltr' }, letter), h('span', { class: 'pips' })),
  );
  els.tiles.forEach((t, c) => L.alive[c] && els.cells[c].append(t));
  els.tray.addEventListener('pointerdown', onTrayDown);
  els.tray.addEventListener('pointermove', onTrayMove);
  els.tray.addEventListener('pointerup', onTrayUp);
  els.tray.addEventListener('pointercancel', onTrayUp);
  els.tray.addEventListener('contextmenu', (e) => e.preventDefault());
  els.title = h('div', { class: 'title shadowed' }, h('span', { class: 'field-name' }, f.field), h('span', { class: 'level-no' }, `Level ${game.n}`));
  els.side = h(
    'div',
    { class: 'side' },
    els.stick,
    els.tray,
    h(
      'nav',
      { class: 'tools' },
      h('button', { class: 'tool hint shadowed', onclick: useHint, 'aria-label': 'Hint: show one letter' }, h('span', { class: 'disc', html: ICON.bulb }), h('span', { class: 'tool-label' }, 'Hint')),
      h('button', { class: 'tool big-hint shadowed', onclick: useBigHint, 'aria-label': 'Big hint: show five letters' }, h('span', { class: 'disc', html: ICON.burst }), h('span', { class: 'tool-label' }, 'Big hint')),
    ),
  );
  screen(
    'game',
    h('header', { class: 'bar' }, h('button', { class: 'round', 'aria-label': 'Menu', html: ICON.menu, onclick: showMenu }), els.title, els.extras),
    els.board,
    els.side,
  );
  renderBoard();
  renderTray();
  renderStick();
  renderExtras();
  layout();
}

// Sizes that make the level fit the screen. Three arrangements:
//   phone upright: one column; short screens (a phone browser with its toolbars) put the hint
//   buttons beside the word strip; big screens (a tablet) scale everything up; wide screens (a
//   tablet on its side, a computer) put the rows on the left and the letters on the right.
function screenMode() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const big = Math.min(W, H) >= 600;
  const wide = W >= 900 && W / H >= 1.15;
  const short = !wide && H < 720;
  return { W, H, big, wide, short };
}

function layout() {
  if (!game) return;
  const { els, level: L } = game;
  const m = screenMode();
  const scr = app.firstChild;
  scr.classList.toggle('big', m.big);
  scr.classList.toggle('wide', m.wide);
  scr.classList.toggle('short', m.short);
  const cols = L.cols;
  const rows = L.rows;
  const tgap = m.big ? 14 : 10;
  const tpad = m.big ? 18 : 14;
  let sideW;
  if (m.wide) {
    const inner = Math.min(m.W - 56, 1240);
    sideW = Math.round(Math.min(inner * 0.47, 620));
    scr.style.setProperty('--side', `${sideW}px`);
    document.documentElement.style.setProperty('--side', `${sideW}px`);
    document.documentElement.style.setProperty('--side-right', `${Math.max(28, (m.W - Math.min(m.W, 1260)) / 2 + 28)}px`);
  } else {
    sideW = Math.min(m.W, m.big ? 780 : 500) - 28;
  }
  const maxTile = m.big ? 138 : cols === 3 ? 92 : 86;
  const minTile = m.H < 600 ? 44 : 50;
  let tile = clamp(Math.floor((sideW - 2 * tpad - (cols - 1) * tgap) / cols), minTile, maxTile);
  if (m.wide) {
    // the letters, the word strip and the hint buttons share the height
    const chrome = (m.big ? 76 : 62) + (m.big ? 92 : 76) + (m.big ? 128 : 100) + 40;
    tile = Math.min(tile, Math.floor((m.H - chrome - 2 * tpad - (rows - 1) * tgap) / rows));
    tile = Math.max(tile, minTile);
  }
  const longest = Math.max(...L.answers.map((w) => w.length));
  const nRows = L.answers.length;
  const maxSlot = m.big ? 78 : 56;
  const wantSlot = m.big ? 50 : 38;
  const style = scr.style;
  style.setProperty('--tgap', `${tgap}px`);
  style.setProperty('--tpad', `${tpad}px`);
  for (let k = 0; k < 14; k++) {
    style.setProperty('--tile', `${tile}px`);
    style.setProperty('--pip', `${Math.max(7, Math.round(tile * 0.1))}px`);
    style.setProperty('--pip-gap', `${Math.max(4, Math.round(tile * 0.065))}px`);
    els.tray.style.width = `${cols * tile + (cols - 1) * tgap + 2 * tpad}px`;
    const boardH = els.board.clientHeight - 12;
    const boardW = els.board.clientWidth - 16;
    const gap = clamp(Math.round(boardH / nRows / 7), 5, m.big ? 12 : 9);
    const byH = Math.floor((boardH - (nRows - 1) * gap) / nRows);
    const byW = Math.floor((boardW - (longest - 1) * gap * 0.75) / longest);
    const slot = clamp(Math.min(byH, byW, maxSlot), 22, maxSlot);
    style.setProperty('--slot', `${slot}px`);
    style.setProperty('--gap', `${gap}px`);
    if (m.wide || slot >= wantSlot || tile <= minTile + 4) break;
    tile -= 4;
  }
  drawTrail();
}
addEventListener('resize', () => layout());

function renderBoard(pops = []) {
  const L = game.level;
  L.answers.forEach((w, i) => {
    const row = game.els.rows[i];
    row.classList.toggle('solved', L.solved[i]);
    row.classList.toggle('chosen', game.row === i && !L.solved[i]);
    const slots = row.children;
    let label = `${w.length} letters`;
    for (let k = 0; k < w.length; k++) {
      const shown = L.solved[i] || L.revealed[i][k];
      slots[k].textContent = shown ? w[k] : '';
      slots[k].classList.toggle('shown', !L.solved[i] && L.revealed[i][k]);
    }
    if (L.solved[i]) label += `, found: ${UP(w)}`;
    else if (L.revealed[i].some(Boolean)) label += `, shown: ${[...w].map((c, k) => (L.revealed[i][k] ? UP(c) : 'blank')).join(' ')}`;
    row.setAttribute('aria-label', label);
  });
  for (const [r, k] of pops) {
    const el = game.els.rows[r].children[k];
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
}

function renderTray(gone = []) {
  const L = game.level;
  const { tiles } = game.els;
  L.letters.forEach((letter, c) => {
    const el = tiles[c];
    if (!L.alive[c]) {
      if (el.isConnected && gone.includes(c) && !reduceMotion) {
        el.classList.add('gone');
        setTimeout(() => el.remove(), 380);
      } else if (!el.classList.contains('gone')) el.remove();
      return;
    }
    const n = L.counts[c];
    el.classList.toggle('picked', L.path.includes(c));
    const pips = el.querySelector('.pips');
    if (pips.childElementCount !== n) pips.replaceChildren(...Array.from({ length: n }, () => h('i', { class: 'pip' })));
    el.setAttribute('aria-label', `${UP(letter)}, used by ${n} more ${n === 1 ? 'word' : 'words'}`);
  });
  drawTrail();
}

// a soft line through the tiles being swiped
function drawTrail() {
  if (!game) return;
  const { trail, line, tray, tiles } = game.els;
  const path = game.level.path;
  if (path.length < 2) {
    line.setAttribute('points', '');
    return;
  }
  const box = tray.getBoundingClientRect();
  trail.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  const pts = path.map((c) => {
    const r = tiles[c].parentNode.getBoundingClientRect();
    return `${(r.left + r.width / 2 - box.left).toFixed(1)},${(r.top + r.height / 2 - box.top).toFixed(1)}`;
  });
  line.setAttribute('points', pts.join(' '));
}

function renderStick(missWord) {
  const { rail } = game.els;
  const word = missWord ?? (game.level.word || game.typed || '');
  rail.classList.toggle('miss', !!missWord);
  if (!word && game.msg) {
    const m = h('span', { class: `rail-msg${game.msg.star ? ' star' : ''}`, role: 'status' });
    if (game.msg.star) m.innerHTML = ICON.star;
    m.append(game.msg.text);
    rail.replaceChildren(m);
  } else if (!word) {
    rail.replaceChildren(h('span', { class: 'hintline' }, h('span', { class: 'long' }, 'Slide across the letters to spell a word'), h('span', { class: 'short' }, 'Slide across the letters')));
  } else {
    rail.replaceChildren(...[...word].map((c) => h('span', { class: 'mini' }, c)));
  }
}

function renderExtras(bump) {
  const el = game.els.extras;
  const n = game.level.extras.length;
  el.querySelector('.count').textContent = String(n);
  el.querySelector('.count').style.visibility = n ? 'visible' : 'hidden';
  el.setAttribute('aria-label', `Extra words found: ${n}`);
  if (bump) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }
}

function chooseRow(i) {
  if (!game || game.level.solved[i]) return;
  game.row = game.row === i ? -1 : i;
  renderBoard();
}

// ---- input: slide a finger across touching tiles; lifting it tries the word -----------------
function cellAt(x, y, g) {
  for (const [c, r] of g.rects) {
    const inset = r.width * 0.16;
    if (x >= r.left + inset && x <= r.right - inset && y >= r.top + inset && y <= r.bottom - inset) return c;
  }
  return -1;
}

function onTrayDown(e) {
  if (!game || game.busy) return;
  const tileEl = e.target.closest('.tile');
  if (!tileEl) return;
  e.preventDefault();
  const c = +tileEl.dataset.cell;
  const L = game.level;
  if (!L.start(c)) return;
  game.typed = '';
  game.msg = null;
  const rects = new Map();
  game.els.tiles.forEach((el, k) => L.alive[k] && el.isConnected && rects.set(k, el.getBoundingClientRect()));
  game.gesture = { pointer: e.pointerId, rects, moved: false };
  try { game.els.tray.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  sfx.tap(0);
  buzz(8);
  renderTray();
  renderStick();
}

function onTrayMove(e) {
  const g = game?.gesture;
  if (!g || e.pointerId !== g.pointer) return;
  const c = cellAt(e.clientX, e.clientY, g);
  if (c < 0) return;
  const res = game.level.extend(c);
  if (res === 'none') return;
  g.moved = true;
  if (res === 'add') {
    sfx.tap(game.level.path.length - 1);
    buzz(8);
  }
  renderTray();
  renderStick();
}

function onTrayUp(e) {
  const g = game?.gesture;
  if (!g || e.pointerId !== g.pointer) return;
  game.gesture = null;
  const L = game.level;
  if (L.path.length >= 2) return trySubmit();
  L.clear();
  renderTray();
  toast('Slide your finger across the letters');
}

// on a computer, typing works too: the letters must still form a chain of touching tiles
addEventListener('keydown', (e) => {
  if (!game || game.busy || document.querySelector('.veil') || e.metaKey || e.ctrlKey || e.altKey) return;
  game.typed = game.typed || '';
  if (/^[a-z]$/i.test(e.key) && game.typed.length < 8) {
    game.typed += e.key.toLowerCase();
    game.msg = null;
    sfx.tap(game.typed.length - 1);
    renderStick();
  } else if (e.key === 'Backspace') {
    game.typed = game.typed.slice(0, -1);
    renderStick();
  } else if (e.key === 'Escape') {
    game.typed = '';
    renderStick();
  } else if (e.key === 'Enter' && game.typed) {
    const typed = game.typed;
    game.typed = '';
    const path = game.level.findPath(typed);
    if (!path) {
      renderStick();
      return toast('Those letters do not connect');
    }
    game.level.path = path;
    trySubmit();
  }
});

// ---- what happens when a word goes in -------------------------------------------------------
function trySubmit() {
  if (!game || game.busy) return;
  const L = game.level;
  const minis = [...game.els.rail.querySelectorAll('.mini')].map((m) => m.getBoundingClientRect());
  const r = L.submit();
  game.typed = '';
  switch (r.kind) {
    case 'answer': {
      if (game.row === r.row) game.row = -1;
      sfx.word();
      buzz(20);
      flyToRow(r.row, minis);
      renderTray(r.gone);
      renderStick();
      saveGame();
      if (L.complete) levelDone();
      break;
    }
    case 'extra':
      prefs.extras++;
      sfx.extra();
      renderTray();
      toast(`Extra word: ${UP(r.word)}`, true);
      renderExtras(true);
      saveGame();
      break;
    case 'extra-again':
      renderTray();
      toast(`${UP(r.word)} is already an extra word`);
      break;
    case 'again':
      renderTray();
      toast(`${UP(r.word)} is already on the board`);
      flash(game.els.rows[r.row]);
      break;
    case 'miss': {
      sfx.miss();
      renderTray();
      renderStick(r.word);
      game.busy = true;
      const g = game;
      setTimeout(() => {
        if (game !== g) return;
        game.busy = false;
        toast('Not in the word list');
      }, 520);
      break;
    }
    case 'short':
      renderTray();
      toast('Words need at least 3 letters');
      break;
  }
}

function flash(el) {
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}

// letters fly from the stick into their row
function flyToRow(row, from) {
  const rowEl = game.els.rows[row];
  const slots = [...rowEl.children];
  if (reduceMotion || !from.length || from.length !== slots.length) {
    renderBoard();
    flash(rowEl);
    return;
  }
  rowEl.style.visibility = 'hidden';
  renderBoard();
  const to = slots.map((s) => s.getBoundingClientRect());
  const word = game.level.answers[row];
  let left = slots.length;
  slots.forEach((_, k) => {
    const a = from[k];
    const b = to[k];
    const f = h('div', { class: 'flyer', style: `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;font-size:${b.height * 0.6}px` }, word[k]);
    document.body.append(f);
    const anim = f.animate(
      [
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` },
        { transform: 'translate(0, -6px) scale(1.08)', offset: 0.8 },
        { transform: 'none' },
      ],
      { duration: 420, delay: k * 45, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' },
    );
    anim.onfinish = () => {
      f.remove();
      if (--left === 0) {
        rowEl.style.visibility = '';
        flash(rowEl);
      }
    };
  });
}

function afterHint(r) {
  if (!r) return;
  sfx.hint();
  if (r.solvedRows.includes(game.row)) game.row = -1;
  renderBoard(r.spots);
  if (r.solvedRows.length) {
    r.solvedRows.forEach((row) => flash(game.els.rows[row]));
    sfx.word();
    renderTray(r.gone);
    renderStick();
  }
  saveGame();
  if (game.level.complete) levelDone();
}

function useHint() {
  if (!game || game.busy) return;
  afterHint(game.level.hint(game.row));
}

function useBigHint() {
  if (!game || game.busy) return;
  afterHint(game.level.bigHint(5));
}

function levelDone() {
  game.busy = true;
  const n = game.n;
  if (n === prefs.done + 1) prefs.done = n;
  prefs.cur = null;
  persist();
  const rows = game.els.rows;
  setTimeout(() => {
    sfx.complete();
    buzz([20, 60, 30]);
    rows.forEach((row, i) => {
      [...row.children].forEach((s, k) => (s.style.animationDelay = `${i * 60 + k * 35}ms`));
      row.classList.add('wave');
    });
  }, 520);
  setTimeout(() => {
    if (n % LEVELS_PER_FIELD === 0 || n === total()) showPostcard(fieldOf(n), n);
    else showLevelComplete(n);
  }, 1500);
}

// ---- sheets ---------------------------------------------------------------------------------
function closeVeil() {
  document.querySelectorAll('.veil').forEach((v) => v.remove());
  document.body.classList.remove('clear');
}
function veil(content, { center = false, dismiss = true, clear = false, side = false } = {}) {
  closeVeil();
  // the sheet's text scrolls if the screen is short; its buttons stay in view at the bottom
  if (content.classList?.contains('sheet')) {
    const kids = [...content.children];
    const last = kids[kids.length - 1];
    const foot = last?.classList.contains('actions') ? last : null;
    const fixed = kids.filter((k) => k.classList.contains('stamp'));
    const body = h('div', { class: 'sheet-body' }, kids.filter((k) => k !== foot && !fixed.includes(k)));
    content.replaceChildren(...fixed, body, ...(foot ? [foot] : []));
  }
  const cls = `veil${center ? ' center' : ''}${clear ? ' clear-veil' : ''}${side ? ' side-sheet' : ''}`;
  const v = h('div', { class: cls, role: 'dialog', 'aria-modal': 'true' }, content);
  if (dismiss) v.addEventListener('click', (e) => e.target === v && closeVeil());
  document.body.append(v);
  // move focus into the sheet for keyboard users; touch users get no focus ring
  const first = v.querySelector('button');
  if (first && lastKeyboard) first.focus({ preventScroll: true });
  return v;
}

function progressCells(n) {
  const fi = fieldOf(n);
  const first = fi * LEVELS_PER_FIELD + 1;
  const count = clamp(prefs.done - first + 1, 0, LEVELS_PER_FIELD);
  return [
    h('p', { class: 'progress-label' }, `${count} of ${LEVELS_PER_FIELD} done in ${FIELDS[fi].field}`),
    h(
      'div',
      { class: 'progress-cells', 'aria-hidden': 'true' },
      Array.from({ length: LEVELS_PER_FIELD }, (_, k) => h('i', { class: first + k === n ? 'now' : first + k <= prefs.done ? 'on' : '' })),
    ),
  ];
}

function showLevelComplete(n) {
  const L = game.level;
  const extras = L.extras.length;
  veil(
    h(
      'div',
      { class: 'sheet' },
      h('p', { class: 'kicker' }, `${FIELDS[fieldOf(n)].field} · Level ${n}`),
      h('h2', null, 'Solved'),
      progressCells(n),
      extras ? h('p', { class: 'note' }, `You also found ${extras} extra ${extras === 1 ? 'word' : 'words'}.`) : null,
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'btn primary', onclick: () => startLevel(n + 1) }, `Next: Level ${n + 1}`),
        h('button', { class: 'btn plain', onclick: showHome }, 'Home'),
      ),
    ),
    { dismiss: false, side: !!app.firstChild?.classList.contains('wide') },
  );
}

function showPostcard(fi, n) {
  const f = FIELDS[fi];
  const last = n >= total();
  const nextF = FIELDS[fi + 1];
  document.querySelectorAll('.screen').forEach((s) => (s.style.visibility = 'hidden'));
  document.body.classList.add('clear');
  const v = veil(
    h(
      'div',
      { class: 'sheet postcard-card' },
      h('div', { class: 'stamp', 'aria-hidden': 'true' }, h('img', { src: `assets/photos/${f.slug}-thumb.jpg`, alt: '' }), h('span', null, `No. ${fi + 1}`)),
      h('p', { class: 'kicker' }, last ? 'Every field finished' : `Field ${fi + 1} of ${FIELDS.length} finished`),
      h('h2', null, f.field),
      h('p', { class: 'place' }, f.place),
      h('p', { class: 'credit' }, 'Photo: ', h('a', { href: f.sourceUrl, target: '_blank', rel: 'noopener' }, f.author), ` · ${f.license}`),
      last ? h('p', null, `That was the last of ${total()} levels. You can play any level again from Fields.`) : null,
      h(
        'div',
        { class: 'actions' },
        last
          ? h('button', { class: 'btn primary', onclick: showFields }, 'See all fields')
          : h('button', { class: 'btn primary', onclick: () => startLevel(n + 1) }, `On to ${nextF.field}`),
        h('button', { class: 'btn plain', onclick: showHome }, 'Home'),
      ),
    ),
    { dismiss: false, clear: true },
  );
  v.classList.add('clear-veil');
}

function showMenu() {
  if (!game) return;
  const f = FIELDS[fieldOf(game.n)];
  const toggle = (label, key, after) => {
    const sw = h('span', { class: `switch${prefs[key] ? ' on' : ''}` });
    const word = h('span', { class: 'switch-word' }, prefs[key] ? 'On' : 'Off');
    const btn = h('button', { class: 'menu-item', role: 'switch', 'aria-checked': String(!!prefs[key]) }, label, h('span', { class: 'switch-wrap' }, word, sw));
    btn.addEventListener('click', () => {
      prefs[key] = !prefs[key];
      persist();
      sw.classList.toggle('on', prefs[key]);
      word.textContent = prefs[key] ? 'On' : 'Off';
      btn.setAttribute('aria-checked', String(prefs[key]));
      after?.();
    });
    return btn;
  };
  veil(
    h(
      'div',
      { class: 'sheet' },
      h('p', { class: 'kicker' }, `${f.field} · Level ${game.n}`),
      h('h2', null, 'Menu'),
      h(
        'div',
        { class: 'menu-list' },
        h('button', { class: 'menu-item', onclick: closeVeil }, 'Back to the puzzle'),
        h('button', { class: 'menu-item', onclick: () => showHelp() }, 'How to play'),
        h('button', { class: 'menu-item', onclick: showFields }, 'Fields'),
        h('button', { class: 'menu-item', onclick: confirmRestart }, 'Start this level over'),
        toggle('Sounds', 'sound', () => sfx.setEnabled(prefs.sound)),
        navigator.vibrate ? toggle('Vibration', 'buzz') : null,
        h('button', { class: 'menu-item', onclick: showCredits }, 'Photo and font credits'),
        h('button', { class: 'menu-item', onclick: showHome }, 'Home screen'),
      ),
    ),
  );
}

function confirmRestart() {
  veil(
    h(
      'div',
      { class: 'sheet' },
      h('h2', null, 'Start over?'),
      h('p', null, 'This clears the words you have found on this level. Your other levels stay as they are.'),
      h(
        'div',
        { class: 'actions' },
        h('button', { class: 'btn primary', onclick: () => { prefs.cur = null; persist(); startLevel(game.n); } }, 'Yes, start over'),
        h('button', { class: 'btn plain', onclick: closeVeil }, 'Keep playing'),
      ),
    ),
  );
}

function showExtras() {
  if (!game) return;
  const words = game.level.extras;
  veil(
    h(
      'div',
      { class: 'sheet' },
      h('p', { class: 'kicker' }, 'Extra words'),
      h('h2', null, words.length ? `${words.length} found here` : 'None yet'),
      h('p', null, 'Real words that are not in the rows count as extra words. They do not change the letters.'),
      words.length ? h('div', { class: 'extras-list' }, words.map((w) => h('span', null, w))) : null,
      h('p', { class: 'note' }, `Extra words found in all levels: ${prefs.extras}`),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: closeVeil }, 'Back to the puzzle')),
    ),
  );
}

function demoTile(letter, dots, picked = false) {
  return h('span', { class: `tile${picked ? ' picked' : ''}` }, h('span', null, letter), h('span', { class: 'pips' }, Array.from({ length: dots }, () => h('i', { class: 'pip' }))));
}
function demoRow(word, solved) {
  return h('div', { class: `row${solved ? ' solved' : ''}` }, [...word].map((c) => h('span', { class: 'slot' }, solved ? c : '')));
}

function showHelp() {
  const step = (visual, text) => h('div', { class: 'help-step' }, visual, h('p', null, text));
  veil(
    h(
      'div',
      { class: 'sheet' },
      h('h2', null, 'How to play'),
      h('div', { class: 'help-steps' },
      step(h('div', { class: 'demo-stack' }, demoRow('sun', true), demoRow('nest', false)), 'Each row of boxes is a hidden word. Fill every row to finish the level.'),
      step(
        h('div', { class: 'demo demo-swipe' }, demoTile('s', 1, true), demoTile('u', 2, true), demoTile('n', 1, true)),
        'Slide your finger across letters that touch, up, down or sideways (not corner to corner). Lift your finger to try the word.',
      ),
      step(h('div', { class: 'demo' }, demoTile('e', 3)), 'The dots show how many of the words still to find use that letter. When no word needs a letter any more, it goes away.'),
      step(h('span', { class: 'demo-icon', html: ICON.bulb }), 'Hint shows one letter and Big hint shows five. Both are always free. Tap a row first to aim Hint at that word.'),
      step(h('span', { class: 'demo-icon', html: ICON.star }), 'Real words that are not in the rows count as extra words. There is no timer, so take your time.'),
      ),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: closeVeil }, 'Got it')),
    ),
    { center: true },
  );
}

function showCredits() {
  veil(
    h(
      'div',
      { class: 'sheet credits' },
      h('h2', null, 'Credits'),
      h('h3', null, 'Photographs'),
      h(
        'ol',
        null,
        FIELDS.map((f) =>
          h('li', null, h('b', null, f.field), `: ${f.place}. Photo by `, h('a', { href: f.sourceUrl, target: '_blank', rel: 'noopener' }, f.author), ', ', h('a', { href: f.licenseUrl, target: '_blank', rel: 'noopener' }, f.license), ', via Wikimedia Commons. Resized and cropped.'),
        ),
      ),
      h('h3', null, 'Type'),
      h('p', null, 'Zilla Slab by Typotheque for Mozilla, and Atkinson Hyperlegible by the Braille Institute of America. Both under the SIL Open Font License.'),
      h('h3', null, 'Words'),
      h('p', null, 'Word lists from SCOWL, copyright Kevin Atkinson and contributors.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => (game ? closeVeil() : showHome()) }, game ? 'Back to the puzzle' : 'Close')),
    ),
  );
}

// short messages above the word being spelled (or at the top of the screen elsewhere)
function toast(text, star = false) {
  if (!game) return toastAt(null, text);
  clearTimeout(game.msgTimer);
  game.msg = { text, star };
  renderStick();
  const g = game;
  game.msgTimer = setTimeout(() => {
    if (game !== g) return;
    game.msg = null;
    renderStick();
  }, 2200);
}
function toastAt(_, text) {
  document.querySelector('.toast.float')?.remove();
  const t = h('div', { class: 'toast float', role: 'status', style: 'position:fixed;top:auto;bottom:calc(var(--safe-bottom) + 40px);z-index:40' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2000);
}

// ---- start ----------------------------------------------------------------------------------
async function boot() {
  try {
    const [levels, words, fields] = await Promise.all([
      fetch('data/levels.json').then((r) => r.json()),
      fetch('data/words.txt').then((r) => r.text()),
      fetch('assets/photos/credits.json').then((r) => r.json()),
    ]);
    LEVELS = levels;
    DICT = new Set(words.split('\n').filter(Boolean));
    FIELDS = fields;
  } catch (e) {
    app.replaceChildren(h('div', { class: 'loading' }, 'Could not load the game. Check the connection and reload.'));
    return;
  }
  store.keep();
  showHome();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

// handy for checking the game in a test browser
window.__letterfield = {
  get game() { return game; },
  get prefs() { return prefs; },
  startLevel,
  showHome,
  showFields,
  showFieldLevels,
  showMenu,
  showHelp,
  showExtras,
  showCredits,
  showLevelComplete: (n) => showLevelComplete(n ?? game?.n ?? 1),
  showPostcard: (fi, n) => showPostcard(fi, n ?? (fi + 1) * LEVELS_PER_FIELD),
  setDone(n) { prefs.done = n; prefs.cur = null; persist(); },
  trySubmit,
  useHint,
  useBigHint,
  chooseRow,
  // swipe a word along its chain of tiles, as a finger would
  swipe(word) {
    const path = game.level.findPath(word);
    if (!path) return false;
    game.level.path = path;
    trySubmit();
    return true;
  },
  // hold a partly swiped word on screen
  hold(word) {
    const path = game.level.findPath(word);
    if (!path) return false;
    game.level.path = path;
    renderTray();
    renderStick();
    return true;
  },
};

boot();
