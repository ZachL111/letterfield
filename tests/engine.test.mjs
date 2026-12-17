import { Level } from '../js/engine.js';
import { dictionary, check, done, swipe } from './helpers.mjs';

//  t e n
//  s n o
//  a e w
const def = {
  g: [3, 3],
  c: 'tensnoaew',
  w: [],
  r: [],
};
// cells: 0 t, 1 e, 2 n, 3 s, 4 n, 5 o, 6 a, 7 e, 8 w
const R = { new: [4, 7, 8], ten: [0, 1, 2], tens: [0, 1, 4, 3], snow: [3, 4, 5, 8] };
def.w = ['new', 'ten', 'tens', 'snow'];
def.r = def.w.map((w) => R[w]);

{
  const L = new Level(def, dictionary);
  // cell 6 (a) is on no answer: it goes away at once
  check(!L.alive[6], 'a tile no answer needs is not in play');
  check(L.counts[0] === 2 && L.counts[4] === 3, 'numbers count the answers through each tile');
  // swiping rules
  check(L.start(0) && L.extend(1) === 'add' && L.extend(2) === 'add', 'touching tiles join');
  check(L.extend(1) === 'back' && L.word === 'te', 'stepping back removes the last letter');
  check(L.extend(5) === 'none', 'a tile that does not touch is ignored');
  check(L.extend(4) === 'add' && L.extend(0) === 'none', 'a diagonal or used tile is ignored');
  L.clear();
  L.start(0); L.extend(1); L.extend(2);
  let r = L.submit();
  check(r.kind === 'answer' && def.w[r.row] === 'ten', 'ten fills its row');
  check(L.counts[0] === 1 && L.counts[1] === 1 && L.counts[2] === 0 && !L.alive[2], 'numbers drop; n at the top right goes');
  L.start(0); L.extend(1);
  check(L.extend(2) === 'none', 'a tile that has gone cannot be swiped');
  L.clear();
  // a real word that is not an answer
  const extra = ['own', 'won', 'now', 'sow', 'son', 'one', 'woe'].find((w) => !def.w.includes(w) && L.findPath(w) && dictionary.has(w));
  if (extra) {
    const before = L.total;
    swipe(L, extra);
    r = L.submit();
    check(r.kind === 'extra' && L.total === before, `${extra} is an extra word and changes nothing`);
    swipe(L, extra);
    check(L.submit().kind === 'extra-again', 'an extra word twice is reported');
  }
  L.start(0); L.extend(1);
  check(L.submit().kind === 'short', 'two letters do nothing');
}

{
  // hints: first letters first, a chosen row, a full row counts as found
  const L = new Level(def, dictionary);
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < def.w.length; k++) L.hint(-1, rand);
  check(L.revealed.every((r) => r[0]), 'the first hints show each row\'s first letter');
  const tens = def.w.indexOf('tens');
  L.hint(tens); L.hint(tens);
  const h = L.hint(tens);
  check(h.solvedRows.includes(tens) && L.solved[tens], 'a row shown in full counts as found');
  check(L.counts[3] === 1, 'its tiles are counted down');
  const b = L.bigHint(5, rand);
  check(b.spots.length === 5, 'the big hint shows five letters');
  // save and restore
  const saved = JSON.parse(JSON.stringify(L.save()));
  const M = new Level(def, dictionary, saved);
  check(M.solved.join() === L.solved.join() && M.total === L.total && M.alive.join() === L.alive.join(), 'restore rebuilds the tray');
  const junk = new Level(def, dictionary, { s: 'x', r: 5 });
  check(!junk.solved.some(Boolean) && junk.total === 14, 'junk save starts fresh');
}
done('engine');
