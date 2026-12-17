"""Generate Letterfield's levels.

usage: python -I tools/gen_levels.py [count] [seed]

Reads tools/pools/answers.txt and tools/pools/words.txt (see build_words.py) and writes
data/levels.json and data/words.txt.

A level is a set of answer words that all draw on the same few letters. The letters are dealt
onto tiles; each tile says how many times its letter can still be used, and the counts add up
to exactly the letters the answers need, so every use of every tile is part of the solution.
"""
import json
import math
import os
import random
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COUNT = int(sys.argv[1]) if len(sys.argv) > 1 else 600
SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 20261216
MAX_TILES = 12
MAX_USES = 3

rng = random.Random(SEED)

answers = {}
with open(os.path.join(ROOT, "tools/pools/answers.txt")) as f:
    for line in f:
        w, t = line.split()
        answers[w] = int(t)
with open(os.path.join(ROOT, "tools/pools/words.txt")) as f:
    valid = [w.strip() for w in f if w.strip()]
valid_set = set(valid)

by_letters = {}
for w in answers:
    by_letters.setdefault(frozenset(w), []).append(w)


def schedule(n):
    """Words per level, longest word length, distinct letters, for level n (1-based)."""
    pos = (n - 1) % 50  # place inside its field: each field starts a touch easier
    ease = 1 if pos < 3 else 0
    if n <= 3:
        return 3, 4, (3, 4)
    if n <= 10:
        return 4, 4, (4, 4)
    if n <= 25:
        return 5 - ease, 5, (4, 5)
    if n <= 60:
        return 6 - ease, 5, (5, 5)
    if n <= 120:
        return 6 - ease, rng.choice((5, 6)), (5, 6)
    if n <= 200:
        return 7 - ease, 6, (5, 6)
    if n <= 320:
        return rng.choice((7, 8)) - ease, rng.choice((6, 6, 7)), (5, 7)
    return 8 - ease, rng.choice((6, 7, 7)), (6, 7)


LEN_WEIGHTS = {3: 4, 4: 5, 5: 4, 6: 2, 7: 1}


def related(a, b):
    """True when one word is the other plus a short ending (rule/rules, ten/tent)."""
    if len(a) > len(b):
        a, b = b, a
    return b.startswith(a) and len(b) - len(a) <= 2


uses = Counter()  # how often each word has been an answer so far


def pick_weighted(cands, recent, tier_pref):
    weights = []
    for w in cands:
        wt = 6.0 if answers[w] == 10 else 1.0
        if answers[w] != 10:
            wt *= tier_pref
        if w in recent:
            wt *= 0.03
        wt *= 0.55 ** uses[w]
        weights.append(wt)
    return rng.choices(cands, weights=weights, k=1)[0]


def make_tiles(budget):
    total = sum(budget.values())
    target = max(len(budget), min(MAX_TILES, math.ceil(total / 2.3)))
    tiles = []
    for letter, b in budget.items():
        k = math.ceil(b / MAX_USES)
        base, extra = divmod(b, k)
        tiles += [[letter, base + (1 if i < extra else 0)] for i in range(k)]
    while len(tiles) < target:
        tiles.sort(key=lambda t: -t[1])
        if tiles[0][1] < 2:
            break
        letter, c = tiles[0]
        tiles[0] = [letter, c - c // 2]
        tiles.append([letter, c // 2])
    if len(tiles) > MAX_TILES:
        return None
    rng.shuffle(tiles)
    return tiles


def formable(word, budget):
    need = Counter(word)
    return all(budget.get(ch, 0) >= c for ch, c in need.items())


def make_level(n, used_seeds, recent):
    k, longest, (dmin, dmax) = schedule(n)
    tier_pref = 0.15 if n <= 60 else 0.35 if n <= 200 else 0.6
    seeds = [w for w in answers if len(w) == longest and dmin <= len(set(w)) <= dmax
             and w not in used_seeds and (answers[w] == 10 or n > 30)]
    for _ in range(400):
        seed = pick_weighted(seeds, recent, tier_pref)
        letters = set(seed)
        cands = [w for key, ws in by_letters.items() if key <= letters for w in ws
                 if w != seed and len(w) <= longest]
        if len(cands) < k + 3:
            continue
        chosen = [seed]
        lengths = [L for L in range(3, longest + 1)]
        for _ in range(k - 1):
            # pick a length, then a word of that length (fall back to any length)
            pool = []
            for _try in range(6):
                L = rng.choices(lengths, weights=[LEN_WEIGHTS[x] for x in lengths], k=1)[0]
                pool = [w for w in cands if len(w) == L and w not in chosen
                        and not any(related(w, c) for c in chosen)]
                if pool:
                    break
            if not pool:
                pool = [w for w in cands if w not in chosen and not any(related(w, c) for c in chosen)]
            if not pool:
                break
            chosen.append(pick_weighted(pool, recent, tier_pref))
        if len(chosen) < k:
            continue
        budget = Counter()
        for w in chosen:
            budget.update(w)
        if sum(budget.values()) > MAX_TILES * MAX_USES:
            continue
        # every letter of the seed must be needed (it is: the seed uses all of them)
        tiles = make_tiles(budget)
        if tiles is None:
            continue
        # row order: short words on top, random inside a length
        rng.shuffle(chosen)
        chosen.sort(key=len)
        extra = sum(1 for w in valid if w not in chosen and len(w) <= 8 and formable(w, budget))
        return {"w": chosen, "t": tiles, "x": extra}, seed
    raise RuntimeError(f"could not build level {n}")


levels = []
used_seeds = set()
recent_list = []
for n in range(1, COUNT + 1):
    level, seed = make_level(n, used_seeds, set(recent_list))
    used_seeds.add(seed)
    uses.update(level["w"])
    recent_list = (recent_list + level["w"])[-120:]
    levels.append(level)

out = os.path.join(ROOT, "data")
os.makedirs(out, exist_ok=True)
with open(os.path.join(out, "levels.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps({"w": l["w"], "t": l["t"]}, separators=(",", ":")) for l in levels) + "\n]\n")
with open(os.path.join(out, "words.txt"), "w") as f:
    f.write("\n".join(valid) + "\n")

# a short report for checking the curve
for n in (1, 2, 3, 5, 10, 20, 40, 60, 100, 150, 200, 300, 400, 500, 600):
    if n <= len(levels):
        l = levels[n - 1]
        print(f"{n:4d}  words={len(l['w'])}  letters={sum(c for _, c in l['t']):2d}  tiles={len(l['t']):2d}  extra={l['x']:3d}  {' '.join(l['w'])}")
