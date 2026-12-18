import type { Card } from '@lp/shared';

export const sdBuildingBlocks: Card[] = [
  {
    id: 'sdb-request-path',
    topic: 'sd-building-blocks',
    question: 'A user opens a page on a large website. In what order does the request usually meet these parts: application server, DNS lookup, cache or database, load balancer?',
    answer:
      'DNS lookup, then load balancer, then application server, then cache or database.\nDNS (the domain name system) turns the site\u2019s name into an IP address, the network address to send to; nothing can be reached before that.\nThe load balancer receives the request at that address and passes it to one of several application servers.\nThe application server runs the code and fetches data: from the cache if it has it, otherwise from the database.',
    right: 'DNS lookup, load balancer, application server, cache or database',
    wrong: [
      'Load balancer, DNS lookup, application server, cache or database',
      'DNS lookup, application server, load balancer, cache or database',
      'DNS lookup, cache or database, load balancer, application server',
    ],
  },
  {
    id: 'sdb-dns',
    topic: 'sd-building-blocks',
    question: 'What does DNS do when a browser opens a website by its name, and how long can the result be reused?',
    answer:
      'It turns the domain name, such as example.com, into an IP address: the numeric network address of the server to connect to.\nThe result is cached (kept for reuse) by the browser, the operating system and DNS servers along the way, for the record\u2019s TTL (time to live), a number of seconds set in the record.\nThat is why a changed record can take a while to reach every user, and why repeat visits often skip the lookup.',
    right: 'Turns the domain name into an IP address; the result is cached for the record\u2019s TTL',
    wrong: [
      'Turns the domain name into an IP address; the result is looked up fresh for every request',
      'Encrypts the connection to the site; the key is cached until the browser is closed',
      'Sends the request to a nearby copy of the site; the copy is cached until the page changes',
    ],
  },
  {
    id: 'sdb-load-balancer',
    topic: 'sd-building-blocks',
    question: 'A website runs on four identical application servers behind a load balancer. What does the load balancer do, and what does it do when one server crashes?',
    answer:
      'It spreads incoming requests over the four servers, so no one server takes all the load.\nIt sends each server a health check (a small test request) every few seconds; a server that fails it gets no traffic until it passes again.\nSo one crash does not take the site down: the other three take its share.\nEach request goes to one server only, and the load balancer stores no data of its own.',
    right: 'Spreads requests across the servers and stops sending to any that fails its health check',
    wrong: [
      'Sends each request to all four servers and returns whichever reply comes back first',
      'Copies data between the four servers so they match, and rebuilds a crashed one from the rest',
      'Spreads requests across the servers and pauses all traffic until the crashed one is back',
    ],
  },
  {
    id: 'sdb-lb-algorithms',
    topic: 'sd-building-blocks',
    question: 'Four identical servers handle requests that vary a lot: some finish in 10 milliseconds, others take 10 seconds, and with round robin some servers pile up slow requests while others sit idle. Which load-balancing method fits better?',
    answer:
      'Least connections: each new request goes to the server with the fewest requests still in progress, so a server stuck on slow work gets fewer new ones.\nRound robin hands requests to the servers in turn, whatever each is doing; weighting it by server size changes nothing when the servers are identical.\nHashing by client (for example by IP address) always sends one client to the same server: it keeps a client in one place, it does not even out busy servers.\nRandom choice, like round robin, ignores how busy each server is.',
    right: 'Least connections: pick the server with the fewest requests in progress',
    wrong: [
      'Hashing by client IP address: always send each client to the same server',
      'Random choice: send each request to any one server, picked at random',
      'Weighted round robin: send each server a share in proportion to its size',
    ],
  },
  {
    id: 'sdb-stateless-servers',
    topic: 'sd-building-blocks',
    question: 'A website keeps each logged-in user\u2019s session in the memory of the web server that handled the login. What goes wrong when it adds more servers behind a load balancer, and what is the usual fix?',
    answer:
      'The user\u2019s next request may land on another server, which has no record of the session (the data saying who is logged in), so the user appears logged out.\nThe fix is stateless servers, which keep no session data in their own memory.\nPut the session in a shared store that all servers read, or in a signed token (data the server signs so tampering shows) that the client sends with each request.\nThen any server can handle any request, and adding servers is easy.\nMore memory does not help: the session would still live on one server only.',
    right: 'Requests reach servers that lack the session; keep sessions in a shared store or a token',
    wrong: [
      'Nothing goes wrong; the load balancer carries each session along with every request',
      'Requests reach servers that lack the session; give every server more memory for sessions',
      'Sessions get mixed up between users; give each web server its own separate database',
    ],
  },
  {
    id: 'sdb-api-gateway',
    topic: 'sd-building-blocks',
    question: 'A company has twenty back-end services, and each checks logins and limits request rates in its own way. What single component in front of them all can take over that shared work?',
    answer:
      'An API gateway: one entry point that every client request passes through before it reaches a service.\nIt does the shared work once: authentication (checking who the caller is), rate limiting (capping requests per client) and routing (sending each request to the right service).\nA message queue only holds work for later, a content delivery network only serves stored files near users, and a read replica only copies data: none of them checks the caller.',
    right: 'An API gateway: one entry point that checks logins, limits rates and routes requests',
    wrong: [
      'A message queue: it holds each request until a service is free to check and process it',
      'A content delivery network: it serves each service\u2019s replies from servers near the user',
      'A read replica: a copy of the database that every service reads its login rules from',
    ],
  },
  {
    id: 'sdb-cdn',
    topic: 'sd-building-blocks',
    question: 'What is a content delivery network (CDN), and what kind of content is it mainly for?',
    answer:
      'Servers spread around the world that keep copies of static files (files that are the same for every user: images, video, scripts) and serve each user from a nearby one.\nThe shorter distance cuts the wait, and the main servers get far fewer requests.\nIt serves users all the time, unlike a backup site kept in reserve.\nIt copies files, not the database, so writes and pages built for one user still go to the main servers.',
    right: 'Servers around the world that keep copies of static files and serve users from a nearby one',
    wrong: [
      'Servers around the world that hold copies of the database and take writes from nearby users',
      'Servers in one data centre that build each page fresh and send it over a faster network',
      'A second data centre holding a backup of every file, used only when the main one fails',
    ],
  },
  {
    id: 'sdb-cache-what',
    topic: 'sd-building-blocks',
    question: 'What is a cache, and what happens on a cache hit and on a cache miss?',
    answer:
      'A cache keeps the results of slow work (a database query, a built page) in fast storage, usually memory, so the next request for them is quick.\nHit: the item is in the cache and is served straight from it.\nMiss: it is not, so the request goes on to the source (such as the database), and the result is usually saved in the cache for next time.\nA cache holds only some of the data and may drop any entry; the source keeps the full, real copy.',
    right: 'Fast storage for results of slow work; a hit is served from it, a miss goes on to the source',
    wrong: [
      'Fast storage for results of slow work; a hit goes on to the source, a miss is served from it',
      'A full permanent copy of the database; a hit is a matching row, a miss is a row not found',
      'A line of slow requests waiting their turn; a hit is handled at once, a miss waits in line',
    ],
  },
  {
    id: 'sdb-cache-eviction',
    topic: 'sd-building-blocks',
    question: 'A full cache must drop an entry to make room for a new one. Which eviction policy drops the entry that has gone unused for the longest time?',
    answer:
      'LRU (least recently used): it drops the entry whose last use is furthest in the past.\nLFU (least frequently used) drops the entry used the fewest times, even if it was used a moment ago.\nTTL (time to live) expiry drops entries older than a set age, whether or not the cache is full.\nFIFO (first in, first out) drops the entry added earliest, however recently it was used.',
    right: 'LRU (least recently used)',
    wrong: ['LFU (least frequently used)', 'TTL (time to live) expiry', 'FIFO (first in, first out)'],
  },
  {
    id: 'sdb-message-queue',
    topic: 'sd-building-blocks',
    question: 'What does a message queue between two services do, and what are its two main benefits?',
    answer:
      'Producers (services that send work) put messages on the queue; consumers (services that do the work) take them off later, at their own pace.\nDecoupling: the producer does not wait for the consumer, which can be slow or briefly down without the producer noticing.\nAbsorbing bursts: a sudden spike waits in the queue instead of overwhelming the consumers.\nIt does not keep query results (a cache does) or pick a server for a live request (a load balancer does).',
    right: 'Producers add messages that consumers take off later; it decouples them and absorbs bursts',
    wrong: [
      'It keeps results of slow queries in memory; it cuts database load and speeds up reads',
      'It hands each request to the least busy of several servers; it balances load and hides crashes',
      'It sends each message to a consumer and waits for the reply; it makes every call faster',
    ],
  },
  {
    id: 'sdb-sync-vs-async',
    topic: 'sd-building-blocks',
    question: 'After an order is placed, the shop sends a confirmation email that takes 3 seconds, and the customer waits on the order page until it has gone. How should this change?',
    answer:
      'Make it asynchronous (done after the reply, not while the customer waits): save the order, put a send-email job on a queue, and answer the customer at once.\nA background worker (a separate process) takes the job off the queue and sends the email moments later.\nThe customer no longer waits, and if the email service is slow or down, orders still go through and the job can be retried.\nA bigger machine or a cache might trim the 3 seconds, but the customer would still wait on an email the order does not need.',
    right: 'Answer the customer at once; a background worker sends the email from a queue',
    wrong: [
      'Keep the wait, but move the email service to a bigger machine to cut the 3 seconds',
      'Keep the wait, but cache the email so that the next order sends it faster',
      'Send the email first, and save the order only once the email is confirmed sent',
    ],
  },
  {
    id: 'sdb-rate-limiter',
    topic: 'sd-building-blocks',
    question: 'What does a rate limiter in front of an API do, and what does a client that goes over its limit get back?',
    answer:
      'It caps how many requests one client (by API key, user or IP address) may make in a time window, such as 100 a minute, and refuses the rest with HTTP 429 Too Many Requests.\nThat protects the service from abuse and from overload by any one client, so other clients still get served.\nThe refusal often carries a Retry-After header (a response field saying when to try again).\n401 means the caller is not authenticated (not logged in) and 413 means a request body is too large: neither is about how often a client calls.',
    right: 'Caps each client\u2019s requests per time window; requests over it get HTTP 429',
    wrong: [
      'Caps each client\u2019s requests per time window; requests over it get HTTP 401',
      'Caps the size of each request body; requests over it get HTTP 413',
      'Checks each request\u2019s login token; requests without one get HTTP 429',
    ],
  },
];
