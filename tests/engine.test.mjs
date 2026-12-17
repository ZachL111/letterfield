import { Level } from '../js/engine.js';
import { dictionary, check, done, spell } from './helpers.mjs';

// ten / tent / net / nest share a prefix, which exercises the auto-submit rule
const def = { w: ['net', 'ten', 'nest', 'tent'], t: [['n', 2], ['n', 2], ['e', 3], ['e', 1], ['t', 3], ['t', 1], ['s', 1]] };

{
  const L = new Level(def, dictionary);
  spell(L, 'ten');
  check(!L.shouldAutoSubmit(), 'ten waits while tent is still open');
  spell(L, 'net');
  check(L.shouldAutoSubmit(), 'net goes in on its own');
  let r = L.submit();
  check(r.kind === 'answer' && r.row === 0, 'net solves row 0');
  check(L.lettersLeft === 13 - 3, 'net used three letters');
  spell(L, 'net');
  r = L.submit();
  check(r.kind === 'again', 'net a second time is reported, not counted');
  check(L.lettersLeft === 10, 'repeating an answer uses nothing');
  spell(L, 'sent');
  r = L.submit();
  check(r.kind === 'extra' && L.extras.includes('sent'), 'sent is an extra word');
  check(L.lettersLeft === 10, 'extra words use nothing');
  spell(L, 'sent');
  check(L.submit().kind === 'extra-again', 'an extra word twice is reported');
  spell(L, 'tns');
  check(L.submit().kind === 'miss', 'not a word');
  spell(L, 'te');
  check(L.submit().kind === 'short' && L.word === 'te', 'two letters stay put');
  L.clear();
  // tile limits
  const s = L.tiles.find((t) => t.letter === 's');
  check(L.tap(s.id) && !L.tap(s.id), 'the single s cannot be tapped twice');
  L.clear();
}

{
  // hints: fewest hidden letters first, a fully shown row counts as found
  const L = new Level(def, dictionary);
  const h1 = L.hint();
  check(h1.row === 0 && h1.pos === 0 && h1.letter === 'n', 'first hint goes to the first short row');
  L.hint();
  const h3 = L.hint();
  check(h3.solvedRow === 0 && L.solved[0], 'third hint finishes net');
  check(L.lettersLeft === 10, 'a hinted row uses its letters');
  const h4 = L.hint(3);
  check(h4.row === 3 && h4.letter === 't', 'a chosen row gets the hint');
  // save and restore
  spell(L, 'ten');
  L.submit();
  const saved = JSON.parse(JSON.stringify(L.save()));
  const M = new Level(def, dictionary, saved);
  check(M.solved.join() === L.solved.join(), 'restore keeps solved rows');
  check(M.revealed[3][0] === true, 'restore keeps hints');
  check(M.lettersLeft === L.lettersLeft, 'restore keeps tile counts');
  // a save whose counts disagree with its solved rows is repaired
  const bad = { ...saved, l: saved.l.map(() => 3) };
  const B = new Level(def, dictionary, bad);
  check(B.lettersLeft === L.lettersLeft, 'inconsistent counts rebuilt from solved rows');
  const junk = new Level(def, dictionary, { s: 'x', r: 5, l: null });
  check(junk.lettersLeft === 13 && !junk.solved.some(Boolean), 'junk save starts fresh');
}

{
  // shuffling keeps every live tile in its own cell
  const L = new Level(def, dictionary);
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 20; k++) {
    L.shuffle(rand);
    const live = L.tiles.filter((t) => t.left > 0).map((t) => L.positions[t.id]);
    check(new Set(live).size === live.length && live.every((c) => c >= 0 && c < L.cells), 'shuffle gives distinct cells');
  }
}
done('engine');
