## The task

"Build a cache that holds at most `capacity` entries, with `get(key)` and `put(key, value)`, both
in O(1) time. When the cache is full and a new key arrives, throw out the least recently used
entry." Reading a key, or writing an existing one, counts as using it.

What it really tests: combining two data structures so that each covers the other's weakness, and
keeping the pointer updates correct.

## Questions to ask first

1. What does `get` return for a missing key? Assume `None`, and that `None` is never stored as a
   value. (Some versions return -1.)
2. Can the capacity be zero? Assume at least 1; the constructor rejects anything smaller.
3. Can `put` on an existing key cause an eviction? No: it updates the value and counts as a use,
   but the number of entries does not change.
4. Is the cache shared between threads? Assume not; locking is a follow-up.

## The idea

An **eviction** is removing an entry to make room. The obvious approach keeps a list of keys in
use order; every `get` must find its key and move it to the end, which is O(n) for n entries.
Storing a "last used" time per key instead makes eviction a scan for the oldest time, again O(n).

Two structures each solve half of the problem:

- A **hash map** (Python's `dict`) finds the entry for a key in O(1) on average, but has no notion
  of "least recently used".
- A **doubly linked list** is a chain of nodes in which each node points to the next node and to
  the previous one. It keeps the use order, and once you hold a node you can unlink it, or insert
  it at the front, in O(1) by changing a few pointers.

So the map goes from a key to the list node holding that key's value. The front of the list is the
most recently used entry, the back the least. A `get` finds the node through the map, unlinks it
and puts it back at the front. An eviction takes the node at the back.

Why not a singly linked list, with only `next` pointers? To unlink a node you must change its
predecessor's `next`, and without a `prev` pointer the only way to find the predecessor is to walk
from the head: O(n).

Two **sentinel** nodes, a dummy head and a dummy tail that hold no data and are never removed, take
away the edge cases: every real node always has a neighbour on both sides, so there are no "is
this the first node?" or "is the list empty?" checks.

Each node stores its key as well as its value, because evicting the back node also means deleting
its entry from the map, and the key is how you find that entry.

## The classes

- `_Node` owns one entry: the key, the value, and the `prev` and `next` pointers. The leading
  underscore marks it as internal, Python's unenforced version of Java's `private`.
- `LRUCache` owns the capacity, the map and the two sentinels, and offers `get` and `put`. Every
  pointer change lives in two private helpers, `_remove` and `_add_front`, so if the links go
  wrong there are only two short methods to check.

## Code

```python
from typing import Any


class _Node:
    """One cache entry, linked to its neighbours in order of use."""

    def __init__(self, key: Any = None, value: Any = None) -> None:
        self.key = key
        self.value = value
        self.prev: _Node | None = None
        self.next: _Node | None = None


class LRUCache:
    """Fixed-capacity cache that evicts the least recently used entry."""

    def __init__(self, capacity: int) -> None:
        if capacity < 1:
            raise ValueError("capacity must be at least 1")
        self.capacity = capacity
        self._map: dict[Any, _Node] = {}
        self._head = _Node()  # sentinel: head.next is the most recently used
        self._tail = _Node()  # sentinel: tail.prev is the least recently used
        self._head.next = self._tail
        self._tail.prev = self._head

    def _remove(self, node: _Node) -> None:
        node.prev.next = node.next
        node.next.prev = node.prev

    def _add_front(self, node: _Node) -> None:
        node.prev = self._head
        node.next = self._head.next
        self._head.next.prev = node
        self._head.next = node

    def get(self, key: Any) -> Any | None:
        node = self._map.get(key)
        if node is None:
            return None
        self._remove(node)
        self._add_front(node)
        return node.value

    def put(self, key: Any, value: Any) -> None:
        node = self._map.get(key)
        if node is not None:  # existing key: update and mark as used, no eviction
            node.value = value
            self._remove(node)
            self._add_front(node)
            return
        if len(self._map) == self.capacity:
            lru = self._tail.prev
            self._remove(lru)
            del self._map[lru.key]
        node = _Node(key, value)
        self._map[key] = node
        self._add_front(node)


if __name__ == "__main__":
    cache = LRUCache(2)
    cache.put("a", 1)
    cache.put("b", 2)
    assert cache.get("a") == 1  # "a" is now the most recently used
    cache.put("c", 3)  # full: evicts "b", the least recently used
    assert cache.get("b") is None
    cache.put("a", 10)  # update of an existing key: a use, no eviction
    cache.put("d", 4)  # full: evicts "c"
    assert cache.get("c") is None
    assert cache.get("a") == 10 and cache.get("d") == 4  # "a" is now the oldest
    cache.put("e", 5)  # full: evicts "a"
    result = [cache.get(k) for k in "abcde"]
    assert result == [None, None, None, 4, 5]
    print("get a to e at the end:", result)
```

## Walk-through

Capacity 2. The list is shown between the sentinels H and T, most recently used first.

```text
put("a", 1)   map {a}       list H <-> a <-> T
put("b", 2)   map {a, b}    list H <-> b <-> a <-> T
get("a") -> 1               list H <-> a <-> b <-> T      a moves to the front
put("c", 3)   full: evict T.prev = b, delete map["b"]
              map {a, c}    list H <-> c <-> a <-> T
get("b") -> None            b was evicted
put("a", 10)  existing key: new value, move to the front, no eviction
              map {a, c}    list H <-> a <-> c <-> T
put("d", 4)   full: evict T.prev = c
              map {a, d}    list H <-> d <-> a <-> T
get("c") -> None
get("a") -> 10              list H <-> a <-> d <-> T
get("d") -> 4               list H <-> d <-> a <-> T
put("e", 5)   full: evict T.prev = a
              map {d, e}    list H <-> e <-> d <-> T
get a to e  -> [None, None, None, 4, 5]
```

## Cost

- `get`: O(1) on average (a dict lookup slows down only if many keys collide). One lookup and a
  fixed number of pointer changes.
- `put`: O(1) on average. One lookup, at most one eviction (the back node is `tail.prev`, no
  search) and one insert at the front.
- Space: O(capacity): one node and one dict entry per key.

## Follow-ups

- **Make it thread-safe.** Even `get` changes the list, so two threads can tangle the pointers. Put
  one lock (a mutex; in Java, a `synchronized` method) around the whole body of `get` and `put`.
  In Python that is a `threading.Lock` used as `with self._lock:`.
- **Add expiry (TTL, "time to live").** Store an expiry time in each node
  (`time.monotonic() + ttl`). In `get`, remove an expired entry and return `None`. Expired entries
  nobody reads wait for an eviction or a periodic sweep.
- **How does LFU differ?** LFU evicts the least *frequently* used entry, so each entry keeps a use
  count; a tie usually evicts the least recently used. The O(1) version maps each count to a
  linked list of the entries with that count, and remembers the smallest count.
- **Can you use the standard library?** `collections.OrderedDict` keeps order: `move_to_end(key)`
  on each use and `popitem(last=False)` to evict the oldest do the same in a few lines. Fine in an
  online assessment or real code; in an interview, ask first, because the hand-built list is
  usually what is being tested.

## Common mistakes

- Forgetting to delete the evicted key from the map, so `get` still finds an entry that is gone.
- Evicting before checking whether the key already exists: an update at full capacity then throws
  out an entry for no reason.
- Treating `get` as read-only and not moving the node to the front.
- Overwriting `head.next` before reading it in `_add_front`, which cuts off the rest of the list.
