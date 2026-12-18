import type { Card } from '@lp/shared';

export const sdScenarios: Card[] = [
  {
    id: 'sdx-read-heavy-database',
    topic: 'sd-scenarios',
    question: 'Product pages are slow at peak times: database CPU is at 95%, and 9 in 10 of its queries are the same few product reads. Which action helps most?',
    answer:
      'Cache the results of the repeated reads, in memory in front of the database.\nThe bottleneck is the database CPU, and 9 in 10 queries repeat the same reads: a cache answers those without touching the database.\nMore web servers would send the database even more queries, a queue cannot help a page that needs its data now, and bigger disks do not cut CPU load.',
    right: 'Cache the results of the repeated product reads',
    wrong: [
      'Add more web servers behind the load balancer',
      'Put the product reads on a message queue',
      'Give the database server bigger disks',
    ],
  },
  {
    id: 'sdx-write-volume-one-database',
    topic: 'sd-scenarios',
    question: 'An app\u2019s writes have outgrown the largest database machine available, while its reads are already cached and spread over read replicas. Which action helps most?',
    answer:
      'Shard the data: split it by a key across several databases, so each one takes only its share of the writes.\nReads are handled already; the cause is write volume beyond what one machine can take, and only splitting the data spreads the writes.\nRead replicas each apply every write, so they add no write capacity; a CDN and a bigger cache only help reads.',
    right: 'Shard the data across several databases',
    wrong: [
      'Add more read replicas to share the load',
      'Put a CDN in front of the whole app',
      'Give the read cache more memory',
    ],
  },
  {
    id: 'sdx-traffic-spike-orders',
    topic: 'sd-scenarios',
    question: 'A flash sale brings ten times the usual number of orders for five minutes, and the order processor falls over and loses orders. Which action helps most?',
    answer:
      'Queue the orders and let the processor work through them at a steady rate.\nThe cause is a short burst larger than the processor can take at once; the queue holds the extra orders safely until it catches up, so none are lost.\nA CDN serves static files, an index speeds up lookups, and DNS only decides where traffic goes: none of them absorbs a burst.',
    right: 'Queue the orders and process them at a steady rate',
    wrong: [
      'Serve the sale pages from a CDN near the users',
      'Add an index to the database\u2019s orders table',
      'Change the DNS records to point at a new address',
    ],
  },
  {
    id: 'sdx-one-server-outage',
    topic: 'sd-scenarios',
    question: 'A website runs on a single application server and goes down whenever that server crashes or a new version is deployed. Which action helps most?',
    answer:
      'Run several application servers behind a load balancer with health checks (regular test requests that show whether a server is working).\nThe cause is a single point of failure: one server whose loss takes the site down. With several, one can crash or be updated while the others serve.\nA larger server is still one server, a cache cannot serve the site once the server is gone, and sharding splits the data, not the application.',
    right: 'Run several servers behind a health-checking load balancer',
    wrong: [
      'Move the application onto one larger, more powerful server',
      'Put a cache in front of the single application server',
      'Shard the database across several smaller machines',
    ],
  },
  {
    id: 'sdx-global-users-slow-images',
    topic: 'sd-scenarios',
    question: 'Users far from the data centre wait several seconds for product images, while API calls from the same users return quickly. Which action helps most?',
    answer:
      'Serve the images from a CDN (servers around the world holding copies of files), so each user downloads them from a server nearby.\nThe cause is distance: large files travel a long way, while the small API replies are already fast.\nDatabase replicas, a queue and more application servers all speed up the back end, which is not the slow part here.',
    right: 'Serve the images from a CDN close to the users',
    wrong: [
      'Add read replicas of the product database',
      'Put image requests on a message queue',
      'Add more application servers behind the load balancer',
    ],
  },
  {
    id: 'sdx-double-charge-on-retry',
    topic: 'sd-scenarios',
    question: 'A payment request times out, the client retries it, and the customer is charged twice. Which action helps most?',
    answer:
      'Send an idempotency key (a unique id for that one payment) with the request; the server recognises a retry and returns the first result instead of charging again.\nThe cause: the server cannot tell a retry from a new payment.\nA longer timeout makes timeouts rarer, but any retry can still charge twice; a cached page and a rate limiter cannot tell a retry from a new payment either.',
    right: 'Send a unique idempotency key with each payment request',
    wrong: [
      'Give the client a longer timeout and change nothing else',
      'Cache the payment page so it loads faster on a retry',
      'Put a rate limiter in front of the payment service',
    ],
  },
  {
    id: 'sdx-url-shortener-code',
    topic: 'sd-scenarios',
    question: 'A URL shortener turns long links into short codes such as abc12XY. What is a standard way to make each code, and how many codes do seven characters allow?',
    answer:
      'Take a unique number (from a counter or an id generator) and write it in base 62, using the characters a-z, A-Z and 0-9.\nUnique numbers give unique codes, so two links never get the same code.\nSeven base-62 characters give 62⁷ = 3,521,614,606,208 codes: about 3.5 trillion. Seven decimal digits would give only 10 million.\nHashing the URL and keeping a few characters, or picking random characters, can give two links the same code, so each new code must be checked.',
    right: 'Write a unique number in base 62; seven characters give about 3.5 trillion codes',
    wrong: [
      'Write a unique number in base 62; seven characters give about 3.5 billion codes',
      'Write a unique number in base 10; seven digits give about 3.5 trillion codes',
      'Pick seven random characters; with 3.5 trillion codes a clash can never happen',
    ],
  },
  {
    id: 'sdx-url-shortener-reads',
    topic: 'sd-scenarios',
    question: 'A URL shortener serves far more redirects (short code to long URL) than it creates new links. How should the redirect path be designed?',
    answer:
      'A key-value lookup from code to long URL, with a cache in front for popular codes.\nA redirect arrives with the code and needs one value found by one key: a key-value store (a database that stores and fetches values by key) does that fast, with no joins.\nClicks cluster on popular links, so a cache (fast in-memory storage) answers most redirects without reaching the database.\nA redirect needs its answer at once, so batching requests in a queue would only add delay.',
    right: 'A key-value lookup from code to long URL, with a cache in front for popular codes',
    wrong: [
      'A key-value lookup from long URL to code, with a cache in front for new links',
      'A join of the codes, users and clicks tables on every redirect, with no cache',
      'A queue that collects redirect requests and answers them in batches every second',
    ],
  },
  {
    id: 'sdx-news-feed-fanout',
    topic: 'sd-scenarios',
    question: 'A news feed can be built by fan-out on write (copy each new post into every follower\u2019s stored feed) or fan-out on read (gather posts when a feed is opened). Which suits an account with 50 million followers, and why?',
    answer:
      'Fan-out on read for that account: with fan-out on write, one post would mean 50 million feed writes.\nFan-out on write makes reading cheap, since each feed is ready, but its cost grows with the follower count.\nFan-out on read makes posting cheap but reading slower, since each feed is assembled when it is opened.\nMany systems mix the two: fan-out on write for most accounts, with posts from very large accounts merged in when a feed is read.',
    right: 'Fan-out on read, because copying each post into 50 million feeds costs too much',
    wrong: [
      'Fan-out on write, because 50 million followers then get the fastest feed loads',
      'Fan-out on write, because each post is stored once, however many followers',
      'Fan-out on read, because reading a feed is faster than with fan-out on write',
    ],
  },
  {
    id: 'sdx-interview-steps',
    topic: 'sd-scenarios',
    question: 'In a system design interview, in what order should you work through the problem?',
    answer:
      'Requirements, estimates, API, data model, high-level design, then a deep dive.\nFirst clarify the functional requirements (what the system must do) and the non-functional ones (scale, speed, availability), then estimate the load.\nThe API (the calls clients make) and the data model (what is stored, and how) follow from those; then the high-level design (the main parts and how they connect).\nLast, go deep on bottlenecks and trade-offs. Picking a database or drawing boxes first means designing before you know what is needed.',
    right: 'Requirements, estimates, API, data model, high-level design, deep dive',
    wrong: [
      'Database choice, requirements, estimates, API, high-level design, deep dive',
      'High-level design, deep dive, requirements, estimates, API, data model',
      'Requirements, deep dive, estimates, data model, high-level design, API',
    ],
  },
];
