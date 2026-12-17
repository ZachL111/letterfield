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

// Swipe a word: walk any chain of live, touching tiles that spells it.
export function swipe(level, word) {
  const path = level.findPath(word);
  if (!path) return false;
  level.start(path[0]);
  for (const c of path.slice(1)) if (level.extend(c) !== 'add') return false;
  return true;
}
