# learn-room-scheduler — planted bugs and stage notes (grader and coach only, spoilers)

Learning scenario (Meta-style, two stages, AI allowed in both). One small CommonJS codebase: `src/clock.js`, `src/schedule.js`, `src/freeSlots.js`, `src/index.js`. Three planted bugs, one per topic, all in `src/schedule.js`; `reference/` is `starter/` with exactly these three one-line changes plus a stage-2 implementation of `findFreeSlots`.

Visible tests: 18 (`tests/stage1.test.js` 11, `tests/stage2.test.js` 7). On the starter 2 stage-1 tests fail and all 7 stage-2 tests fail (the stub throws "Not implemented"; one of them fails earlier, on bug 1).
Hidden tests: 6 in `hidden-tests/tests/edge-cases.hidden.test.js` (3 aimed at the bugs, 3 at stage 2). Final run on the reference: 24/24.

Isolation (checked with the hidden tests overlaid): applying one fix alone to the starter turns exactly that bug's stage-1 and hidden tests green; undoing one fix in the reference turns exactly that bug's listed tests red, plus — for bug 1 only — the stage-2 test "treats back-to-back meetings as one busy stretch", which cannot book its back-to-back meetings while bug 1 is in. That stage-2 test is deliberately not listed under bug 1 in `hints.json`, so the bug-1 tick in Learn mode does not wait for stage 2.

## Stage 1 — the visible bugs

### 1. Back-to-back meetings clash — boundaries (`back-to-back-overlap`)

- **Where:** `overlaps(a, b)` in `src/schedule.js`.
- **Wrong:** `a.start <= b.end && b.start <= a.end` treats ranges that only touch (10:00–11:00 and 11:00–12:00) as overlapping. The README says a booking runs up to, but not including, its end, and two bookings clash only when they share a minute.
- **Fix:** `a.start < b.end && b.start < a.end`.
- **Tests:** visible `Schedule allows back-to-back meetings in the same room` (fails with "Atlas is already booked from 10:00 to 11:00"); hidden `a booking may start exactly when another ends, in either order`.
- **Why the other overlap tests pass:** "rejects a booking that overlaps another" uses real overlaps (10:30–11:30, 09:00–12:00), where `<` and `<=` agree.

### 2. Opening-hours check joins its conditions with && — logic slips (`opening-hours-check`)

- **Where:** the opening-hours check in `Schedule.book`, `src/schedule.js`.
- **Wrong:** `range.start < OPENS_AT && range.end > CLOSES_AT` only rejects a booking that is both too early and too late. 07:30–08:30 and 17:30–18:30 are accepted.
- **Fix:** `range.start < OPENS_AT || range.end > CLOSES_AT`.
- **Tests:** visible `Schedule rejects bookings outside opening hours`; hidden `rejects a booking that runs one minute past closing time` (17:00–18:01 and 07:59–09:00).
- **Over-correction guard:** the visible `accepts a booking that fills the whole opening day` (08:00–18:00) fails if the candidate also flips `<` to `<=` (or `>` to `>=`).

## The test that lies

### 3. `cancel` never removes the booking — tests that lie (`cancel-keeps-booking`)

- **Where:** `Schedule.cancel` in `src/schedule.js`.
- **Wrong:** `this.bookings.slice(index, 1)` returns a new array and discards it; `slice` does not mutate. `cancel` still returns `true`, so the booking stays in the schedule.
- **The lying test:** stage-1 `Schedule cancels a booking by its id` checks only the return values (`true`, then `false` for id 999). It passes on the broken code, so stage 1 looks finished.
- **Who catches it:** visible stage-2 `findFreeSlots shows the time of a cancelled meeting as free again` — any `findFreeSlots` built on `bookingsFor` (or `schedule.bookings`) still sees the cancelled standup, so the expected 08:00–14:00 gap comes back split. Hidden `a cancelled booking is gone and its time can be booked again` checks it directly (stage-1 behaviour).
- **Fix:** `this.bookings.splice(index, 1)`. Equally correct: `this.bookings = this.bookings.filter((b) => b.id !== id)`.
- **What it teaches:** a green test proves only what it asserts. Here the test checked the return value, not the effect. Good candidates say so when they find it, and may suggest the stronger assertion (`bookingsFor` after `cancel`), though they cannot edit `tests/`.
- **Learn-mode note:** this bug's only visible test is a stage-2 test, so it ticks as fixed once stage 2 works and the bug is fixed. A candidate who spots it during stage 1 by reading `cancel` deserves credit in the debrief.

## Stage 2 — intended approach

- Walk `schedule.bookingsFor(room)` (already sorted by start time), keeping `freeFrom` (starts at `OPENS_AT`). For each booking, if `start - freeFrom >= minutes`, emit `{ start: toClock(freeFrom), end: booking.start }`; then `freeFrom = max(freeFrom, end)`. After the loop, emit the gap up to `CLOSES_AT` if long enough. O(b log b) for b bookings in the room (the sort).
- Reference: `reference/src/freeSlots.js` (about 20 lines of code).
- **Common slips the tests catch:**
  - `>` instead of `>=` against `minutes`: hidden `keeps a gap that is exactly the requested length` (and visible "booked all day" with `minutes` 1 is unaffected).
  - Emitting zero-length gaps between back-to-back meetings: visible `treats back-to-back meetings as one busy stretch`.
  - Forgetting the stretch before the first booking or after the last: visible `returns the whole opening day for an empty room`, `lists the gaps between bookings`, hidden `handles bookings at opening and closing time`.
  - Not filtering by room (reading `schedule.bookings` directly): visible `only looks at the requested room`.
  - Pushing helper "bookings" (for example zero-length markers at opening and closing time) into the schedule and leaving them there: hidden `does not change the schedule`.
- **Good follow-ups:** complexity; how to find the first slot of a given length across several rooms; what changes if bookings could span midnight.

## Notes for grading

- Each bug fix is one line. The tests and README are read-only.
- Hidden tests also check stage-2 edge cases that follow the stage-2 description, so a passing visible run does not guarantee a full final run.
