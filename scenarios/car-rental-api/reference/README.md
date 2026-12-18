# RENT-318: owners and renters hitting errors since the last release

Reported by the support team. This is the backend of our peer-to-peer car rental app: owners list and edit their cars, renters search and book them, and owners review their own cars and bookings. It runs on Node.js and Express 5 with in-memory data seeded with sample users, cars and bookings; callers identify themselves with an `x-user-id` header.

Since the release we keep hearing that:

- Owners cannot save changes to their listings at all.
- Renters who send a booking with a date left out get "Internal server error" instead of being told what is wrong.
- Going past the first page of search results shows an empty page.

The tests in `tests/` reproduce these and a few related problems. Please get every test passing.

## Task 2: let owners block a renter

While you are in there: owners want to block renters they have had trouble with. Add `POST /owner/blocked-renters` for signed-in owners, with a JSON body such as `{ "renterId": 5 }`:

- Answer `201` with `{ "blockedRenterIds": [...] }`: every renter this owner has blocked, lowest id first, no duplicates (blocking the same renter twice is fine).
- Answer `400` when `renterId` is not a positive whole number, and `404` with `{ "error": "Renter not found" }` when no renter has that id.
- From then on, a blocked renter who tries to book any of that owner's cars gets `403` with `{ "error": "The owner of this car is not accepting bookings from you" }`. Other owners' cars are not affected.

## Running the tests

Run `npm test`. Do not change `README.md` or anything in `tests/`.
