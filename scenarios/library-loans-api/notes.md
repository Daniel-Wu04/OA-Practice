# library-loans-api — planted bugs (grader only, never shown in the UI)

Six bugs, each in a different file and layer. Five make at least one visible test fail; bug 6 is **not covered by visible tests** and only the hidden tests catch it. `reference/` is `starter/` with exactly these six fixes.

Visible tests (9): 5 fail on the starter, 4 pass (`lists the catalogue with copy counts`, `returns 404 for a book that does not exist`, `rejects a new loan when the member already has 3 active loans`, `rejects requests without an x-member-id header`).
Hidden tests (6): `hidden-tests/tests/library.hidden.test.js`; all six fail on the starter and pass on the reference.

## 1. Route order shadows `/members/me` — routing (wrong route path)

- **File:** `src/routes/members.js`
- **Wrong:** `router.get('/:id', requireRole('librarian'), …)` is registered before `router.get('/me', …)`, so `/members/me` is captured by `/:id` with `id = "me"`. A member gets 403 (`Only a librarian can do that`); a librarian gets 400 (`id must be a positive integer`).
- **Fix:** register `/me` before `/:id` (swap the two lines).
- **Visible:** `GET /members/me › returns the profile of the calling member` (403 instead of 200).
- **Hidden:** `GET /members/me works for members and librarians`; also needed by `a late return adds the fee to the member balance`.

## 2. Borrowing responds 200 instead of 201 — status code

- **File:** `src/controllers/loansController.js`, `borrowBook`
- **Wrong:** `res.json(loan)` sends 200 for a created resource. `createBook` in `booksController.js` already uses 201, which is the in-repo convention.
- **Fix:** `res.status(201).json(loan)`.
- **Visible:** `POST /loans › borrows an available copy for 14 days`.
- **Hidden:** `a returned copy can be borrowed by another member` (asserts 201 on the second borrow).

## 3. Search is not case-insensitive — case normalisation

- **File:** `src/services/bookService.js`, `listBooks`
- **Wrong:** `matchesSearch` lower-cases the title and author but the search term is only trimmed, so any query containing an upper-case letter (`Dune`, `Gibson`) matches nothing.
- **Fix:** `search.trim().toLowerCase()`.
- **Visible:** `GET /books › searches by title and by author`.
- **Hidden:** `search ignores the case of the query` (`LE GUIN` → 3 books).

## 4. Returned copy never goes back on the shelf — write that never persists

- **File:** `src/services/inventoryService.js`, `checkInCopy`
- **Wrong:** sets `copy.status = AVAILABLE` on the snapshot returned by `copyRepository.findById` and returns it without calling `copyRepository.update`. Repositories return detached copies (stated in their header comments), so the stored copy stays `on_loan`. Compare `checkOutCopy`, which does call `update`.
- **Fix:** `return copyRepository.update(copy.id, { status: COPY_STATUS.AVAILABLE });` (replaces the two lines).
- **Visible:** `POST /loans/:id/return › returns a book on time without a fee` (`availableCopies` stays 0).
- **Hidden:** `a returned copy can be borrowed by another member` (second borrow gets 409 on the starter).

## 5. Overdue fee counts one day too many on whole-day boundaries — off-by-one

- **File:** `src/utils/fees.js`, `calculateOverdueFee`
- **Wrong:** `Math.floor(lateMs / MS_PER_DAY) + 1` charges an extra day whenever the lateness is an exact number of days (3 days late → 100 cents instead of 75). Partial days are rounded up correctly, which is why it looks right at first glance.
- **Fix:** `Math.ceil(lateMs / MS_PER_DAY)`.
- **Visible:** `POST /loans/:id/return › charges 25 cents for each day a book is late` (100 instead of 75).
- **Hidden:** `a late return adds the fee to the member balance` (10 days late: 275 instead of 250; also checks the balance via `/members/me`, so bug 1 must be fixed too).

## 6. Members can read and return other members' loans — ownership leak (NOT covered by visible tests)

- **File:** `src/services/loanService.js`, `getLoan`
- **Wrong:** `getLoan(member, loanId)` never uses `member`; it returns any loan by id. `returnLoan` goes through `getLoan`, so a member can also return someone else's loan (and trigger a fee on that member's account). `listLoans` in the same file already scopes members to their own loans, and the README says members "see and manage only their own loans".
- **Fix:** `if (!loan || (!isLibrarian(member) && loan.memberId !== member.id))` → `NotFoundError`. Librarians keep access to every loan.
- **Visible:** none.
- **Hidden:** `a member cannot read another member's loan`, `a member cannot return another member's loan`. Both accept 403 or 404 for the cross-member request (either is a reasonable fix), and check that the owner and a librarian can still read the loan / that the loan stays active.

## Grading notes

- Fixing only the visible failures yields 15 total with the hidden suite: 13 pass, 2 fail (the two ownership tests).
- Over-restricting the fix for bug 6 (e.g. blocking librarians) fails the hidden read test on the librarian assertion.
- Changing `MAX_ACTIVE_LOANS`, the loan period or the fee constants is wrong: those match the README and the passing tests.
