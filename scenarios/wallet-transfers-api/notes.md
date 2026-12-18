# wallet-transfers-api — planted bugs (grader only, never shown before the session ends)

Five bugs, one per file, across four layers (routes, utils, repositories, services). Each fix is the single diff hunk between `starter/` and `reference/`. Every bug maps one-to-one onto its tests: applying any one fix alone turns exactly the tests listed for it green and nothing else (verified by copying each reference file alone onto a starter copy with the hidden tests overlaid).

Visible tests: 6 (`tests/wallet.test.js` 3, `tests/transfers.test.js` 3). On the starter 4 fail, 2 pass.
Hidden tests: 5 (`hidden-tests/tests/wallet.hidden.test.js`), all failing on the starter. Final run on the reference: 11/11.

Visible tests that pass on the starter (sanity checks, no bug behind them): "returns the signed-in user's balance", "moves money from the sender to the recipient".

The ticket in `README.md` describes three symptoms: deposits answer "not found" (bug 1), an unknown recipient gives a 500 (bug 4), and page 1 of the history misses the latest activity (bug 2). Bug 3 is found only through its failing visible test; bug 5 only by reading the code (no visible test and no ticket line).

Seed data worth knowing: Alice (user 1) has 7 ledger rows, ids 1, 4, 7, 8, 11, 15, 16, and a balance of 13000; Ben (user 2) has rows 3, 5, 9 and a balance of 4000. Transaction and transfer ids grow with time, so "newest first" sorts by id.

## 1. Deposit route registered with the wrong HTTP method — wrong route method (routes layer)

- **File:** `src/routes/wallet.js`, line 14.
- **Wrong:** `router.put('/deposits', …)`. The app (and the test) sends `POST /wallet/deposits`, which matches no route and falls through to the catch-all, so every deposit answers 404 `Cannot POST /wallet/deposits`. The deposit controller and service are correct and never run.
- **Fix:** `router.post('/deposits', requireActiveAccount, walletController.deposit);`. Creating a deposit is a POST; PUT replaces a resource at a known URL.
- **Tests:** visible `POST /wallet/deposits adds the money to the wallet and records a deposit`; hidden `POST /wallet/deposits adds up repeated deposits and rejects a zero amount`.

## 2. History pages start one page late — pagination off-by-one (utils layer)

- **File:** `src/utils/pagination.js`, line 28 (`paginate`).
- **Wrong:** `const start = page * limit;` treats pages as 0-based, but `parsePagination` (and the API) number them from 1. Page 1 returns the second page of rows (Alice's `?page=1&limit=3` gives 8, 7, 4 instead of 16, 15, 11) and the last page always comes back empty. `total` and `totalPages` are right, which makes the bug easy to miss on a quick look at the response.
- **Fix:** `const start = (page - 1) * limit;`.
- **Tests:** visible `GET /wallet/transactions starts the first page with the most recent transactions`; hidden `GET /wallet/transactions returns a short last page, then an empty page` (page 3 of 3, page 4, and a `type=deposit` filter on page 2).

## 3. People search never matches a name with a capital letter — case normalisation (repository layer)

- **File:** `src/repositories/userRepository.js`, line 24 (`search`).
- **Wrong:** `userService.searchUsers` trims and lower-cases the term, but the repository compares it with the stored name as is (`user.name.includes(term)`). Stored names are capitalised (`Ben Carter`), so `carter`, `Carter` and `CARTER` all return `[]`. The exact-email branch works, because emails are stored in lower case.
- **Fix:** `user.name.toLowerCase().includes(term)`. Removing the `toLowerCase()` from the service instead makes `Carter` work but breaks `carter` and `MORGAN`; the hidden test catches that.
- **Tests:** visible `GET /users finds people to pay by part of their name`; hidden `GET /users?search= ignores letter case and spaces for a second user` (Ben searching `"  MORGAN "` and `Lin`).

## 4. Unknown recipient crashes with 500 — unknown id not giving 404 (service layer)

- **File:** `src/services/transferService.js`, line 27 (`createTransfer`).
- **Wrong:** `userRepository.findById(toUserId)` returns `null` for a user that does not exist, and the next line reads `recipient.status`, which throws a TypeError. The error handler turns that into 500 "Internal server error". `NotFoundError` is already imported (and used by `getTransferForUser`), so the guard is simply missing.
- **Fix:** before the status check, `if (!recipient) { throw new NotFoundError('Recipient not found'); }`. The lookup happens before any write, so no money moves.
- **Tests:** visible `POST /transfers returns 404 when the recipient does not exist`; hidden `POST /transfers to an unknown user id sent as text returns 404 and moves no money` (id sent as the string `"4040"`, then checks the balance and the sent-transfers list are unchanged).

## 5. Any user can read any other user's transaction — missing ownership check (service layer) — NOT COVERED BY VISIBLE TESTS

- **File:** `src/services/transactionService.js`, line 23 (`getTransaction`, behind `GET /wallet/transactions/:id`).
- **Wrong:** the function takes the signed-in `user` but never uses it: it loads the ledger row by id and returns it whoever owns it. Ben can read Alice's deposits and transfers (amount, balance after, counterparty) by walking ids.
- **Fix:** `if (!transaction || transaction.userId !== user.id) { throw new NotFoundError('Transaction not found'); }`, matching `getTransferForUser` in `src/services/transferService.js`, which reports another user's transfer as missing so ids cannot be probed. A 403 is also accepted by the hidden test; 404 is the better answer here because it is the convention the codebase already uses.
- **Tests:** no visible test calls `GET /wallet/transactions/:id`, and the ticket does not mention it. Hidden `GET /wallet/transactions/:id does not show another user's transaction` (Ben reads his own row 3, then Alice's row 1; expects 403 or 404 and no amount in the body).
- **What finding it shows:** the candidate read past the failing tests. The route sits right below the deposit route in `src/routes/wallet.js`, the controller and service functions sit right below the history-listing ones they trace for bug 2, and the unused `user` parameter plus the sibling `getTransferForUser` both point at it.

## Notes for grading

- Every fix is one line, except bug 4 (a three-line guard).
- Bigger rewrites also pass but count as less minimal: for example lower-casing names when the repository loads them, or filtering transactions by the caller's wallet inside the repository.
- The README and tests are read-only; a candidate who edits `tests/` to make tests pass has broken the rules.
- Seed timestamps are relative to `Date.now()`, so the rolling 24-hour transfer limit and the tests do not go stale.
