## The task

"Write a class that is created with a window size. Numbers arrive one at a time through a method
call, and after each one the method returns the average of the most recent `size` numbers. Each
call must take O(1) time, however large the window."

What it really tests: whether you notice the work you keep repeating, and carry a running total
instead of recomputing it.

## Questions to ask first

1. What should it return before `size` numbers have arrived? Assume the average of the numbers so
   far: after two numbers with a window of three, divide by two. Returning `None` until the window
   is full is just as reasonable, so ask rather than assume.
2. Can `size` be zero or negative? Assume at least 1, and reject anything else.
3. Integers or decimals? Either; the method returns a float.
4. Is it called from more than one thread? Assume not.

## The idea

The window is the last `size` numbers. The slow way keeps the numbers and calls `sum()` on the
window after every arrival. That is O(size) per call: with a window of 10,000 and a million
arrivals, about ten billion additions.

Most of that work is repeated. From one call to the next the window changes by at most two numbers:
one comes in and, once the window is full, the oldest goes out. So keep a **running total**, the
sum of the numbers now in the window: add the newcomer, and subtract the number that leaves.

To know which number leaves, keep the window's values in a **queue**, a first-in, first-out line:
new numbers join at the back and the oldest leaves from the front. Python's `collections.deque`
(a double-ended queue) appends at the back and removes from the front in O(1). A plain list is the
wrong tool here: `list.pop(0)` shifts every remaining element one place left, which is O(size).

Each call then does a fixed amount of work: one append, one addition, at most one removal and one
subtraction, and one division.

## The classes

One class, `MovingAverage`, owns three things: the window size, the deque of values and the
running total. The deque and the total change together on every call and nothing outside needs
them, so splitting them across classes would only add plumbing. The class keeps one rule true at
all times: the total equals the sum of the deque (up to float rounding; see Follow-ups). A rule
like that, true before and after every method call, is called an **invariant**, and saying it out
loud in an interview shows you know what could go wrong.

## Code

```python
from collections import deque


class MovingAverage:
    """Average of the last `size` numbers, updated in O(1) per number."""

    def __init__(self, size: int) -> None:
        if size < 1:
            raise ValueError("size must be at least 1")
        self.size = size
        self._window: deque[float] = deque()
        self._total: float = 0  # stays an exact int while the inputs are ints

    def add(self, value: float) -> float:
        """Take the next number and return the average of the window."""
        self._window.append(value)
        self._total += value
        if len(self._window) > self.size:
            self._total -= self._window.popleft()
        return self._total / len(self._window)


if __name__ == "__main__":
    import random

    m = MovingAverage(3)
    results = [m.add(v) for v in [1, 10, 3, 5]]
    assert results[:2] == [1.0, 5.5]
    assert abs(results[2] - 14 / 3) < 1e-9
    assert results[3] == 6.0  # 1 has left the window: (10 + 3 + 5) / 3
    print("averages:", [round(r, 3) for r in results])

    # Compare with the slow version, which re-sums the last 7 numbers every time.
    rng = random.Random(1)
    values = [rng.randint(-50, 50) for _ in range(200)]
    m = MovingAverage(7)
    for i, v in enumerate(values):
        window = values[max(0, i - 6) : i + 1]
        assert abs(m.add(v) - sum(window) / len(window)) < 1e-9
    print("matches the slow version on 200 random numbers")
```

## Walk-through

Window size 3, numbers 1, 10, 3, 5.

```text
add(1)    window [1]           total 1     1 / 1  = 1.0
add(10)   window [1, 10]       total 11    11 / 2 = 5.5
add(3)    window [1, 10, 3]    total 14    14 / 3 = 4.667
add(5)    append 5: window [1, 10, 3, 5], total 19
          length 4 > 3: popleft 1, total 18
          window [10, 3, 5]    total 18    18 / 3 = 6.0
```

The demo prints `[1.0, 5.5, 4.667, 6.0]`, then checks 200 random numbers against the slow
re-summing version.

## Cost

- `add`: O(1). One append, at most one `popleft`, an addition, a subtraction and a division.
- Space: O(size). The deque never holds more than `size` values between calls.
- The slow version: O(size) per call, with the same space.

## Follow-ups

- **After millions of numbers the total drifts.** Floating-point numbers round on every addition
  and subtraction, and in a long-running total the errors build up. Integer inputs keep the total
  an exact Python `int`, so there is no drift. With floats, recompute the total from the window
  every `size` calls: O(size) once per `size` calls is still O(1) per call on average
  (**amortised** O(1)).
- **Can you do it without a deque?** Use a **ring buffer**: a list of `size` slots made up front,
  plus a write index. For each number, subtract the value in the current slot (zero while the
  buffer is still filling), store the new number there, and move the index on with
  `(i + 1) % size`. Keep a count, capped at `size`, for the divisor. Nothing is allocated after
  setup.
- **Return the maximum of the window instead.** A running total cannot do this: when the maximum
  leaves, you cannot "subtract" it. Keep a deque of positions whose values decrease from front to
  back. When a number arrives, pop from the back every value smaller than or equal to it, because
  those can never be the maximum while the newcomer is in the window, then append it. Drop the
  front if it has left the window. The front is now the maximum. Each number is added and removed
  at most once, so this is amortised O(1) per number.

## Common mistakes

- Dividing by `size` before the window is full.
- Using `list.pop(0)`, which is O(size), so the class is no faster than re-summing.
- Calling `sum(self._window)` inside `add`: one short line, but a loop over the whole window.
- An off-by-one in the removal: append first, then remove when the length is *greater* than
  `size`.
- In Java or C++, an integer total divided by an integer count drops the fraction (`7 / 2` is 3).
  In Python, `/` on two integers returns a float; `//` is the operator that rounds down.
