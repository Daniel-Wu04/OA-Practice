# Library Loans API

This repository is the backend for a small public library: a REST API built with Node.js and Express 5 that lets people search the catalogue, borrow copies of books and return them. Every request identifies the caller with an `x-member-id` header. Callers are either members, who see and manage only their own loans, or librarians, who can also see every loan, add books and look up other members. A loan lasts 14 days, a member can hold at most 3 active loans at a time, and a late return costs 25 cents for each day or part of a day past the due date, up to $10.00 per loan; fees are added to the member's balance. Data is kept in memory by the repositories in `src/repositories/`, which start from the sample data in `src/data/seed.js` and are reset before each test.

## Task

Some tests in `tests/` are failing. Fix the bugs in `src/` so that all tests pass. Do not modify `README.md` or files in `tests/`.

## Running the tests

Run the tests with the **Run tests** button.
