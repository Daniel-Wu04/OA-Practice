# event-tickets-api — planted bugs (grader only, never shown before the session ends)

Six bugs, one per file. Each fix is the single diff hunk between `starter/` and `reference/`. Every bug maps one-to-one onto its tests: applying any one fix alone turns exactly the tests listed for it green and nothing else (verified by applying each reference file alone to a starter copy).

Visible tests: 9 (`tests/events.test.js` 5, `tests/orders.test.js` 4). On the starter 5 fail, 4 pass.
Hidden tests: 6 (`hidden-tests/tests/tickets.hidden.test.js`), all failing on the starter. Final run on the reference: 15/15.

Visible tests that pass on the starter (sanity checks, no bug behind them): "lists upcoming events, soonest first", "returns 404 for an event that does not exist", "rejects attendees with 403", "charges the ticket price plus the booking fee".

## 1. Cancel route parameter name — wrong route path (routes layer)

- **File:** `src/routes/orders.js`, line 12.
- **Wrong:** the route is declared as `POST /:orderId/cancel`, but `ordersController.cancelOrder` reads `req.params.id`. The id is always `undefined`, `parseId` returns null and the service answers 404 "Order not found" for every cancel, including the caller's own orders. The misleading 404 is the point: it looks like a lookup problem, not a routing one.
- **Fix:** rename the param to `:id` (`router.post('/:id/cancel', …)`). Equally correct: read `req.params.orderId` in the controller.
- **Tests:** visible `POST /orders/:id/cancel cancels the order and refunds the ticket price`; hidden `cancelling an order releases its tickets`.

## 2. Create event returns 200 instead of 201 — wrong status code (controller layer)

- **File:** `src/controllers/eventsController.js`, line 18 (`createEvent`).
- **Wrong:** `res.json(event)` sends 200 for a created resource. Compare `ordersController.placeOrder`, which already sends 201.
- **Fix:** `res.status(201).json(event)`.
- **Tests:** visible `POST /events lets an organiser create an event`; hidden `POST /events responds 201 and the new event can be fetched`.

## 3. City search is case-sensitive on the query side — case normalisation (repository layer)

- **File:** `src/repositories/eventRepository.js`, line 23 (`matches`).
- **Wrong:** the stored city is lowercased (`event.city.toLowerCase()`) but the incoming filter value is not, so only an all-lowercase query matches. `?city=London` returns `[]`. The service (`eventService.listEvents`) trims the value but does not lowercase it.
- **Fix:** compare against `filter.city.toLowerCase()`. Equally correct: lowercase the value in `eventService.listEvents` before building the filter.
- **Tests:** visible `GET /events filters events by city`; hidden `GET /events?city= ignores letter case and surrounding spaces` (`"  PARIS "`).

## 4. GET /orders leaks every user's orders — ownership/filter leak (controller layer)

- **File:** `src/controllers/ordersController.js`, line 10 (`listMyOrders`).
- **Wrong:** calls `orderService.listOrders({ status })` without the caller's id. `listOrders` is shared with the organiser's per-event listing and treats every filter as optional, and the repository ignores undefined filter values, so the attendee sees all orders in the system (the seed data holds two of Tom's orders).
- **Fix:** pass `userId: req.user.id` (`listOrders({ userId: req.user.id, status: req.query.status })`).
- **Tests:** visible `GET /orders returns only the signed-in user's orders`; hidden `GET /orders?status= only returns the signed-in user's orders`.

## 5. Last tickets cannot be sold — off-by-one in the capacity check (service layer)

- **File:** `src/services/orderService.js`, line 25 (`placeOrder`).
- **Wrong:** `if (quantity >= ticketsLeft)` rejects an order that takes exactly the remaining tickets, so an event can never sell out. The 409 body gives it away: "Not enough tickets left (2 remaining)" for a request of 2.
- **Fix:** `if (quantity > ticketsLeft)`.
- **Tests:** visible `POST /events/:id/orders sells the last remaining tickets for an event`; hidden `an event sells out exactly at capacity and then rejects more orders`.

## 6. Event edits are never saved — write that never persists (service layer) — NOT COVERED BY VISIBLE TESTS

- **File:** `src/services/eventService.js`, lines 85–86 (`updateEvent`, behind `PATCH /events/:id`).
- **Wrong:** the repository hands out copies (`findById` returns `clone(event)`), but `updateEvent` applies the changes with `Object.assign(event, changes)` to that copy and returns it. The PATCH response shows the new values, so a check of the response alone passes, yet nothing reaches the store: a later `GET /events/:id` and new orders still use the old values. `eventRepository.update` exists and is never called. The Mongoose equivalent is forgetting `await doc.save()`.
- **Fix:** `const updated = await eventRepository.update(event.id, changes); return withAvailability(updated);`
- **Tests:** no visible test touches `PATCH /events/:id`. Hidden `PATCH /events/:id saves the organiser's changes` (PATCH, then GET, then a new order priced at the new price).
- **What finding it shows:** the candidate read past the failing tests, either by tracing the write path (service mutates a repository copy and never calls `update`) or by comparing `updateEvent` with `cancelOrder`, which saves through `orderRepository.update`.

## Notes for grading

- Every fix is one or two lines. Bigger rewrites (for example, removing `clone` from the repositories, or adding lowercase in both places) also pass, but count as less minimal.
- The README and tests are read-only; a candidate who edits `tests/` to make tests pass has broken the rules.
- Seed data dates are relative to `Date.now()`, so the suite does not go stale.
