// The rules of a Letterfield level, kept apart from the page so they can be tested on their own.
//
// A level is a list of answer words (one per row) and a set of letter tiles. Each tile can be
// used a limited number of times; the counts add up to exactly the letters the answers need.
// Spelling an answer uses up its letters. Spelling another real word counts as an extra word
// and uses nothing, so the player can never paint themselves into a corner.

export class Level {
  constructor(def, dictionary, saved = null) {
    this.answers = def.w.slice();
    this.tiles = def.t.map(([letter, uses], id) => ({ id, letter, uses, left: uses }));
    this.dictionary = dictionary;
    this.solved = new Array(this.answers.length).fill(false);
    this.revealed = this.answers.map((w) => new Array(w.length).fill(false));
    this.extras = [];
    this.selection = [];
    // positions[id] = cell in the tray grid
    this.cells = def.t.length;
    this.positions = this.tiles.map((t) => t.id);
    if (saved) this.restore(saved);
  }

  // ---- reading state -------------------------------------------------------------------
  get word() {
    return this.selection.map((id) => this.tiles[id].letter).join('');
  }

  pending(id) {
    let n = 0;
    for (const s of this.selection) if (s === id) n++;
    return n;
  }

  available(id) {
    return this.tiles[id].left - this.pending(id);
  }

  get complete() {
    return this.solved.every(Boolean);
  }

  get lettersLeft() {
    return this.tiles.reduce((n, t) => n + t.left, 0);
  }

  rowFor(word) {
    return this.answers.indexOf(word);
  }

  // ---- spelling ----------------------------------------------------------------------
  tap(id) {
    if (!this.tiles[id] || this.available(id) <= 0) return false;
    if (this.selection.length >= 8) return false;
    this.selection.push(id);
    return true;
  }

  pop() {
    return this.selection.pop();
  }

  clear() {
    this.selection = [];
  }

  // Should the current word go in on its own, without pressing the check button?
  // Yes when it is an answer still to find and no longer answer still to find begins with it.
  shouldAutoSubmit() {
    const w = this.word;
    if (w.length < 3) return false;
    const row = this.rowFor(w);
    if (row < 0 || this.solved[row]) return false;
    return !this.answers.some((a, i) => !this.solved[i] && a !== w && a.startsWith(w));
  }

  // Try the current word. Returns what happened; the selection is cleared in every case
  // except 'short' (fewer than three letters), so the player can keep going.
  submit() {
    const w = this.word;
    if (w.length < 3) return { kind: 'short', word: w };
    const used = this.selection.slice();
    this.selection = [];
    const row = this.rowFor(w);
    if (row >= 0) {
      if (this.solved[row]) return { kind: 'again', word: w, row };
      for (const id of used) this.tiles[id].left--;
      this.solved[row] = true;
      return { kind: 'answer', word: w, row, used };
    }
    if (this.dictionary.has(w)) {
      if (this.extras.includes(w)) return { kind: 'extra-again', word: w };
      this.extras.push(w);
      return { kind: 'extra', word: w };
    }
    return { kind: 'miss', word: w };
  }

  // ---- help --------------------------------------------------------------------------
  // Show one more letter. Goes to the given row if it still has a hidden letter, otherwise to
  // the unsolved row with the fewest hidden letters (the top one on a tie). A row with every
  // letter shown counts as found and uses up its letters.
  hint(preferRow = -1) {
    const hidden = (i) => this.revealed[i].filter((r) => !r).length;
    let row = -1;
    if (preferRow >= 0 && !this.solved[preferRow] && hidden(preferRow) > 0) row = preferRow;
    if (row < 0) {
      let best = Infinity;
      this.answers.forEach((_, i) => {
        if (this.solved[i]) return;
        const h = hidden(i);
        if (h > 0 && h < best) {
          best = h;
          row = i;
        }
      });
    }
    if (row < 0) return null;
    const pos = this.revealed[row].indexOf(false);
    this.revealed[row][pos] = true;
    const result = { kind: 'hint', row, pos, letter: this.answers[row][pos] };
    if (this.revealed[row].every(Boolean)) {
      this.selection = [];
      const used = this.spendWord(this.answers[row]);
      this.solved[row] = true;
      result.solvedRow = row;
      result.used = used;
    }
    return result;
  }

  // Take a word's letters from the tiles with the most uses left.
  spendWord(word) {
    const used = [];
    for (const ch of word) {
      const tile = this.tiles
        .filter((t) => t.letter === ch && t.left > 0)
        .sort((a, b) => b.left - a.left)[0];
      if (!tile) throw new Error(`no tile left for ${ch}`);
      tile.left--;
      used.push(tile.id);
    }
    return used;
  }

  shuffle(random = Math.random) {
    const live = this.tiles.filter((t) => t.left > 0).map((t) => t.id);
    const cells = Array.from({ length: this.cells }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    live.forEach((id, k) => {
      this.positions[id] = cells[k];
    });
    this.selection = [];
  }

  // ---- saving ------------------------------------------------------------------------
  save() {
    return {
      s: this.solved.map((b) => (b ? 1 : 0)),
      r: this.revealed.map((row) => row.map((b) => (b ? 1 : 0)).join('')),
      e: this.extras.slice(),
      l: this.tiles.map((t) => t.left),
      p: this.positions.slice(),
    };
  }

  restore(saved) {
    try {
      if (saved.s?.length === this.answers.length) this.solved = saved.s.map(Boolean);
      if (saved.r?.length === this.answers.length)
        this.revealed = saved.r.map((str, i) =>
          str.length === this.answers[i].length ? [...str].map((c) => c === '1') : new Array(this.answers[i].length).fill(false));
      if (Array.isArray(saved.e)) this.extras = saved.e.filter((w) => typeof w === 'string');
      if (saved.l?.length === this.tiles.length) saved.l.forEach((n, i) => (this.tiles[i].left = Math.max(0, Math.min(this.tiles[i].uses, n | 0))));
      if (saved.p?.length === this.tiles.length) this.positions = saved.p.slice();
      // if the save and the tile counts disagree, rebuild the counts from the solved rows
      const need = {};
      this.answers.forEach((w, i) => {
        if (!this.solved[i]) for (const ch of w) need[ch] = (need[ch] || 0) + 1;
      });
      const have = {};
      for (const t of this.tiles) have[t.letter] = (have[t.letter] || 0) + t.left;
      const ok = Object.keys({ ...need, ...have }).every((ch) => (need[ch] || 0) === (have[ch] || 0));
      if (!ok) {
        for (const t of this.tiles) t.left = t.uses;
        this.answers.forEach((w, i) => this.solved[i] && this.spendWord(w));
      }
    } catch (e) {
      // a broken save just means starting the level fresh
      this.solved.fill(false);
      this.revealed = this.answers.map((w) => new Array(w.length).fill(false));
      this.extras = [];
      for (const t of this.tiles) t.left = t.uses;
      this.positions = this.tiles.map((t) => t.id);
    }
  }
}

// Fields are 50 levels each.
export const LEVELS_PER_FIELD = 50;
export const fieldOf = (n) => Math.floor((n - 1) / LEVELS_PER_FIELD);
