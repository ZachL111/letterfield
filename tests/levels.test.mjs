// Every level is well formed and can be finished by spelling its answers.
import { Level } from '../js/engine.js';
import { levels, dictionary, check, done, spell } from './helpers.mjs';

check(levels.length === 600, `600 levels (got ${levels.length})`);
const seen = new Map();
levels.forEach((def, i) => {
  const n = i + 1;
  const { w, t } = def;
  check(Array.isArray(w) && w.length >= 3 && w.length <= 8, `level ${n}: 3 to 8 answers`);
  check(new Set(w).size === w.length, `level ${n}: answers are distinct`);
  check(t.length >= 3 && t.length <= 12, `level ${n}: 3 to 12 tiles (got ${t.length})`);
  for (const [letter, uses] of t) check(/^[a-z]$/.test(letter) && uses >= 1 && uses <= 3, `level ${n}: tile ${letter}x${uses}`);
  for (let k = 1; k < w.length; k++) check(w[k - 1].length <= w[k].length, `level ${n}: rows short to long`);
  for (const word of w) check(dictionary.has(word), `level ${n}: ${word} is in the dictionary`);
  const need = {};
  for (const word of w) for (const ch of word) need[ch] = (need[ch] || 0) + 1;
  const have = {};
  for (const [letter, uses] of t) have[letter] = (have[letter] || 0) + uses;
  check(JSON.stringify(Object.entries(need).sort()) === JSON.stringify(Object.entries(have).sort()), `level ${n}: tile uses match the answers' letters`);
  const key = [...w].sort().join(',');
  check(!seen.has(key), `level ${n}: same answers as level ${seen.get(key)}`);
  seen.set(key, n);

  // play it through
  const level = new Level(def, dictionary);
  for (const word of w) {
    check(spell(level, word), `level ${n}: can spell ${word}`);
    const r = level.submit();
    check(r.kind === 'answer', `level ${n}: ${word} goes in (got ${r.kind})`);
  }
  check(level.complete, `level ${n}: complete after all answers`);
  check(level.lettersLeft === 0, `level ${n}: every tile used up`);
});
done('levels');
