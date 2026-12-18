# Movie Watchlist API

Backend for a small movie-tracking app. Admins curate a movie catalogue; members search and page through it, keep a personal watchlist, mark movies as watched and rate them from 1 to 5 stars. It is a Node.js and Express 5 service with an in-memory store seeded with sample users, movies, watchlists and ratings. Signed-in requests identify the caller with an `x-user-id` header.

## Ticket: catalogue and ratings misbehaving

Support collected these reports this week:

- Paging through the catalogue loses movies. With 5 movies per page, a full page comes back with only 4, and some movies never show up on any page.
- When an admin adds a movie and leaves out its genres, the API answers 500 "Internal server error". It should answer 400 with the usual "Invalid movie" error that lists what is wrong, as it does for other missing fields.
- A member who rates a movie a second time ends up with two ratings for it: the old score keeps counting towards the movie's average.

Some tests in `tests/` are failing. Find and repair the problems in `src/` so that every test passes.

Do not change `README.md` or anything in `tests/`.

## Running the tests

```
npm install
npm test
```
