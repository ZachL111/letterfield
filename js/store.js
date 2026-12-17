// Progress and settings, kept in this browser's local storage.
const KEY = 'letterfield.v2';
const DEFAULTS = { done: 0, cur: null, extras: 0, sound: true, buzz: true, helped: false };

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    const p = { ...DEFAULTS, ...saved };
    p.done = Math.max(0, p.done | 0);
    p.extras = Math.max(0, p.extras | 0);
    return p;
  } catch (e) {
    return { ...DEFAULTS };
  }
}

export function save(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch (e) {
    // private mode or a full disk: the game still plays, it just won't remember
  }
}

// Ask the browser not to clear this site's storage when space runs low.
export function keep() {
  try {
    navigator.storage?.persist?.();
  } catch (e) {
    /* not supported */
  }
}
