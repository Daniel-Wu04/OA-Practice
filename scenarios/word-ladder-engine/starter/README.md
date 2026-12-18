# Word Ladder Engine

The engine behind a word ladder puzzle game: dictionaries, move checking, a solver and a small command-line front end. Plain Node.js (CommonJS), no server.

## The game

A word ladder turns a start word into a target word one letter at a time:

```
cold -> cord -> card -> ward -> warm
```

- Every move changes exactly one letter. Letters are not added, removed or moved, so every word in a ladder has the same length.
- Every word after the start must be in the dictionary. The start word does not have to be.
- Shorter ladders are better. A puzzle's *par* is the number of moves in the shortest ladder.

## Project layout

| Path | What it holds |
| --- | --- |
| `src/words.js` | Word helpers: normalising, checking and comparing words |
| `src/dictionary.js` | `Dictionary`: loads a word list and answers lookups |
| `src/moves.js` | `validateMove` and `validateLadder` |
| `src/solver.js` | `solveLadder`: the shortest ladder between two words |
| `src/game.js` | `LadderGame`: one round of the game (moves, undo, hints, par) |
| `src/format.js` | Text for ladders, rejected moves and game status |
| `src/config.js` | Where the dictionary files live |
| `src/cli.js` | Command-line front end |
| `src/index.js` | The public API |
| `data/small.txt` | A small hand-made dictionary (about 100 words) |
| `data/large.txt` | A large generated dictionary (about 47,000 made-up words) |
| `tests/` | One test file per stage: `stage1.test.js`, `stage2.test.js`, `stage3.test.js` |

## Dictionary format

Plain UTF-8 text, one word per line.

- Lines starting with `#` are comments. Blank lines are ignored.
- Surrounding whitespace is ignored, and words are case-insensitive: `Cold` and `cold` are the same word. The engine stores and returns words in lower case.
- An entry with anything other than the letters a-z (for example `ice-cream` or `don't`) is skipped and counted in `dictionary.skipped`.
- A word listed more than once counts once.
- Windows (CRLF) line endings are accepted.

## Running

Run the tests with the **Run tests** button.

```
node src/cli.js info                  # what the dictionary holds
node src/cli.js check cold cord card  # check a ladder
node src/cli.js solve cold warm       # shortest ladder, small dictionary
node src/cli.js solve cold warm --dict large
node src/cli.js play cold warm        # play a puzzle in the terminal
```

## Your task

Work through the stages in order; the current stage is shown in the app. Each stage has its own test file in `tests/`.

Do not edit this README, anything in `tests/` or anything in `data/`.
