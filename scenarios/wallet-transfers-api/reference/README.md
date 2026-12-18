# WAL-241: Wallet API problems after Friday's release

**Reported by:** Priya, Customer Support · **Priority:** High

Hi team, support has had a run of complaints about the wallet API since Friday's release. For context: it is the Node.js / Express 5 service behind our payments app. Every user has one GBP wallet, tops it up with card deposits, sends money to other users and pages through their transaction history. Amounts are whole pence (`2500` is £25.00) and the app identifies the caller with an `x-user-id` header.

What customers are telling us:

1. Topping up a wallet fails every time with a "not found" error, for every customer we tried.
2. Sending money to an account that does not exist (a mistyped user id, say) shows a generic "Internal server error" instead of telling the customer that the recipient could not be found.
3. On the history screen, the first page does not show the latest activity. One customer only found the payment she had just received by scrolling to the next page.

QA has added tests for these and a few other things; several of them are failing. Please get the whole suite passing.

## Running the tests

Run `npm test`, or use the **Run tests** button.

Do not change `README.md` or anything in `tests/`.
