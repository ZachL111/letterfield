# Letterfield

A quiet word puzzle for the phone or the computer. Each level shows a few rows of empty boxes and a tray of letter tiles. Spell words with the tiles to fill every row.

**Play:** https://zachl111.github.io/letterfield/

## How to play

- Each row of boxes is a hidden word. Fill every row to finish the level.
- Tap letters to spell a word, or slide a finger across them. A right word drops into its row.
- The dots on a tile show how many more times that letter can be used. The dots add up to exactly the letters the rows need, so they also tell you what is left.
- **Hint** shows one letter and is always free. Tap a row first to get a hint for that word.
- **Shuffle** moves the tiles around for a fresh look.
- Real words that are not in the rows count as extra words (the star). They don't use up any letters.
- There is no timer, no ads and nothing to buy. Progress is saved on the device.

There are 600 levels in 12 fields of 50. Each field has its own photograph, and the levels slowly get longer.

## Put it on the home screen

On Android in Chrome: open the link, tap the **⋮** menu, then **Add to Home screen** (or **Install app**). It then opens full screen like an app and works without a connection after the first visit.

On an iPhone in Safari: tap **Share**, then **Add to Home Screen**.

## Running it locally

It is a plain static site with no build step.

```sh
npm install          # only needed for the tests and screenshot tools
npm start            # serves http://127.0.0.1:8765
npm test             # checks all 600 levels and the game rules
node tests/e2e.mjs   # plays the real page in a headless browser
```

The levels in `data/levels.json` come from `tools/gen_levels.py`, which picks common words from the word pools in `tools/pools/` (built by `tools/build_words.py` from SCOWL and screened to keep the answers friendly).

## Credits

- Photographs from Wikimedia Commons; each photographer and license is listed in the game (open the Menu, then Photo and font credits) and in `assets/photos/credits.json`.
- Type: [Zilla Slab](https://github.com/mozilla/zilla-slab) and [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/), both under the SIL Open Font License (`licenses/`).
- Words: [SCOWL](http://wordlist.aspell.net/), copyright Kevin Atkinson and contributors (`licenses/SCOWL-Copyright.txt`).
