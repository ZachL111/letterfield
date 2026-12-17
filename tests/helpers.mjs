import fs from 'fs';
import path from 'path';

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const levels = JSON.parse(fs.readFileSync(path.join(root, 'data/levels.json'), 'utf8'));
export const dictionary = new Set(fs.readFileSync(path.join(root, 'data/words.txt'), 'utf8').split('\n').filter(Boolean));

let failures = 0;
export function check(cond, msg) {
  if (!cond) {
    failures++;
    console.error('FAIL', msg);
  }
}
export function done(name) {
  if (failures) {
    console.error(`${name}: ${failures} failure(s)`);
    process.exit(1);
  }
  console.log(`${name}: ok`);
}

// Spell a word by tapping, for each letter, a tile of that letter with uses still available.
export function spell(level, word) {
  level.clear();
  for (const ch of word) {
    const tile = level.tiles.find((t) => t.letter === ch && level.available(t.id) > 0);
    if (!tile) return false;
    level.tap(tile.id);
  }
  return true;
}
