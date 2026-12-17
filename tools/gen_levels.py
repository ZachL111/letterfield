"""Generate Letterfield's levels.

usage: python -I tools/gen_levels.py [count] [seed]

Reads tools/pools/answers.txt and tools/pools/words.txt (see build_words.py) and writes
data/levels.json and data/words.txt.

A level is a small grid of letter tiles and a set of answer words. Every answer can be spelled
along exactly one chain of tiles that touch side by side (up, down, left or right), using each
tile at most once. Every tile lies on at least one answer's chain, so the number on a tile is
how many answers still to find go through it, and the numbers add up to the empty boxes.
"""
import json
import os
import random
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COUNT = int(sys.argv[1]) if len(sys.argv) > 1 else 600
SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 20261216
rng = random.Random(SEED)

answers = {}
with open(os.path.join(ROOT, "tools/pools/answers.txt")) as f:
    for line in f:
        w, t = line.split()
        answers[w] = int(t)
with open(os.path.join(ROOT, "tools/pools/words.txt")) as f:
    valid = [w.strip() for w in f if w.strip()]

# letter weights for filling cells, from the common words
LETTERS = Counter()
for w in answers:
    LETTERS.update(w)
LETTER_KEYS = list(LETTERS)
LETTER_WTS = [LETTERS[k] for k in LETTER_KEYS]


def build_trie(words):
    root = {}
    for w in words:
        node = root
        for ch in w:
            node = node.setdefault(ch, {})
        node["$"] = True
    return root


TRIE = build_trie(valid)


def adjacency(cols, rows):
    adj = []
    for i in range(cols * rows):
        r, c = divmod(i, cols)
        nb = []
        if c > 0:
            nb.append(i - 1)
        if c < cols - 1:
            nb.append(i + 1)
        if r > 0:
            nb.append(i - cols)
        if r < rows - 1:
            nb.append(i + cols)
        adj.append(nb)
    return adj


ADJ = {shape: adjacency(*shape) for shape in [(3, 3), (4, 2), (4, 3)]}


def find_words(grid, shape, maxlen=8):
    """Every word spellable along a chain of touching tiles: word -> {frozenset(cells): path}."""
    adj = ADJ[shape]
    found = {}
    path = []

    def dfs(cell, node, word):
        nxt = node.get(grid[cell])
        if nxt is None:
            return
        path.append(cell)
        word += grid[cell]
        if "$" in nxt and len(word) >= 3:
            found.setdefault(word, {}).setdefault(frozenset(path), tuple(path))
        if len(word) < maxlen:
            for nb in adj[cell]:
                if nb not in path:
                    dfs(nb, nxt, word)
        path.pop()

    for c in range(len(grid)):
        dfs(c, TRIE, "")
    return found


def random_path(shape, length, grid=None, word=None):
    """A random chain of touching cells; with grid and word, it may only cross cells that are empty
    or already hold the same letter."""
    adj = ADJ[shape]
    n = shape[0] * shape[1]
    for _ in range(60):
        start = rng.randrange(n)
        if grid is not None and grid[start] not in (None, word[0]):
            continue
        path = [start]
        ok = True
        while len(path) < length:
            opts = [c for c in adj[path[-1]] if c not in path and (grid is None or grid[c] in (None, word[len(path)]))]
            if not opts:
                ok = False
                break
            path.append(rng.choice(opts))
        if ok:
            return path
    return None


def schedule(n):
    """(grid shape, rows, longest word, highest tile number) for level n."""
    pos = (n - 1) % 50
    ease = 1 if pos < 3 else 0
    if n <= 2:
        return (3, 3), 3, 3, 2
    if n <= 5:
        return (3, 3), 4, 4, 3
    if n <= 10:
        return rng.choice([(3, 3), (4, 2)]), 5, rng.choice((4, 5)), 3
    if n <= 25:
        return rng.choice([(3, 3), (4, 2), (4, 3)]), rng.choice((5, 6)) - ease, 5, 3
    if n <= 60:
        return rng.choice([(3, 3), (4, 2), (4, 3), (4, 3)]), rng.choice((6, 7)) - ease, rng.choice((5, 6)), 3
    if n <= 150:
        return rng.choice([(4, 2), (4, 3), (4, 3), (3, 3)]), 7 - ease, rng.choice((5, 6)), 4
    if n <= 300:
        return rng.choice([(4, 3), (4, 3), (4, 2)]), rng.choice((7, 8)) - ease, rng.choice((5, 6, 6)), 4
    return (4, 3), 8 - ease, rng.choice((5, 6, 6, 7)), 4


LEN_WEIGHTS = {3: 5, 4: 5, 5: 3, 6: 2, 7: 1}


def related(a, b):
    if len(a) > len(b):
        a, b = b, a
    return b.startswith(a) and len(b) - len(a) <= 2


uses = Counter()


