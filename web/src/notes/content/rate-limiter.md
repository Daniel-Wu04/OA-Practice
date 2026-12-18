## The task

"Design a rate limiter: the part of a service that caps how many requests each client can make in
a given time, so no single client can flood it."

What it is really testing: choosing an algorithm and knowing what each one gives up, and keeping
a shared count correct when many servers update it at the same moment.

## Requirements

Functional:

- Cap each client at a set number of requests per time window.
- A refused request gets HTTP 429 Too Many Requests.

Non-functional:

- The check adds very little delay, because it runs before every request.
- Several application servers share the limits: a client's count is the same whichever server it
  reaches.

Assume a client is identified by its API key.

## Estimates

One counter per active client. With 1 million active clients at about 100 bytes each, that is
100,000,000 bytes, about 100 MB, which fits in memory. So the counters can live in a fast
in-memory store.

## API

There is no public API. Inside the system there is one call, `allow(client_id) -> bool`. It sits
at the API gateway (the front door every request passes through before reaching the services) or
in each service, before the real work starts. True means carry on; false means answer 429 at once,
ideally with a `Retry-After` header saying how long to wait.

## Data model

Per client, keyed by client id:

```text
tokens        how many requests the client may make right now (can be fractional)
last_refill   when the tokens were last topped up
```

## High-level design

```text
  client
    |
    v
  load balancer
    |
    +---------------------+
    v                     v
  app server   ...   app server
    |                     |
    |   1. allow(client)? |
    +----------+----------+
               v
    +------------------------+
    | shared in-memory store |      one token bucket per client
    +------------------------+
               |
    2. true: do the real work     false: answer 429 at once
```

Every request asks the store first. The store updates that client's bucket and answers, and only
then does the server do the work.

## Deep dives

### The token bucket

Each client has a bucket that holds up to `capacity` tokens and refills at `rate` tokens a second.
Each request takes one token; an empty bucket means refuse. No timer is needed: on each request
the code works out the time since the last refill and adds that many seconds times `rate`, capped
at `capacity`.

It allows short bursts while holding the average. A full bucket lets `capacity` requests through
at once, which suits real clients that send a few calls together. After that, requests pass only
as fast as tokens arrive. Over any T seconds a client gets at most `capacity + rate * T`
requests, so over long stretches the average cannot exceed `rate`.

```python
class TokenBucket:
    """Up to `capacity` tokens, refilled at `rate` tokens a second; one per request."""

    def __init__(self, capacity: float, rate: float, now: float) -> None:
        self.capacity = capacity
        self.rate = rate
        self.tokens = capacity  # a new client starts with a full bucket
        self.last_refill = now

    def allow(self, now: float) -> bool:
        elapsed = max(0.0, now - self.last_refill)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last_refill = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class RateLimiter:
    """One token bucket per client, made on the client's first request."""

    def __init__(self, capacity: float, rate: float) -> None:
        self.capacity = capacity
        self.rate = rate
        self.buckets: dict[str, TokenBucket] = {}

    def allow(self, client_id: str, now: float) -> bool:
        bucket = self.buckets.get(client_id)
        if bucket is None:
            bucket = TokenBucket(self.capacity, self.rate, now)
            self.buckets[client_id] = bucket
        return bucket.allow(now)


if __name__ == "__main__":
    limiter = RateLimiter(capacity=3, rate=1)  # bursts of 3, then 1 a second
    burst = [limiter.allow("client-a", now=0.0) for _ in range(4)]
    assert burst == [True, True, True, False]
    assert limiter.allow("client-a", now=0.5) is False  # only half a token so far
    assert limiter.allow("client-a", now=1.0) is True   # the half became a whole
    assert limiter.allow("client-a", now=1.0) is False
    assert limiter.allow("client-b", now=1.0) is True   # its own, full bucket
    later = [limiter.allow("client-a", now=60.0) for _ in range(4)]
    assert later == [True, True, True, False]  # idle a minute, still only 3
    print("burst:", burst, "after a minute idle:", later)
```

The time is passed in as `now`, so the demo is the same on every run. With a capacity of 3 and
a rate of 1 a second, three requests at time 0 pass and the fourth is refused. At 0.5 seconds
there is half a token, so the request is refused; at 1.0 it has become a whole one. A minute of
rest refills the bucket only to 3.

### Fixed window and sliding log

- **Fixed window counter:** count each client's requests per window, such as per minute, and
  reset at the start of each. Simple, one number per client. But a client can spend its whole
  limit at the end of one window and again at the start of the next, so up to twice the limit
  gets through across the boundary.
- **Sliding window log:** store a timestamp per request; on each new one, drop those older than
  the window and count the rest. Exact, but memory grows with the limit.

The token bucket keeps two numbers per client and has no boundary spike.

### Sharing limits across servers

With several servers, all must see one bucket per client, so the buckets live in a shared
in-memory store (Redis is a well-known example). The danger is a race: servers A and B both read
"1 token left", both take it, and both allow the request. So read, refill and take must be one
atomic step, done inside the store so nothing can slip in between (in Redis, a small script the
store runs as one step). A lock in your own code, Java's `synchronized` or Python's
`threading.Lock`, cannot help: it only stops threads in the same server.

If the store is down, the limiter can **fail open** (let every request through unchecked) or
**fail closed** (refuse them all). For a public API I would fail open: the limiter guards against
overuse, and refusing everyone would turn a limiter outage into a full outage for every honest
client. Fail closed suits limits that guard something costly or sensitive, such as login
attempts.

## Trade-offs and follow-ups

- **Limits per plan:** look up `capacity` and `rate` per client instead of one global pair.
- **Idle clients:** a bucket left alone for `capacity / rate` seconds is full again, the same as
  a new one, so the store can expire it then and save memory.
- **Fewer trips to the store:** each server keeps a small local allowance and syncs now and then,
  trading exactness for speed.

## Common mistakes

- Reading and then writing the count as two separate steps on a shared store.
- Keeping limits in each server's memory when there are several servers.
- Choosing a fixed window without knowing about the boundary burst.
- Answering with 403 or 500 instead of 429.
- Never deciding what happens when the store is down.
