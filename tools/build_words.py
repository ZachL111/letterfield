"""Build the word pools the game uses from SCOWL (http://wordlist.aspell.net/).

usage: python -I tools/build_words.py <scowl/final dir> <blocklist dir> <out dir>

Writes:
  answers.txt  common words (SCOWL sizes 10 and 20, 3 to 7 letters) that levels may use as answers,
               one per line as "word<TAB>tier" (tier 10 = most common, 20 = common)
  words.txt    every word the game accepts (SCOWL sizes 10 to 50, 3 to 8 letters)

The blocklist dir holds hard.txt (never accepted) and soft.txt (accepted, never an answer),
plus optional screen.txt (extra words kept out of answers after a manual read).
"""
import os
import re
import sys

scowl, blockdir, out = sys.argv[1:4]
WORD = re.compile(r"^[a-z]+$")


def read_size(size):
    words = set()
    for kind in ("english-words", "american-words"):
        path = os.path.join(scowl, f"{kind}.{size}")
        if os.path.exists(path):
            with open(path, encoding="latin-1") as f:
                for line in f:
                    w = line.strip()
                    if WORD.match(w):
                        words.add(w)
    return words


def read_list(name):
    path = os.path.join(blockdir, name)
    if not os.path.exists(path):
        return set()
    with open(path) as f:
        return set(f.read().split())


hard = read_list("hard.txt")
soft = read_list("soft.txt") | read_list("screen.txt") | hard

tiers = {}
for size in (10, 20, 35, 40, 50):
    for w in read_size(size):
        tiers.setdefault(w, size)

valid = sorted(w for w, t in tiers.items() if 3 <= len(w) <= 8 and w not in hard)
answers = sorted((w, t) for w, t in tiers.items() if t <= 20 and 3 <= len(w) <= 7 and w not in soft)

os.makedirs(out, exist_ok=True)
with open(os.path.join(out, "words.txt"), "w") as f:
    f.write("\n".join(valid) + "\n")
with open(os.path.join(out, "answers.txt"), "w") as f:
    f.write("".join(f"{w}\t{t}\n" for w, t in answers))
print(f"valid words: {len(valid)}  answer words: {len(answers)}")
