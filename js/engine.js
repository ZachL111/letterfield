// The rules of a Letterfield level, kept apart from the page so they can be tested on their own.
//
// A level is a small grid of letter tiles and a list of answer words, one per row. A word is
// spelled by sliding across tiles that touch side by side (up, down, left or right), each tile
// once per word. Every answer runs along one fixed chain of tiles. A tile's number is how many
// answers still to find go through it; when no remaining answer needs a tile, it is taken away
// and leaves a gap. Real words that are not answers count as extra words and change nothing.

export class Level {
  constructor(def, dictionary, saved = null) {
    this.cols = def.g[0];
    this.rows = def.g[1];
    this.letters = [...def.c];
    this.answers = def.w.slice();
    this.routes = def.r.map((r) => r.slice());
    this.dictionary = dictionary;
    this.solved = new Array(this.answers.length).fill(false);
    this.revealed = this.answers.map((w) => new Array(w.length).fill(false));
    this.extras = [];
    this.path = [];
    this.alive = new Array(this.cells).fill(true);
    if (saved) this.restore(saved);
    this.recount();
  }

  get cells() {
    return this.cols * this.rows;
  }

  // Recount every tile and take away the ones no remaining answer needs. Returns those cells.
  recount() {
    this.counts = new Array(this.cells).fill(0);
    this.answers.forEach((_, i) => {
      if (!this.solved[i]) for (const c of this.routes[i]) this.counts[c]++;
    });
    const gone = [];
    for (let c = 0; c < this.cells; c++) {
      if (this.alive[c] && this.counts[c] === 0) {
        this.alive[c] = false;
        gone.push(c);
      }
    }
    return gone;
  }

  adjacent(a, b) {
    const ra = Math.floor(a / this.cols);
    const rb = Math.floor(b / this.cols);
    return Math.abs(ra - rb) + Math.abs((a % this.cols) - (b % this.cols)) === 1;
  }

  get word() {
    return this.path.map((c) => this.letters[c]).join('');
  }

  get complete() {
    return this.solved.every(Boolean);
  }

  get total() {
    return this.counts.reduce((a, b) => a + b, 0);
  }

  // ---- swiping ---------------------------------------------------------------------------
  start(cell) {
    if (!this.alive[cell]) return false;
    this.path = [cell];
    return true;
  }

  // Move onto a tile while swiping: 'add' it, step 'back' onto the previous tile, or 'none'.
  extend(cell) {
    const p = this.path;
    if (!p.length || !this.alive[cell]) return 'none';
    const last = p[p.length - 1];
    if (cell === last) return 'none';
    if (p.length >= 2 && cell === p[p.length - 2]) {
      p.pop();
      return 'back';
    }
    if (p.includes(cell) || !this.adjacent(last, cell) || p.length >= 8) return 'none';
    p.push(cell);
    return 'add';
  }

  clear() {
    this.path = [];
  }

  // A chain of live, touching tiles that spells the word, or null.
  findPath(word) {
    const path = [];
    const walk = (cell, k) => {
      if (!this.alive[cell] || this.letters[cell] !== word[k] || path.includes(cell)) return false;
      path.push(cell);
      if (k === word.length - 1) return true;
      for (let n = 0; n < this.cells; n++) if (this.adjacent(cell, n) && walk(n, k + 1)) return true;
      path.pop();
      return false;
    };
    for (let c = 0; c < this.cells; c++) if (walk(c, 0)) return path;
    return null;
  }

  // Lift the finger: try the word on the current path. The path is cleared in every case.
  submit() {
    const w = this.word;
    const used = this.path.slice();
    this.path = [];
    if (w.length < 3) return { kind: 'short', word: w };
    const row = this.answers.indexOf(w);
    if (row >= 0) {
      if (this.solved[row]) return { kind: 'again', word: w, row };
      this.solved[row] = true;
      const gone = this.recount();
      return { kind: 'answer', word: w, row, used, gone };
    }
    if (this.dictionary.has(w)) {
      if (this.extras.includes(w)) return { kind: 'extra-again', word: w };
      this.extras.push(w);
      return { kind: 'extra', word: w };
    }
    return { kind: 'miss', word: w };
  }

  // ---- help --------------------------------------------------------------------------
  hiddenIn(row) {
    return this.revealed[row].filter((r) => !r).length;
  }

  // Show one letter. A chosen row gets it if it still has a hidden letter. Otherwise a row whose
  // first letter is still hidden gets its first letter, and once every first letter shows, the
  // row with the fewest hidden letters gets its next one. A row with every letter showing counts
  // as found.
  hint(preferRow = -1, random = Math.random) {
    const open = this.answers.map((_, i) => i).filter((i) => !this.solved[i] && this.hiddenIn(i) > 0);
    if (!open.length) return null;
    let row;
    if (open.includes(preferRow)) row = preferRow;
    else {
      const noFirst = open.filter((i) => !this.revealed[i][0]);
      if (noFirst.length) row = noFirst[Math.floor(random() * noFirst.length)];
      else row = open.reduce((best, i) => (this.hiddenIn(i) < this.hiddenIn(best) ? i : best), open[0]);
    }
    const pos = this.revealed[row].indexOf(false);
    return this.reveal([[row, pos]]);
  }

  // Show up to five letters scattered over the rows still to find.
  bigHint(count = 5, random = Math.random) {
    const spots = [];
    this.answers.forEach((w, i) => {
      if (this.solved[i]) return;
      this.revealed[i].forEach((r, k) => !r && spots.push([i, k]));
    });
    if (!spots.length) return null;
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    return this.reveal(spots.slice(0, count));
  }

  reveal(spots) {
    for (const [row, pos] of spots) this.revealed[row][pos] = true;
    const solvedRows = [];
    for (const row of new Set(spots.map((s) => s[0]))) {
      if (!this.solved[row] && this.revealed[row].every(Boolean)) {
        this.solved[row] = true;
        solvedRows.push(row);
      }
    }
    const gone = solvedRows.length ? this.recount() : [];
    if (solvedRows.length) this.path = [];
    return { kind: 'hint', spots, solvedRows, gone };
  }

  // ---- saving ------------------------------------------------------------------------
  save() {
    return {
      s: this.solved.map((b) => (b ? 1 : 0)),
      r: this.revealed.map((row) => row.map((b) => (b ? 1 : 0)).join('')),
      e: this.extras.slice(),
    };
  }

  restore(saved) {
    try {
      if (Array.isArray(saved.s) && saved.s.length === this.answers.length) this.solved = saved.s.map(Boolean);
      if (Array.isArray(saved.r) && saved.r.length === this.answers.length)
        this.revealed = saved.r.map((str, i) =>
          typeof str === 'string' && str.length === this.answers[i].length ? [...str].map((c) => c === '1') : new Array(this.answers[i].length).fill(false),
        );
      if (Array.isArray(saved.e)) this.extras = saved.e.filter((w) => typeof w === 'string');
    } catch (e) {
      this.solved = new Array(this.answers.length).fill(false);
      this.revealed = this.answers.map((w) => new Array(w.length).fill(false));
      this.extras = [];
    }
  }
}

// Fields are 50 levels each.
export const LEVELS_PER_FIELD = 50;
export const fieldOf = (n) => Math.floor((n - 1) / LEVELS_PER_FIELD);