def weight(w, recent, tier_pref):
    wt = 6.0 if answers[w] == 10 else tier_pref
    if w in recent:
        wt *= 0.05
    wt *= 0.6 ** uses[w]
    wt *= LEN_WEIGHTS.get(len(w), 1)
    return wt


def choose(found, shape, k, longest, cap, recent, tier_pref):
    n = shape[0] * shape[1]
    cands = {}
    for w, sets in found.items():
        if w in answers and len(sets) == 1 and 3 <= len(w) <= longest:
            cands[w] = next(iter(sets.values()))
    if len(cands) < k:
        return None
    longs = [w for w in cands if len(w) == longest]
    if not longs:
        return None
    count = [0] * n
    chosen = []

    def can_add(w):
        if w in chosen or any(related(w, c) for c in chosen):
            return False
        return all(count[c] < cap for c in cands[w])

    def add(w):
        chosen.append(w)
        for c in cands[w]:
            count[c] += 1

    seed = rng.choices(longs, weights=[weight(w, recent, tier_pref) for w in longs])[0]
    add(seed)
    # cover every tile
    while 0 in count and len(chosen) < k:
        pool = [w for w in cands if can_add(w) and any(count[c] == 0 for c in cands[w])]
        if not pool:
            return None
        gains = [sum(1 for c in cands[w] if count[c] == 0) for w in pool]
        wts = [weight(w, recent, tier_pref) * (g ** 1.5) for w, g in zip(pool, gains)]
        add(rng.choices(pool, weights=wts)[0])
    if 0 in count:
        return None
    while len(chosen) < k:
        pool = [w for w in cands if can_add(w)]
        if not pool:
            return None
        add(rng.choices(pool, weights=[weight(w, recent, tier_pref) for w in pool])[0])
    return chosen, cands


def make_level(n, recent):
    shape, k, longest, cap = schedule(n)
    tier_pref = 0.12 if n <= 60 else 0.3 if n <= 200 else 0.5
    cells = shape[0] * shape[1]
    seeds = [w for w in answers if len(w) == longest and len(w) <= cells and (answers[w] == 10 or n > 40)]
    others = [w for w in answers if 3 <= len(w) <= min(5, longest) and answers[w] == 10]
    if cells == 9 and k > 6:
        k = 6
    for attempt in range(6000):
        if attempt and attempt % 1500 == 0:
            # relax a little rather than fail: one row fewer, then one more use per tile
            k, cap = (max(3, k - 1), cap) if attempt == 1500 else (k, cap + 1)
        grid = [None] * cells
        seed = rng.choices(seeds, weights=[weight(w, recent, tier_pref) for w in seeds])[0]
        p = random_path(shape, len(seed))
        if p is None:
            continue
        for i, c in enumerate(p):
            grid[c] = seed[i]
        # thread one or two more common words through, sharing letters where they match
        for _ in range(rng.choice((1, 2, 2, 3))):
            w = rng.choice(others)
            q = random_path(shape, len(w), grid, w)
            if q:
                for i, c in enumerate(q):
                    grid[c] = w[i]
        for c in range(cells):
            if grid[c] is None:
                grid[c] = rng.choices(LETTER_KEYS, weights=LETTER_WTS)[0]
        found = find_words(grid, shape)
        pick = choose(found, shape, k, longest, cap, recent, tier_pref)
        if not pick:
            continue
        chosen, cands = pick
        chosen.sort(key=lambda w: (len(w), w))
        extras = sum(1 for w in found if w not in chosen)
        return {
            "g": [shape[0], shape[1]],
            "c": "".join(grid),
            "w": chosen,
            "r": [list(cands[w]) for w in chosen],
            "x": extras,
        }
    raise RuntimeError(f"could not build level {n}")


levels = []
recent_list = []
for n in range(1, COUNT + 1):
    level = make_level(n, set(recent_list))
    uses.update(level["w"])
    recent_list = (recent_list + level["w"])[-100:]
    levels.append(level)

out = os.path.join(ROOT, "data")
os.makedirs(out, exist_ok=True)
with open(os.path.join(out, "levels.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps({k: l[k] for k in ("g", "c", "w", "r")}, separators=(",", ":")) for l in levels) + "\n]\n")
with open(os.path.join(out, "words.txt"), "w") as f:
    f.write("\n".join(valid) + "\n")

for n in (1, 2, 3, 5, 8, 10, 15, 25, 40, 60, 100, 150, 200, 300, 400, 500, 600):
    if n <= len(levels):
        l = levels[n - 1]
        cols, rows = l["g"]
        g = l["c"]
        grid = "/".join(g[r * cols:(r + 1) * cols] for r in range(rows))
        print(f"{n:4d} {cols}x{rows} {grid:15s} rows={len(l['w'])} boxes={sum(map(len, l['w'])):2d} extra={l['x']:3d}  {' '.join(l['w'])}")
