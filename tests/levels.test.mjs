// Every level is well formed: each answer runs along exactly one set of touching tiles, every
// tile is needed, and the level can be finished by swiping its answers in any order.
import { Level } from '../js/engine.js';
import { levels, dictionary, check, done, swipe } from './helpers.mjs';

check(levels.length === 600, `600 levels (got ${levels.length})`);

// every chain of touching tiles that spells word, as sets of cells
function allRoutes(cols, rows, letters, word) {
  const out = new Set();
  const adj = (a, b) => Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols)) === 1;
  const walk = (path) => {
    const k = path.length;
    if (k === word.length) return out.add([...path].sort((a, b) => a - b).join(','));
    for (let c = 0; c < cols * rows; c++) {
      if (letters[c] !== word[k] || path.includes(c)) continue;
      if (k && !adj(path[k - 1], c)) continue;
      walk([...path, c]);
    }
  };
  walk([]);
  return out;
}

let order = 1;
levels.forEach((def, i) => {
  const n = i + 1;
  const [cols, rows] = def.g;
  const { c: letters, w, r } = def;
  check([[3, 3], [4, 2], [4, 3]].some(([a, b]) => a === cols && b === rows), `level ${n}: grid ${cols}x${rows}`);
  check(letters.length === cols * rows && /^[a-z]+$/.test(letters), `level ${n}: one letter per tile`);
  check(w.length >= 3 && w.length <= 8 && new Set(w).size === w.length, `level ${n}: 3 to 8 distinct answers`);
  for (let k = 1; k < w.length; k++) check(w[k - 1].length < w[k].length || (w[k - 1].length === w[k].length && w[k - 1] < w[k]), `level ${n}: rows by length, then A to Z`);
  const counts = new Array(cols * rows).fill(0);
  w.forEach((word, k) => {
    check(dictionary.has(word), `level ${n}: ${word} is a word`);
    const route = r[k];
    check(route.length === word.length && route.every((c, j) => letters[c] === word[j]), `level ${n}: route spells ${word}`);
    check(new Set(route).size === route.length, `level ${n}: ${word} uses each tile once`);
    for (let j = 1; j < route.length; j++) {
      const a = route[j - 1], b = route[j];
      check(Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols)) === 1, `level ${n}: ${word} tiles touch`);
    }
    const routes = allRoutes(cols, rows, letters, word);
    check(routes.size === 1, `level ${n}: ${word} has one set of tiles (has ${routes.size})`);
    route.forEach((c) => counts[c]++);
  });
  check(counts.every((x) => x >= 1 && x <= 5), `level ${n}: every tile needed, at most 5 words through it`);
  const L = new Level(def, dictionary);
  check(L.total === w.reduce((a, x) => a + x.length, 0), `level ${n}: numbers add up to the boxes`);
  // play the answers in a shuffled order
  const idx = w.map((_, k) => k).sort((a, b) => ((a * 7 + order) % 5) - ((b * 7 + order) % 5));
  order++;
  for (const k of idx) {
    check(swipe(L, w[k]), `level ${n}: can swipe ${w[k]}`);
    const res = L.submit();
    check(res.kind === 'answer' && res.row === k, `level ${n}: ${w[k]} fills row ${k} (got ${res.kind})`);
    const boxes = w.reduce((a, x, j) => a + (L.solved[j] ? 0 : x.length), 0);
    check(L.total === boxes, `level ${n}: numbers match the empty boxes after ${w[k]}`);
  }
  check(L.complete && L.alive.every((a) => !a), `level ${n}: complete with every tile gone`);
});
done('levels');
