# word-ladder-engine — grader notes (spoilers)

Meta-style scenario: three test-gated stages in one small codebase (9 files in `src/`). Every stage allows the AI assistant.

## Stage 1 — the planted bug

**Where:** `countLetterDifferences` in `src/words.js`.

```js
const shared = a.length < b.length ? a.length : b.length;
const last = shared - 1;
for (let i = 0; i < last; i += 1) {   // starter: never compares the final letter
for (let i = 0; i <= last; i += 1) {  // reference fix (or: i < shared)
```

`last` is the last index, so `<` skips the final letter. Effects through `validateMove` (and `isOneLetterApart`):

- A move that changes only the **last** letter counts 0 differences and is rejected as `not-one-letter` (`cold -> colt`).
- A move that changes the last letter **and** one other counts 1 and is wrongly accepted (`cord -> work`).

Failing visible tests on the starter (2 of 5):

- `move validator accepts a move that changes one letter`: fails on `cold -> colt`.
- `move validator rejects a move that changes more than one letter`: fails on `cord -> work`.

The other assertions pass because they change the first or a middle letter. The loader (`src/dictionary.js`: comments, blanks, case, whitespace, CRLF, invalid entries, duplicates) is correct; time spent "fixing" it is a red herring. A good candidate reads the failing assertion, traces `validateMove -> countLetterDifferences`, and can say why only last-letter moves are affected. The bug also breaks any stage-2 solver built on `isOneLetterApart`, and the stage-2 test "every step is a valid move" uses `validateLadder`, so skipping stage 1 shows up again in stage 2.

## Stage 2 — intended solution

Breadth-first search (BFS) from `start` over words of the target's length:

1. Normalise both words (`normalizeWord`). Apply the rule checks in order: target not in dictionary -> `null`; different lengths -> `null`; same word -> `[target]`.
2. Queue = `[start]`, `parents = Map(start -> null)`. For each dequeued word, visit its neighbours **in alphabetical order**; the first time a word is seen, record its parent and enqueue it. Stop when the target is discovered and rebuild the ladder from the parent links.
3. Queue exhausted -> `null`.

**Why the tie rule holds:** BFS reaches every word first by a shortest ladder. With neighbours visited alphabetically and the first parent kept, each layer of the queue is ordered by the ladders that reach it, so the ladder rebuilt for the target is the alphabetically first among the shortest ones (induction on the layer). Neighbour order is the whole trick. The dictionary file is not in alphabetical order, but `Dictionary.wordsOfLength(n)` is.

**Natural stage-2 version (passes stage 2, too slow for stage 3):** for each dequeued word, scan `dictionary.wordsOfLength(n)` and keep the words where `isOneLetterApart(word, other)`. Because `wordsOfLength` is sorted, ties come out right for free.

- Time O(V · N · L): V words dequeued, N words of that length, L letters per comparison. Worst case (unreachable target) O(N² · L). Space O(N).

Reference: `reference/src/solver.js` (about 100 lines with comments).

## Stage 3 — intended solution

`data/large.txt` has 47,000 words; 34,000 have five letters. The stage-2 scan is O(N) per dequeued word, so a search that explores the largest five-letter component (17,872 words) costs about 17,872 × 34,000 comparisons.

Accepted approaches (either passes easily):

- **Generate candidates instead of scanning:** for each position, try the 25 other letters, keep the candidates that are in a `Set` of same-length words (or pass `dictionary.has`), then **sort** them. O(25 · L) lookups per dequeued word, each building an L-letter string: time O(V · 25 · L²), space O(N). This is the reference.
- **Wildcard-pattern index:** map `c*ld -> [bold, cold, gold, hold]`, built once per dictionary and length (O(N · L) time and space) and cached, e.g. on the `Dictionary` instance or in a `WeakMap`. Neighbours = union of the word's L buckets, sorted.

**How the time limit works.** Jest's per-test timeout does not fail a synchronous test: a synchronous test that runs far past its timeout still passes (checked on Jest 30.5.2). So each stage-3 test runs several queries through `solveWithinTimeLimit`, which checks `performance.now()` after every query and throws `Time limit of 2000 ms used up: <ms> ms after <k> of <n> queries`. Because the check runs between queries, a slow solver costs at most about one query past the limit. The Jest timeout (20 s) is only a backstop.

The three tests: three long ladders (11 to 13 moves, exact ladders, so the tie rule is checked at scale); three unreachable targets (`later -> order`, `toner -> ender`, `fadur -> inter`; each start sits in the largest component, so the search has to exhaust it); and 24 shorter four- and five-letter queries (lengths and validity checked).

Measured with Jest on this machine (Apple Silicon, Node 24); the limit is 2,000 ms per test:

