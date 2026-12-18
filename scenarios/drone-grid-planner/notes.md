# drone-grid-planner — grader notes (spoilers)

Meta-style, three stages in one small CommonJS codebase. Measured on an Apple Silicon laptop, Node 24, Jest 30.

## Stage 1 — the planted bug

- **Bug:** `Grid.inBounds` in `src/grid.js` mixes up rows and columns. It checks `row < this.width && col < this.height`. The correct check is `row < this.height && col < this.width`.
- **Why most tests still pass:** on a square map, or for any cell whose row and column are both below `min(width, height)`, the two checks agree. The harbor map is 12 wide by 7 high. The parser tests never call `inBounds`, and the interior-neighbour test only uses cells with row and column below 7.
- **Symptoms (the 2 failing stage-1 tests):**
  - `lists the neighbours of a cell on the east edge`: cell (3, 11). Every neighbour has column ≥ 7, so all of them count as out of bounds and the result is `[]`.
  - `never lists cells outside the map`: corner (6, 0). Its south neighbour (7, 0) passes the bounds check because 7 < width 12, so `symbolAt` reads `this.rows[7][0]` and throws `TypeError: Cannot read properties of undefined (reading '0')` in `Grid.symbolAt`.
- **Fix:** swap the two comparisons. Nothing else changes. The reference's `src/grid.js` differs from the starter only on that line.
- **Good signals:** reading the TypeError stack into `symbolAt` and then `inBounds`; noticing that the two failures share one cause; explaining why the square/small-coordinate tests pass; fixing the bounds check, not special-casing the edge (for example, guarding `rows[row]` for undefined).
- **Downstream:** if the bug is left in, stage-2 and stage-3 results on non-square maps are wrong or crash. The hidden one-row map (9 × 1) also breaks.

## Stage 2 — intended approach

- **`planRoute`:** breadth-first search (BFS) from `from` using `grid.neighbours`, which already returns cells in N, E, S, W order. Use a FIFO queue with a head index (or any O(1) dequeue) and a `cameFrom` map keyed by `cellKey`, where the first discovery wins. Walk back from `to` and reverse.
  - **Tie rule for free:** with a FIFO queue and N, E, S, W neighbour order, each BFS layer is dequeued in lexicographic order of its tree paths. So "first discoverer is the parent" gives the shortest route whose first differing move is earliest in N, E, S, W. The reference was checked against a brute-force greedy walk on 20,000 random small maps (16,515 non-null routes), with 0 mismatches.
  - **Cost:** O(V) time and memory per call, where V = cells.
  - **Guards:** return `null` if `from` or `to` is not open (`grid.isOpen` covers no-fly and off-map). Return `{ distance: 0, path: [from] }` when `from` equals `to`.
- **`nearestHub`:** BFS from `cell`, one distance ring at a time. Stop at the first ring that contains a hub and return the lowest hub id in that ring. A full BFS followed by a minimum over hubs by `(distance, id)` is also fine. O(V) per call.
- **Reference size:** `src/routePlanner.js` is 102 lines including doc comments, 69 more than the 33-line stub. `src/dispatcher.js` is 64 lines, 41 more than its stub.
- **Common wrong approaches:**
  - **DFS or "greedy towards the target":** not shortest.
  - **Own direction array in another order** (for example E, S, W, N): fails the visible tie test (`NNEE` vs `EENN`) and the harbor route, which has a real N-vs-S tie at (2, 4).
  - **BFS from the target, or bidirectional search:** different tie paths.
  - **Returning the first hub dequeued or discovered:** passes the visible tie tests but fails the hidden tie test. There, hub 2 is discovered before hub 1 at the same distance.
  - **Not checking that `from` is open:** BFS from a no-fly cell still "finds" routes through its open neighbours (hidden test).
  - **Off by one on `distance`:** `path.length` instead of `path.length - 1`.
  - **`queue.shift()`:** O(n) per dequeue. Harmless at stage-2 sizes, but worth a complexity question.

## Stage 3 — intended approach

- **Multi-source BFS:** put every hub into the queue at distance 0, in id order, then run one BFS. Store the serving hub id and distance per cell (the reference uses `Int32Array`s indexed by `row * width + col`). `assign` checks `grid.isOpen(cell)` and then looks up two arrays.
  - **Tie rule:** hubs enter the queue in id order and the queue is FIFO, so within each layer cells owned by lower ids come first. A cell is therefore claimed by the lowest-id hub among the equally near ones. This was brute-force checked on every cell of all three maps against per-hub BFS with an explicit `(distance, id)` minimum: 0 mismatches.
  - **Cost:** O(V + H) to build and O(1) per order, O(V + Q) overall. Measured: about 11 ms for all 20,000 metro orders including construction, and 30 ms for the whole metro test inside Jest.
