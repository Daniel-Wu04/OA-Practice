# car-rental-api — planted bugs (grader only, never shown before the session ends)

Six bugs, one per file, plus one small feature the ticket asks for (README "Task 2"). Each bug fix is a one- to four-line change and is the only bug hunk in its file between `starter/` and `reference/` (`src/services/bookingService.js` also holds most of the feature). Applying any one fix alone to a starter copy turns exactly the tests listed for it in `hints.json` green and nothing else; verified by reversing each planted edit on its own, with the hidden tests overlaid.

Visible tests: 6 (`tests/cars.test.js` 3, `tests/bookings.test.js` 3). On the starter 5 fail, 1 passes.
Hidden tests: 6 (`hidden-tests/tests/rentals.hidden.test.js`), all failing on the starter. Final run on the reference: 12/12.

Visible test that passes on the starter (sanity check, no bug behind it): "searches listed cars by city, cheapest first".

Two visible tests each need two fixes. Fixing one of the pair changes the failure; fixing both turns the test green. With only six visible tests, one of them for the feature and one a sanity check, six bugs cannot each get their own visible test:

- `PATCH /cars/:id does not let an owner edit another owner's car` needs bugs 1 and 2: it answers 404 "Cannot PATCH /cars/1" until the route is fixed, then 200 until the ownership check is fixed.
- `POST /cars/:id/bookings answers 404 for an unknown car and 400 for a request without an end date` needs bugs 3 and 4: the first request answers 500 until bug 3 is fixed, then the second answers 500 until bug 4 is fixed.

These two tests are not listed in `hints.json`, because no single fix turns them green. Each of the four bugs behind them has a hidden test that its own fix turns green. Planting any one bug alone into the reference makes at least one visible test fail, so every bug is caught by a visible test.

With all six bugs fixed but no feature, exactly the two feature tests fail: visible `stops a blocked renter from booking the owner's cars` and hidden `blocking is per owner, has no duplicates and only accepts known renters`.

## 1. Car update registered on the wrong HTTP method (routes layer)

- **File:** `src/routes/cars.js`, line 16.
- **Wrong:** the update route is `router.put('/:id', …)`, but clients and tests send `PATCH /cars/:id`, a partial update. No route matches, so the app's catch-all answers 404 `{ "error": "Cannot PATCH /cars/1" }` before any car code runs. The README's "owners cannot save changes to their listings at all" points here.
- **Fix:** `router.patch('/:id', authenticate, requireCarOwner, carsController.updateCar);`. Also correct: registering both `put` and `patch`.
- **Tests:** visible `PATCH /cars/:id does not let an owner edit another owner's car` (together with bug 2); hidden `PATCH /cars/:id saves the owner's changes`.

## 2. Any owner can manage any car — ownership check replaced by a role check (middleware layer)

- **File:** `src/middleware/ownership.js`, line 11 (`requireCarOwner`).
- **Wrong:** the 403 condition is `req.user.role !== 'owner'`. Renters are still refused, but any owner passes, so owner 2 can edit owner 1's car (`PATCH /cars/:id`) and read its bookings (`GET /cars/:id/bookings`). The middleware loads the car and never compares its `ownerId` with the caller. It only becomes visible once bug 1 is fixed, when the visible PATCH test changes from 404 to 200.
- **Fix:** `if (car.ownerId !== req.user.id) { throw new ForbiddenError('You can only manage your own cars'); }`. Keeping the role check as well is fine.
- **Tests:** visible `PATCH /cars/:id does not let an owner edit another owner's car` (together with bug 1); hidden `GET /cars/:id/bookings is only open to the car's owner`.

## 3. Booking an unknown car crashes with 500 — missing existence check (controller layer)

- **File:** `src/controllers/bookingsController.js`, lines 6–7 (`createBooking`).
- **Wrong:** `carService.findCar` returns null for an unknown or malformed id, and `createBooking` passes that null straight into `bookingService.createBooking`, which throws a TypeError on `car.listed`, which becomes a 500. `getCar` in `carsController.js` and `requireCarOwner` both check for null; this handler does not.
- **Fix:** after `findCar`, `if (!car) { throw new NotFoundError('Car not found'); }`. Equally correct: a null check at the top of `bookingService.createBooking` that throws the same 404.
- **Tests:** visible `POST /cars/:id/bookings answers 404 for an unknown car and 400 for a request without an end date` (first request; together with bug 4); hidden `POST /cars/:id/bookings answers 404 for any car id that does not exist` (ids `999`, `abc`, `0`; an unlisted car still answers 409).

## 4. A missing booking date crashes with 500 — missing input type check (utils layer)

