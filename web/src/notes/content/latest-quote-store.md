## The task

"Price updates arrive as records of symbol, timestamp and price. Build a store with
`update(symbol, timestamp, price)`, `latest(symbol)`, which returns the newest price for a symbol,
and `price_at(symbol, timestamp)`, which returns the price in force at that time: the most recent
price at or before it."

What it really tests: choosing a structure for each question, and spotting that updates arriving
in time order hand you a sorted list for free.

## Questions to ask first

1. Do the timestamps for one symbol always increase? Assume yes, strictly. Ask, because the whole
   design rests on it. The code rejects an update whose time is not after the symbol's last one.
2. What if the symbol is unknown, or the time is before its first price? Return `None` for both.
3. What is a timestamp? An integer, such as seconds since a fixed starting point.
4. How much data? Thousands of symbols and millions of updates, all in memory; trimming old data
   is a follow-up.

## The idea

The obvious design keeps one list of every record, and both `latest` and `price_at` scan it: O(n)
in the total number of updates, across all symbols.

Two steps fix that.

First, split by symbol: a dictionary from each symbol to that symbol's **history**, a list of
`(timestamp, price)` pairs. Finding a symbol's history is O(1), and other symbols are never touched.

Second, keep each history in time order. Because updates for one symbol arrive with increasing
timestamps, appending each one to the end keeps the list sorted without ever sorting it. Then:

- `latest` is the last item of the history: O(1).
- `price_at` asks where a time would fit in a sorted list. A **binary search** answers that by
  looking at the middle item and discarding the half that cannot hold the answer, over and over.
  Each step halves the range, so a million entries need about 20 steps (2 to the power 20 is
  about a million) where a scan could need a million: O(log n) against O(n).

Python's `bisect` module does the binary search. `bisect_right(history, t, key=...)` returns the
position just after the last entry whose time is at or before `t`, so the price in force sits one
position earlier. The `key` argument, which makes it compare timestamps only, needs Python 3.10 or
later.

## The classes

One class, `QuoteStore`, owns the dictionary of histories. A class per symbol would earn its place
once a history had behaviour of its own, such as trimming or statistics; for now a list is enough.
The time-order check lives in `update`, the only method that writes, so nothing else can break the
"sorted by time" rule.

## Code

```python
from bisect import bisect_right


class QuoteStore:
    """Latest price per symbol, and the price in force at any earlier time."""

    def __init__(self) -> None:
        # symbol -> [(timestamp, price), ...] with strictly increasing timestamps
        self._history: dict[str, list[tuple[int, float]]] = {}

    def update(self, symbol: str, timestamp: int, price: float) -> None:
        history = self._history.setdefault(symbol, [])
        if history and timestamp <= history[-1][0]:
            raise ValueError(f"{symbol}: timestamp {timestamp} is not after the last")
        history.append((timestamp, price))

    def latest(self, symbol: str) -> float | None:
        history = self._history.get(symbol)
        return history[-1][1] if history else None

    def price_at(self, symbol: str, timestamp: int) -> float | None:
        history = self._history.get(symbol)
        if not history:
            return None
        # position just after the last entry whose time is at or before `timestamp`
        i = bisect_right(history, timestamp, key=lambda entry: entry[0])
        if i == 0:
            return None  # the time is before this symbol's first price
        return history[i - 1][1]


if __name__ == "__main__":
    store = QuoteStore()
    store.update("AAA", 100, 10.0)
    store.update("AAA", 105, 10.5)
    store.update("BBB", 101, 99.0)
    store.update("AAA", 110, 11.0)
    assert store.latest("AAA") == 11.0 and store.latest("BBB") == 99.0
    assert store.price_at("AAA", 107) == 10.5  # between two updates
    assert store.price_at("AAA", 100) == 10.0  # the exact time of an update
    assert store.price_at("AAA", 99) is None  # before the first price
    assert store.price_at("AAA", 500) == 11.0  # after the last update
    assert store.latest("CCC") is None and store.price_at("CCC", 100) is None
    try:
        store.update("AAA", 105, 12.0)  # goes back in time
    except ValueError:
        pass
    else:
        raise AssertionError("an out-of-order update was accepted")
    print("AAA at 107:", store.price_at("AAA", 107), "| latest:", store.latest("AAA"))
```

## Walk-through

After the demo's four updates the store holds two histories.

```text
"AAA" -> [(100, 10.0), (105, 10.5), (110, 11.0)]
"BBB" -> [(101, 99.0)]

latest("AAA")          last item                              -> 11.0
price_at("AAA", 107)   times [100, 105, 110]; bisect_right = 2
                       item 2 - 1 = 1 is (105, 10.5)          -> 10.5
price_at("AAA", 100)   bisect_right = 1 (just after the equal time)
                       item 0 is (100, 10.0)                  -> 10.0
price_at("AAA", 99)    bisect_right = 0: no earlier price     -> None
price_at("AAA", 500)   bisect_right = 3; item 2 is (110, 11.0) -> 11.0
update("AAA", 105, 12.0)   105 <= 110: ValueError, nothing stored
```

The demo prints `AAA at 107: 10.5 | latest: 11.0`.

## Cost

- `update`: O(1) **amortised**: a dictionary lookup and a list append. Now and then the list must
  grow its storage by copying, but averaged over all appends (that is what amortised means) the
  cost per append is constant.
- `latest`: O(1). A lookup and the last item.
- `price_at`: O(log m), where m is the length of that symbol's history.
- Space: O(n) for n updates in total.

## Follow-ups

- **Updates arrive late, or correct an earlier time.** Appending no longer keeps the list sorted.
  Insert at the position binary search finds (`bisect.insort`): the search is O(log m) but the
  insert shifts later items, O(m). If corrections are common, keep per symbol a dict from
  timestamp to price plus a sorted structure of timestamps, such as a balanced search tree
  (Java's `TreeMap`, whose `floorEntry` answers `price_at` directly). `latest` then means
  "largest timestamp", not "last to arrive".
- **List the symbols.** Python dicts keep insertion order, so `list(self._history)` gives the
  symbols in the order they first appeared. Alphabetical order is `sorted(self._history)`,
  O(k log k) for k symbols.
- **The highest price of a symbol, when old prices can be corrected.** Alongside the dict from
  timestamp to price, keep a heap of (price, timestamp) pairs; a correction pushes a new pair and
  leaves the old one in place. To read the maximum, look at the top of the heap and pop it while it
  is **stale**, meaning its price no longer matches the stored price for its timestamp. Python's
  `heapq` is a min-heap, so push negated prices.
- **Memory grows forever.** Keep only a recent window: find the cut-off with binary search and
  delete everything before it with `del history[:i]`. That is O(m), so do it occasionally, in
  batches, not on every update.

## Common mistakes

- Using `bisect_left`: on an exact time match it returns the position of that entry, not the one
  after it, so the price set at that very moment is missed.
- Forgetting the "before the first price" case. If the search returns 0, `history[0 - 1]` is
  `history[-1]`, which in Python is the **last** item: a wrong answer and no error.
- Scanning the history instead of searching it.
- Keeping one list for all symbols, so every query pays for every other symbol's data.
- Relying on time order without saying that you assumed it.
