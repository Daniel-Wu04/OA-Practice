## The task

"Design a URL shortener: a service that turns a long web address into a short link, and sends
anyone who opens the short link on to the original address."

What it is really testing: whether you notice the system is read-heavy and make the redirect path
fast, and whether you can make unique short codes on several servers at once.

## Requirements

Functional:

- Create a short link for a long URL.
- Redirect a short link to its long URL.
- Links do not change once made.

Non-functional:

- Redirects are fast and highly available: a dead short link breaks every page that uses it.
- There are far more redirects than new links, so the design favours reads.

Out of scope here: custom codes, user accounts, expiry and click counts.

## Estimates

```text
new links   100,000,000 a month / (30 x 86,400 seconds) = 38.6: about 40 a second
redirects   40 a second x 100 redirects per link          = about 4,000 a second
records     100,000,000 a month x 12 months x 5 years      = 6,000,000,000
storage     6,000,000,000 x 500 bytes = 3,000,000,000,000 bytes = about 3 TB
```

What this tells us: writes are light, reads are a hundred times heavier and deserve a cache, and
3 TB is too much to hold in memory, so every link lives on disk in the store and only popular
codes sit in the cache.

## API

- `POST /links` with the long URL in the body. It answers `201 Created` with the new code, such
  as `{"code": "agIdyfI"}`.
- `GET /<code>` answers with a redirect whose `Location` header holds the long URL, or
  `404 Not Found` for an unknown code.

The redirect status matters:

- **301 Moved Permanently.** Browsers cache it, so later clicks from that browser may go
  straight to the long URL and skip your server: less load, but those clicks are invisible.
- **302 Found**, a temporary redirect. Browsers do not keep it by default, so every click comes
  through you and can be counted.

Links never change and counting is out of scope, so 301 is safe here; switch to 302 when click
counts become a requirement.

## Data model

One record per link:

```text
code         "agIdyfI"           the key
long_url     the original address
created_at   when the link was made
```

The only query is "find the record for this code", with no joins, so a key-value store fits: a
database that stores and fetches values by key, and spreads keys over machines easily.

## High-level design

```text
  client
    |
    v
  load balancer
    |
    +--------------------+
    v                    v
  app server   ...   app server        (stateless: any one can answer)
    |                    |
    +---------+----------+
              |
              |   1. look up the code      +-------+
              +--------------------------> | cache |
              |                            +-------+
              |   2. on a miss, read here  +-----------------+
              +--------------------------> | key-value store |
                                           +-----------------+
```

- **Create:** the app server takes the next number from its block, writes it in base 62, saves
  the record in the store and returns the code.
- **Redirect:** the app server asks the cache. On a hit it answers at once; on a miss it reads
  the store, puts the result in the cache, then answers.

## Deep dives

### Making the code: unique numbers in base 62

Give each link a unique number and write it in base 62, using a-z, A-Z and 0-9. Each character
has 62 choices, so seven characters give 62^7 = 3,521,614,606,208 codes, about 3.5 trillion: far
more than the 6 billion that five years need. Unique numbers give unique codes, so there is no
collision to check.

```python
import string

ALPHABET = string.ascii_lowercase + string.ascii_uppercase + string.digits
BASE = len(ALPHABET)  # 62
VALUE = {char: index for index, char in enumerate(ALPHABET)}


def encode(number: int, width: int = 7) -> str:
    """Write a number in base 62, padded on the left to `width` characters."""
    if number < 0:
        raise ValueError("number must not be negative")
    digits = []
    while True:
        number, remainder = divmod(number, BASE)
        digits.append(ALPHABET[remainder])
        if number == 0:
            break
    return "".join(reversed(digits)).rjust(width, ALPHABET[0])


def decode(code: str) -> int:
    """Turn a base-62 code back into its number."""
    number = 0
    for char in code:
        number = number * BASE + VALUE[char]
    return number


if __name__ == "__main__":
    assert BASE == 62 and BASE ** 7 == 3_521_614_606_208
    assert encode(0) == "aaaaaaa" and encode(61) == "aaaaaa9"
    assert encode(62) == "aaaaaba"  # 62 is "10" in base 62: b = 1, a = 0
    for number in (0, 1, 61, 62, 125, 6_000_000_000, BASE ** 7 - 1):
        assert decode(encode(number)) == number
    assert encode(BASE ** 7 - 1) == "9999999"
    print(encode(125), encode(6_000_000_000), decode(encode(6_000_000_000)))
```

`divmod` gives the quotient and the remainder together; each remainder is one digit, lowest
first, so the digits are reversed at the end. `rjust` pads short codes with `a`, the digit zero.
The program prints `aaaaacb agIdyfI 6000000000`.

Where does the number come from with several servers? One counter called on every create would
be a bottleneck and a single point of failure. Instead, each server takes a block of numbers from
a shared counter, say a thousand at a time, and hands them out from memory until the block runs
out. A crashed server wastes the rest of its block: harmless with 3.5 trillion codes.

### Hashing the URL instead

A hash function turns any input into a fixed-size value that looks random. Hash the long URL,
keep seven base-62 characters, and the same URL always gets the same code. But different URLs can
share those seven characters, and with billions of links such collisions will happen many times.
So every create must check whether the code belongs to another URL and, if so, change the input
and hash again: an extra read on every write, plus an insert-if-absent write so two servers
cannot claim one code at once. The counter avoids all of this.

### Caching popular codes

Clicks tend to bunch on a small share of links. The app server looks in the cache first; on a
miss it reads the store and fills the cache (cache-aside). When the cache is full it drops the
least recently used entry (LRU), so popular codes stay. Links never change, so a cached entry can
never be out of date: no invalidation, the hardest part of most caches.

## Trade-offs and follow-ups

- **301 or 302:** less traffic against counting every click.
- **The same long URL twice** gets two codes here. Reusing one needs a lookup from URL to code:
  an extra index and an extra read on every create.
- **Guessable codes:** consecutive numbers make neighbouring codes, so anyone can walk through
  links by counting. Scrambling the number with a fixed one-to-one mapping first hides the order.
- **Abuse:** rate-limit link creation per client.

## Common mistakes

- Designing the write path first, when reads are a hundred times heavier.
- Random or hashed codes with no collision check.
- One shared counter called on every create.
- Choosing 301 without noticing that it hides later clicks.
- Forgetting the `404` for an unknown code.