- **Naive approach:** call `nearestHub` per order, O(Q·V). It passes the town tier (126 ms) but fails metro: "Time limit of 2000 ms used up after 372 of 20000 orders" (about 5.5 ms per order, about 110 s projected). The reason is that about 55% of metro orders lie west of a no-fly wall with no hubs, so each search floods most of the roughly 60k open western cells.
- **Middle approach: BFS from each hub, then a minimum per cell,** O(H·V), 150 × 240k cells.
  - With `Map`/string keys it fails metro: the constructor alone took about 9.9 s, and the test reports "used up after 0 of 20000 orders".
  - With typed arrays it would probably fit in 2 s. Accept it as working, but probe: "what if there were 5,000 hubs?"
  - It also gets ties wrong if it compares with `<=` or loops over hubs out of id order.
- **Other pitfalls:**
  - **Index arithmetic without a bounds check.** Cells off the map wrap: (0, 600) on metro becomes index 600, which is (1, 0). Negative rows give `undefined`. About 0.5–1% of the orders in both orders files are off the map, so this fails the town and metro summaries and the hidden Dispatcher test (verified).
  - **Caching per order:** no help, because orders are mostly distinct cells.
  - **Precomputing all-pairs distances:** O(V²), never finishes.
- **Time limits:**
  - Jest cannot interrupt synchronous code: a sync test that runs past its Jest timeout still passes (verified on Jest 30.5.2). So `assignWithin` in `tests/stage3.test.js` checks the clock between orders and throws "Time limit of N ms used up after k of Q orders".
  - Creating the dispatcher counts towards the limit, but a slow constructor cannot be interrupted. The test fails only once the constructor returns.
  - The Jest timeouts on the tier tests (5 s and 10 s) are a backstop only.
- **Good follow-ups:** complexity of build vs query; memory (two `Int32Array`s of V entries); why the FIFO order gives the lowest-id tie; what changes if hubs open and close during the day (incremental update vs rebuild); what if moves had different costs (Dijkstra or 0-1 BFS).

## Data

- **`harbor.map`:** 12 × 7, hand-drawn, 3 hubs.
  - A sealed 2 × 2 pocket in the bottom-right, (5–6, 10–11), that no hub can reach.
  - A three-way hub tie at (3, 4): distance 7 to hubs 1, 2 and 3.
  - Route (0, 0) → (3, 11) has a N-vs-S tie at (2, 4).
  - Every distance is below 10, so the stage-3 distance grid is single digits.
- **`town.map`:** 120 × 80, 16 hubs. A sealed pocket at rows 58–70, cols 88–106.
  - **`town.orders`:** 2,000 orders, about 1% off the map, 3% on no-fly cells, 4% in the pocket.
  - **Expected:** 1,845 served, 155 unserved.
- **`metro.map`:** 600 × 400 = 240,000 cells, 150 hubs, all east of a two-column no-fly wall at cols 210–211.
  - The wall has two 3-row gaps, at rows 23–25 and 376–378.
  - A sealed pocket at rows 250–330, cols 420–520.
  - **`metro.orders`:** 20,000 orders, about 55% west of the wall, 6% in the pocket, 3.5% on no-fly cells, 0.5% off the map.
  - **Expected:** 18,020 served, 1,980 unserved, maximum distance 443.
- **Generation:** the large maps and orders came from a seeded generator script, which is not shipped. Expected values in the tests were computed with the reference and cross-checked by brute force.

## Hidden tests (`hidden-tests/tests/edge-cases.hidden.test.js`)

1. **`planRoute from a cell to itself is a zero-length route`:** an open cell and a hub cell each return `{ distance: 0, path: [cell] }`.
2. **`planRoute returns null when either end is a no-fly cell or off the map`:**
   - The no-fly cases: a no-fly target; a no-fly start next to open cells, which catches a missing `from` check; and no-fly to itself.
   - The off-map cases: targets off the east and south edges, and a start off the north edge.
3. **`handles a one-row map and a one-cell map`:**
   - On a 9 × 1 strip with a wall, route along the strip, `null` across the wall, and the nearest hub on each side.
   - On a 1 × 1 map that is a hub, the route to itself and `nearestHub` at distance 0.
   - This also fails if the stage-1 bug is still there.
4. **`nearestHub picks the lowest hub id even when a higher id is reached first`:**
   - 5 × 5 map, hub 1 at (2, 0), hub 2 at (3, 3). From (2, 2) both are 2 moves away, but BFS in N, E, S, W order discovers hub 2 first. Expected: hub 1.
   - Also (2, 3) gives hub 2 at distance 1.
   - Verified: a "return the first hub dequeued" `nearestHub` passes every visible test and fails only this one.
5. **`Dispatcher handles cells off the map, no-fly cells, ties and maps without hubs`:**
   - On harbor: a no-fly cell and three off-map cells return `null`.
   - The same tie map as test 4 returns hub 1.
   - A map with no hubs returns `null`.
   - A 1 × 1 hub map returns hub 1 at distance 0.
