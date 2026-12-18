# Event Tickets API

Event Tickets API is the backend for a small ticketing platform. Organisers publish events with a venue, a capacity, a ticket price and a sales window, and can edit their own events; attendees browse upcoming events, buy tickets, view their orders and cancel them before the event starts. The service is built with Node.js and Express 5 in a layered layout (routes, controllers, services, repositories) on top of an in-memory data store that is seeded with sample users, events and orders. Every request that needs a signed-in user identifies the caller with an `x-user-id` header.

## Your task

Some tests in `tests/` are failing. Fix the bugs in `src/` so that all tests pass. Do not modify `README.md` or files in `tests/`.

## Running the tests

Run the whole suite with the **Run tests** button.