| Solver | long ladders | not connected | batch of 24 | stage-3 file |
| --- | --- | --- | --- | --- |
| Reference (substitution into a `Set`, sorted) | ~280 ms | ~260 ms | ~135 ms | passes |
| Substitution with `dictionary.has` and `queue.shift()` (fair, slower) | ~400 ms | ~395 ms | ~200 ms | passes |
| Stage-2 scan using `isOneLetterApart` | stops at 7.8 s after 1 query | 10.5 s after 1 | 3.2 s after 16 | 3/3 fail, ~22 s run |
| Stage-2 scan with an inline early-exit `charCodeAt` comparison | 2.6 s after 1 | 2.8 s after 1 | 2.3 s after 20 | 3/3 fail |
| All pairs compared once (O(N²)), then cached | 2.2–2.4 s after 1 | 16 ms | 67 ms | 1/3 fail |

The last row is the soft spot: the O(N²) build costs about 2.2–2.4 s here, so it fails the first test only by a small margin and could pass on a much faster machine. It still fails the stage-3 gate on this machine (three runs out of three).

**Jest quirk worth knowing:** inside Jest's sandbox, `Math.min` in a hot loop ran about 8x slower than in plain Node (0.43 s vs 3.4 s for 34 million calls), so the starter helpers avoid it. A candidate whose solver calls `Math.min`/`Math.max` per comparison will see a much slower stage-2 scan in the app than in a terminal.

**Traps in stage 3:**

- Generating candidates position by position (`bold, gold, ..., cord, colt`) is not alphabetical. Without a sort the tie rule breaks: all three long-ladder queries, stage-2 `cold -> warm` and `cat -> dog` catch it.
- Bidirectional BFS is fast but does not give the alphabetically first ladder without extra work; plain backward BFS (from the target) fails the hidden later-rung tie test.
- Caching an index keyed only by dictionary (not by word length), or rebuilding an O(N²) structure per call.

Good discussion points: why BFS and not DFS; why alphabetical neighbour order makes the tie rule hold; cost per dequeued word before and after; memory of a cached index versus a per-call `Set`; how they measured the speed-up.

## Common wrong approaches (all stages)

- DFS or a greedy "change a letter toward the target" walk: valid ladders, not shortest. Hidden `cold -> mild` catches it.
- Iterating the dictionary in file order (`for (const w of dictionary)`) or unsorted neighbours: wrong ties.
- Returning `[start]` for `start === target` before checking that the target is in the dictionary: hidden `cole -> cole` catches it.
- Scanning all words (not just one length) with `countLetterDifferences(...) === 1`, which compares only the shared positions: jumps between lengths. Hidden `cord -> colds` catches it.
- A shortcut "if the current word is one letter from the target, finish" without checking the target is in the dictionary: hidden `cold -> cole` catches it.
- `Array.includes` for the visited set, or other per-step O(N) work: slow, fails stage 3.

## Hidden tests (`hidden-tests/tests/edge-cases.hidden.test.js`, small dictionary)

All five fail on the starter (the stub throws) and pass on the reference.

1. **Same word:** `cold -> cold` and `COLD -> cold` return `['cold']` (rule 3.3, with case-insensitivity).
2. **Target not in the dictionary:** `cold -> cole` and `cole -> cole` return `null` (rule 3.1 comes before 3.3).
3. **Different lengths:** `cord -> colds` and `cat -> cold` return `null`. `cord` and `colds` differ in one of their shared positions, so a length-blind neighbour test would return a two-word "ladder".
4. **Tie decided at a later rung:** `cold -> farm` has six shortest ladders; the expected one is `cold cord card hard harm farm`. A backward search from the target (alphabetical neighbours, then reversed) returns `cold cord cork fork form farm`.
5. **Detour:** `cold -> mild` differs in two letters but needs seven moves (`cold hold hole pole pale male mile mild`); greedy or DFS approaches fail.

## Data files

- `data/small.txt`: 107 distinct words (lengths 3, 4, 5), hand-made, deliberately not alphabetical, with comments, blank lines, mixed case, leading spaces, a duplicate and 3 skipped entries (`co-op`, `don't`, `ice-cream`). Expected ladders were checked against a brute-force enumeration of all shortest ladders.
- `data/large.txt`: 47,000 made-up words (5,000 × 4 letters, 34,000 × 5, 6,000 × 6, 2,000 × 7), generated once by a seeded script (mulberry32, seed 20261010) from consonant/vowel templates and shuffled. The generator is not part of the scenario. Five-letter graph: largest component 17,872 words, then 10,456 and 1,983; 2,583 isolated words. `later`, `toner` and `fadur` are in the largest component; `order`, `ender` and `inter` are in the vowel-initial one. Stage-3 expected ladders come from the reference and were confirmed by an independent method (distances from the target, then the alphabetically smallest step toward it); batch lengths were confirmed by the stage-2 scan.