- **File:** `src/utils/dates.js`, lines 13–14 (`parseDay`).
- **Wrong:** `parseDay` starts with `value.trim()` and never checks that `value` is a string. `bookingService.createBooking` already turns a null from `parseDay` into the 400 "startDate and endDate must be dates in YYYY-MM-DD format", but a missing date (`undefined`), `null` or a number throws a TypeError first, which becomes a 500. Strings, even malformed ones, already answer 400, so the bug only shows with non-string input. The README's "Internal server error instead of being told what is wrong" points here.
- **Fix:** `if (typeof value !== 'string') { return null; }` at the top of `parseDay`. Also correct: checking `typeof` for both dates in the service before calling `parseDay`.
- **Tests:** visible `POST /cars/:id/bookings answers 404 for an unknown car and 400 for a request without an end date` (second request; together with bug 3); hidden `POST /cars/:id/bookings answers 400 when a date is missing or is not text` (missing start, numeric end, `null` start, empty body).

## 5. Search pages after the first are empty — slice end treated as a count (repository layer)

- **File:** `src/repositories/carRepository.js`, line 55 (`search`).
- **Wrong:** `matching.slice(offset, limit)` treats slice's second argument as a count, but it is an end position. Page 1 (`offset` 0) works by luck; on any later page `end <= start` and the page is empty, while `total` is still right. The `paginate` middleware computes `offset = (page - 1) * limit` correctly, which makes a good red herring. The README's "going past the first page shows an empty page" points here.
- **Fix:** `matching.slice(offset, offset + limit)`.
- **Tests:** visible `GET /cars returns the requested page of results`; hidden `GET /cars returns the last partial page and an empty page past the end`.

## 6. Owner bookings filtered by car never match — string vs number id (service layer)

- **File:** `src/services/bookingService.js`, line 83 (`listOwnerBookings`).
- **Wrong:** `carIds.filter((id) => id === carId)` compares the owner's numeric car ids with `req.query.carId`, which is always a string, so `?carId=2` returns `[]`. Without the filter the list is correct. Not mentioned in the README.
- **Fix:** `carIds.filter((id) => id === parseId(carId))` (`parseId` is already imported). `Number(carId)` also works. Keep the filter on the owner's own `carIds`; looking bookings up by the raw `carId` would leak other owners' bookings.
- **Tests:** visible `GET /owner/bookings narrows the owner's bookings to one car`.

## 7. Feature: owners can block a renter (README "Task 2") — not a planted bug

- **Asked for:** `POST /owner/blocked-renters` with `{ "renterId": n }`, owners only (the `/owner` router already applies `authenticate` and `requireRole('owner')`). It answers 201 `{ "blockedRenterIds": [...] }`, sorted and without duplicates; 400 when `renterId` is not a positive integer; 404 `{ "error": "Renter not found" }` when no renter has that id (an owner's id counts as not found). A blocked renter booking any of that owner's cars gets 403 `{ "error": "The owner of this car is not accepting bookings from you" }`; other owners' cars are unaffected.
- **Reference (40 added lines, 3 changed):** route `router.post('/blocked-renters', ownerController.blockRenter)` in `src/routes/owner.js`; `blockRenter` handler (201) in `src/controllers/ownerController.js`; `blockRenter(owner, input)` in `src/services/bookingService.js`, which validates, looks up the renter and saves `blockedRenterIds` on the owner's user record; new `update(id, changes)` in `src/repositories/userRepository.js`; and in `createBooking`, after the `listed` check, the car's owner is loaded and the renter refused with `ForbiddenError` if they are on the list.
- **Tests:** visible `POST /owner/blocked-renters stops a blocked renter from booking the owner's cars`; hidden `blocking is per owner, has no duplicates and only accepts known renters` (blocking twice, a second renter, unknown id 99, an owner's id, `'five'`, then a booking with another owner still allowed).
- **What a good implementation shows:** it reuses the layers instead of putting everything in the route; it saves the list through the repository rather than changing the `req.user` copy (which would be lost on the next request, since `authenticate` reloads the user); it places the 403 check where every booking passes through it.

## Notes for grading

- Every bug fix is one to four lines. Bigger rewrites also pass but count as less minimal. Examples: dropping `requireCarOwner` for checks inside each controller, or rewriting pagination in the service.
- Bugs 2 and 4 hide behind bugs 1 and 3 in the visible tests. A candidate who stops when the first failure message changes has not finished. Reading the new failure after each fix is the expected workflow.
- The README and tests are read-only. A candidate who edits `tests/` to make tests pass has broken the rules.
- Seed booking dates are relative to today, so the suite does not go stale. The tests compute their booking dates the same way.
