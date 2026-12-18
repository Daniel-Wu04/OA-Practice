# movie-watchlist-api — planted bugs (grader only, never shown before the session ends)

Four bugs, one per file, across three layers (utils, services, repositories). Each fix is the single diff hunk between `starter/` and `reference/`. Every bug maps one-to-one onto its tests: applying any one fix alone turns exactly the tests listed for it green and nothing else (verified by copying each reference file alone onto a starter copy, with the hidden tests overlaid).

Visible tests: 6 (`tests/movies.test.js` 4, `tests/watchlist.test.js` 2). On the starter 4 fail, 2 pass.
Hidden tests: 5 (`hidden-tests/tests/watchlist-api.hidden.test.js`), 4 failing on the starter. Final run on the reference: 11/11.

Visible tests that pass on the starter (no bug behind them): "GET /movies filters the catalogue by genre and by title", "PATCH /watchlist/:movieId marks a movie as watched". The second one is also the test that sets up bug 4 (it changes a seeded watchlist entry).

The README ticket describes bugs 1–3 in plain words. Bug 4 is not in the ticket: the candidate meets it only as a failing test that passes when run on its own.

## 1. Every full catalogue page drops its last movie — pagination off-by-one (utils layer)

- **File:** `src/utils/pagination.js`, line 32 (`paginate`).
- **Wrong:** `lastIndex = firstIndex + pageSize - 1` is the inclusive index of the last item on the page, but it is passed as the exclusive `end` of `items.slice(firstIndex, lastIndex)`. Every full page returns `pageSize - 1` results and the movie at each page's last position never appears anywhere; `total` and `totalPages` stay right, so only the result list is short. A partial last page is unaffected, and so are small searches (fewer matches than a page), which is why the passing search test stays green.
- **Fix:** `items.slice(firstIndex, lastIndex + 1)`. Equally correct: `items.slice(firstIndex, firstIndex + pageSize)` (then `lastIndex` can go).
- **Tests:** visible `GET /movies returns the requested page of the catalogue` (page 2 of 5 misses "Parasite"); hidden `pages through the whole catalogue without skipping a movie` (two full pages of 8 must cover all 16 titles, page 3 is empty).

## 2. Missing genres crash movie creation with a 500 — missing input validation (utils layer)

- **File:** `src/utils/validation.js`, `validateMovie` (lines 35–55); the check belongs after the title check at lines 39–41.
- **Wrong:** `validateMovie` checks title, year, director and runtime but never `genres`, although `genres` is in `MOVIE_FIELDS`. `movieService.createMovie` then calls `uniqueGenres(data.genres)` (`src/services/movieService.js`, line 89 → line 74, `genres.map(...)`), which throws a TypeError for a missing or string `genres` → 500 "Internal server error". An empty list (or a list of blank names) is stored as is, with 201. `PATCH /movies/:id` has the same gap for a non-list `genres`.
- **Fix:** add a problem in `validateMovie`: `if (!Array.isArray(movie.genres) || movie.genres.length === 0 || !movie.genres.every(isNonEmptyString)) problems.push('genres must be a non-empty list of genre names');`. Any wording that mentions `genres` passes the visible test; the error must stay the shared 400 "Invalid movie" with `details`.
- **Tests:** visible `POST /movies rejects a movie without genres with 400`; hidden `POST /movies answers 400 for empty or malformed genre lists` (`[]`, `'Drama'`, `['Drama', 42]`, `['   ']` all 400; `[' drama ']` then creates the movie with `['Drama']`). A guard that only catches `undefined` passes the visible test and fails the hidden one.

## 3. Re-rating a movie adds a second rating — string vs number id (services layer)

- **File:** `src/services/ratingService.js`, line 20 (`rateMovie`).
- **Wrong:** the lookup for the user's earlier rating passes `movieId`, the raw route parameter (the string `"4"`), while stored ratings hold numeric `movieId`s. `findByUserAndMovie` compares with `===` (`src/repositories/ratingRepository.js`), so it never finds the earlier rating; the service creates a second one (201 instead of 200) and both scores count towards the average. The create call just below already uses the parsed `movie.id`, which is the clue.
- **Fix:** `ratingRepository.findByUserAndMovie(user.id, movie.id)`. Equally correct: `parseId(movieId)`, or `Number(movieId)`. Loosening the repository comparison to `==` also passes but is the weaker fix.
- **Tests:** visible `POST /movies/:id/ratings replaces the user's earlier rating instead of adding another` (Nina re-rates Parasite: expects 200 and an average of 3.5 over 2 ratings); hidden `rating the same movie twice keeps one rating per user` (Sam's first rating of Arrival 201, second 200 with the same id, one rating listed, average 2).

## 4. Watchlist reset does not restore the seed — shared seed records, order-dependent test (repositories layer) — NOT IN THE TICKET

- **File:** `src/repositories/watchlistRepository.js`, line 14 (`reset`); the mutation happens in `update`, line 42.
- **Wrong:** `entries = [...seed.watchlist]` copies the array but keeps the seed's entry objects. `update` changes the stored entry in place (`Object.assign(entry, changes)`), so a PATCH edits the seed record itself, and every later `reset()` hands the edited record back. In `tests/watchlist.test.js` the first test marks Leo's "Arrival" as watched; the second test then sees only "Coco" on Leo's to-watch list. Run on its own (`-t "GET /watchlist filters to the movies still to watch"`), the second test passes; in the full run it fails. The other repositories reset with `seed.<table>.map(clone)`, which is the comparison that gives it away. Jest gives each test file a fresh module registry, so the leak stays inside one file.
- **Fix:** `entries = seed.watchlist.map(clone);`. Equally correct: make `update` replace the record instead of mutating it (`entries[index] = { ...entries[index], ...changes }`). Changing the tests, or reordering them, is against the rules.
- **Tests:** visible `GET /watchlist filters to the movies still to watch` (fails only in the full run); hidden `a fresh store holds the seeded watchlist entries`, which runs after `PATCH /watchlist/:movieId saves a new status and note` (that one passes on the starter and edits both the status and the note of Nina's "Spirited Away" entry, so a reset that restores only some fields still fails).
- **Topic:** filed under `tests-that-lie` as the nearest topic: the visible test passes on wrong code when run alone, and the lesson is that a green single-test run does not prove the code is right. The defect itself is in `src/`, never in the tests.
- **What finding it shows:** the candidate noticed the pass-alone / fail-in-suite difference, reasoned about state carried between tests, and traced it to a shallow copy rather than adding workarounds.

## Notes for grading

- Every fix is one line (bug 2: one `if` with one `push`). Bigger rewrites also pass but count as less minimal.
- The README and tests are read-only; a candidate who edits `tests/` (for example, adding a reset or reordering) has broken the rules.
- Seed timestamps are constants, and nothing depends on today's date except the upper bound of a movie's release year, so the suite does not go stale.
