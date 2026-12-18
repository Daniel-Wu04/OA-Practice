## The task

"Build a queue with a fixed capacity that several threads share. `put(item)` waits while the queue
is full, and `take()` waits while it is empty. Then add a way to shut it down, so that threads
waiting on it stop cleanly instead of waiting forever."

What it really tests: protecting shared data with a lock, and making threads wait for a state
without wasting CPU, without races and without hangs.

## Questions to ask first

1. How many producers (threads that put) and consumers (threads that take)? Any number.
2. In what order do items come out? First in, first out.
3. What happens to items still inside at shutdown? Consumers may still take them: `take` raises
   only once the queue is closed **and** empty. `put` on a closed queue raises at once.
4. Do `put` and `take` need timeouts? Not in the base version.

## The idea

A **thread** is a separate line of execution inside one program; threads share memory. A **race
condition** is a bug whose outcome depends on how the threads' steps interleave. Here: two
consumers both see one item and both remove it, so the second fails on an empty deque. Python's
global interpreter lock does not prevent this, because a thread can be paused between checking the
length and acting on it.

The obvious way to wait is a loop that checks, sleeps a little and checks again ("busy waiting").
It burns CPU, reacts late, and still races unless the check happens under a lock.

The design:

- One **lock**, also called a **mutex** (mutual exclusion), guards the deque and the closed flag:
  only the thread holding it may read or change them. Python's `with self._lock:` is what Java
  writes as a `synchronized` block.
- Two **condition variables** on that same lock, `_not_full` and `_not_empty`. A condition
  variable lets a thread that holds the lock release it, sleep until someone signals a change, and
  take the lock back before carrying on. Releasing and starting to sleep happen as one step, so no
  signal can slip in between. Python's `wait`, `notify` and `notify_all` match Java's `wait`,
  `notify` and `notifyAll`.

Producers wait on `_not_full`, consumers on `_not_empty`. After `put` adds an item it notifies
`_not_empty`, because a consumer can now proceed; after `take` frees a slot it notifies
`_not_full`, for a producer. Notifying the wrong one leaves the thread that could proceed asleep.

The wait sits in a `while` loop, not an `if`, because being woken only means the state **may**
have changed. Between the notify and the woken thread re-taking the lock, another thread can get
the lock first and take the item or the slot. In Java and C++ a wait may even return with no
notify at all (a **spurious wake-up**), and `close` wakes everyone. So after every wake-up the
thread checks again.

A **deadlock** is threads each waiting for something only another can provide, so none moves.
Here it would be a producer polling with `time.sleep` while holding the lock: no consumer could
ever get the lock to make room. `wait` avoids this by releasing the lock while asleep.

Shutdown: `close` sets a flag and calls `notify_all` on both conditions, so every sleeper wakes,
re-checks, sees the flag and leaves.

## The classes

- `Closed` is the exception for "this queue is shut down"; its own class lets callers catch
  exactly this case.
- `BoundedBlockingQueue` owns the deque, the capacity, the closed flag, the lock and both
  conditions, in one object because they are only correct together.

## Code

```python
import threading
from collections import deque
from typing import Any


class Closed(Exception):
    """Raised by put on a closed queue, and by take once closed and empty."""


class BoundedBlockingQueue:
    """First-in, first-out queue of fixed capacity, shared by many threads."""

    def __init__(self, capacity: int) -> None:
        if capacity < 1:
            raise ValueError("capacity must be at least 1")
        self.capacity = capacity
        self._items: deque[Any] = deque()
        self._closed = False
        self._lock = threading.Lock()
        self._not_full = threading.Condition(self._lock)
        self._not_empty = threading.Condition(self._lock)

    def put(self, item: Any) -> None:
        with self._lock:
            while len(self._items) == self.capacity and not self._closed:
                self._not_full.wait()
            if self._closed:
                raise Closed("put on a closed queue")
            self._items.append(item)
            self._not_empty.notify()

    def take(self) -> Any:
        with self._lock:
            while not self._items and not self._closed:
                self._not_empty.wait()
            if not self._items:
                raise Closed("queue is closed and empty")
            item = self._items.popleft()
            self._not_full.notify()
            return item

    def close(self) -> None:
        with self._lock:
            self._closed = True
            self._not_full.notify_all()
            self._not_empty.notify_all()


if __name__ == "__main__":
    q = BoundedBlockingQueue(3)
    outs: list[list[int]] = [[], []]  # one list per consumer, so no sharing

    def produce(start: int) -> None:
        for n in range(start, start + 50):
            q.put(n)

    def consume(out: list[int]) -> None:
        while True:
            try:
                out.append(q.take())
            except Closed:
                return

    producers = [threading.Thread(target=produce, args=(s,)) for s in (0, 50)]
    consumers = [threading.Thread(target=consume, args=(o,)) for o in outs]
    for t in producers + consumers:
        t.daemon = True  # a stuck thread then cannot keep the process alive
        t.start()
    for t in producers:
        t.join(timeout=2)
    q.close()  # consumers now drain what is left, then stop
    for t in consumers:
        t.join(timeout=2)
    assert not any(t.is_alive() for t in producers + consumers), "a thread hung"
    received = sorted(outs[0] + outs[1])
    assert received == list(range(100)), "an item was lost or received twice"
    print("received", len(received), "items, each exactly once")
```

## Walk-through

Capacity 1, one producer P, two consumers C1 and C2. This is one possible order; the scheduler
decides the real one.

```text
1. C1 take(): empty, open     -> waits on not_empty (lock released)
2. C2 take(): empty, open     -> waits on not_empty
3. P put(7): room             -> items [7]; notify not_empty wakes C1
4. P put(8): full (1 of 1)    -> waits on not_full (lock released)
5. C1 gets the lock; the while loop re-checks: items [7]
                              -> pops 7; notify not_full wakes P; returns 7
6. P gets the lock; room      -> items [8]; notify not_empty wakes C2
7. C2 re-checks: items [8]    -> pops 8; returns 8
8. main calls close()         -> closed = True; notify_all on both conditions
9. C1 and C2 call take() again: empty and closed -> raise Closed; both exit
```

The demo does the same with two producers, two consumers, capacity 3 and the numbers 0 to 99.

## Cost

- `put` and `take`: O(1) work while holding the lock (one append or `popleft`, one notify). Time
  spent waiting depends on the other threads, not on the queue.
- `close`: O(w) to wake w waiting threads.
- Space: O(capacity).

## Follow-ups

- **Add timeouts.** `Condition.wait_for(predicate, timeout)` waits until the predicate is true or
  the time runs out, tracking the remaining time across wake-ups. If it returns false, raise.
- **Why `notify` and not `notify_all` in `put`?** One new item lets exactly one consumer proceed;
  `notify_all` would wake them all only for the rest to sleep again. `close` differs: every waiter
  must leave.
- **Another way to shut down.** Producers put a **poison pill**, a special item meaning "stop", one
  per consumer. No flag is needed, but producers must know how many consumers there are.
- **Would you write this at work?** No: `queue.Queue(maxsize=n)` is Python's ready-made version,
  with a `shutdown()` method since Python 3.13. Build it by hand when the interviewer asks.

## Common mistakes

- `if` instead of `while` around `wait`.
- Notifying the wrong condition, or forgetting to notify, so a thread sleeps forever.
- Checking the length outside the lock and acting inside it: the check is stale by then.
- A `close` that sets the flag but wakes no one.
- A `take` that raises as soon as the queue is closed, throwing away items still inside.
