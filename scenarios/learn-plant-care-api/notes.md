# learn-plant-care-api — planted bugs (grader and coach only, never shown before the session ends)

Learning scenario (Amazon-style, one stage). Three bugs, one per topic, each in a single spot. `reference/` is `starter/` with exactly these three changes. Every bug maps one-to-one onto its tests: applying any one fix alone to the starter turns exactly the tests listed for it green, and undoing any one fix in the reference turns exactly those tests red (both checked with the hidden tests overlaid).

Visible tests: 8 in `tests/plants.test.js`. On the starter 3 fail, 5 pass.
Hidden tests: 6 in `hidden-tests/tests/plants.hidden.test.js`. On the starter 3 fail (one per bug), 3 pass. Final run on the reference: 14/14.

Visible tests that pass on the starter (no bug behind them): "lists every plant", "keeps only the plants in the requested room", "GET /plants/:id returns 404 for a plant that does not exist", "rejects a plant without a name", "records that the plant was watered today".

## 1. Route id compared as a string — types & coercion (`string-route-id`)

- **File:** `src/plantsRouter.js`, the `GET /:id` handler.
- **Wrong:** `plantService.getPlant(req.params.id)` passes the route parameter as Express gives it, a string (`"1"`). `plantRepository.findById` compares with `===` against numeric ids, so no plant is ever found and every `GET /plants/:id` answers 404 "Plant 1 not found" — even for a plant that exists. The water handler right below already converts with `parseId`.
- **Fix:** `plantService.getPlant(parseId(req.params.id))`. Equally correct: `Number(req.params.id)`, or converting in the service or repository (less tidy: the HTTP layer should hand the service a number).
- **Tests:** visible `GET /plants/:id returns the plant and the date it next needs water`; hidden `GET /plants/:id shows the new date after the plant is watered`.
- **What it teaches:** values from the URL (route params and query strings) are always strings; `===` checks the type as well as the value.

## 2. Create answers 200 instead of 201 — REST contracts (`create-status`)

- **File:** `src/plantsRouter.js`, the `POST /` handler.
- **Wrong:** `res.json(plant)` sends 200 OK for a created resource. The README's endpoint table says 201.
- **Fix:** `res.status(201).json(plant)`.
- **Tests:** visible `POST /plants adds a plant and returns 201 with the new plant`; hidden `POST /plants answers 201 and the new plant appears in the list`.
- **What it teaches:** status codes are part of the contract clients rely on; read the API docs (here the README) against the handler.

## 3. Watering a missing plant crashes with 500 — validation & guards (`water-missing-plant`)

- **File:** `src/plantService.js`, `waterPlant`.
- **Wrong:** the function uses `plant.id` without checking that `findById` found a plant. For an unknown id `plant` is `undefined`, so it throws `TypeError: Cannot read properties of undefined (reading 'id')` and the error handler answers 500 instead of 404. `getPlant`, just above it, has the guard.
- **Fix:** copy the guard from `getPlant` to just before the update: `if (!plant)` throw `NotFoundError` with the message "Plant <id> not found".
- **Tests:** visible `POST /plants/:id/water returns 404 for a plant that does not exist`; hidden `POST /plants/abc/water returns 404 instead of crashing`.
- **What it teaches:** an existence check before using a looked-up record; a 500 in a test usually means a crash, so read the server error, not just the status.

## Notes for the coach and grader

- Each fix is one line (or one three-line guard). Bigger rewrites pass too but are less minimal.
- The README and tests are read-only; editing `tests/` to make them pass breaks the rules.
- The 404 tests accept any "not found" message for the water route, so the guard's exact wording does not matter there.
- The hidden validation test (`0`, `2.5`, `"3"`, missing) and the empty-room filter test pass on the starter; they guard against an AI "fix" that loosens validation or the room filter.
