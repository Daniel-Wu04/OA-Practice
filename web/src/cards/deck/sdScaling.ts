import type { Card } from '@lp/shared';

export const sdScaling: Card[] = [
  {
    id: 'sds-vertical-vs-horizontal',
    topic: 'sd-scaling',
    question: 'What is the difference between scaling vertically and scaling horizontally, and what does each cost?',
    answer:
      'Vertical: a bigger machine (more CPU and memory). Simple, with no code changes, but there is a largest machine you can get, and it is still one point of failure.\nHorizontal: more machines. No hard ceiling, and one can fail while the rest carry on.\nThe cost of horizontal: it needs a load balancer and stateless servers (servers that keep no user data in their own memory).',
    right: 'Vertical: a bigger machine, simple but capped. Horizontal: more machines, no cap but more parts',
    wrong: [
      'Vertical: more machines, simple but capped. Horizontal: a bigger machine, no cap but more parts',
      'Vertical: more servers in one data centre. Horizontal: the same servers spread over regions',
      'Vertical: a bigger machine, with no upper limit. Horizontal: more machines, capped at a few',
    ],
  },
  {
    id: 'sds-single-point-of-failure',
    topic: 'sd-scaling',
    question: 'Two application servers sit behind one load balancer and share one database, as drawn. Which parts are single points of failure, and what is the fix?',
    code: `           users
             |
       load balancer
       |           |
   app server  app server
       |           |
       +-----+-----+
             |
         database`,
    answer:
      'The load balancer and the database: each is a single point of failure, a part whose failure takes the whole system down.\nThe app servers are not: if one fails, the load balancer sends all traffic to the other.\nA load balancer is a machine like any other and can fail too.\nThe fix is redundancy (a spare for each such part): a standby load balancer, and a database replica that can take over.',
    right: 'The load balancer and the database; give each a standby that can take over',
    wrong: [
      'The two app servers; add a third, so that two remain after one fails',
      'Only the database; the load balancer just passes traffic, so it cannot fail',
      'None of them; having two app servers already makes the whole system redundant',
    ],
  },
  {
    id: 'sds-failover',
    topic: 'sd-scaling',
    question: 'What is the difference between active-passive and active-active failover?',
    answer:
      'Active-passive: one primary serves all traffic while a standby, kept up to date, waits; when the primary fails, the standby takes over (failover).\nActive-active: every copy serves traffic all the time; when one fails, the others carry its share.\nActive-passive is simpler but leaves the standby idle; active-active uses every machine, but each must have room for extra load.',
    right: 'Active-passive: a standby takes over when the primary fails. Active-active: all copies serve at once',
    wrong: [
      'Active-passive: all copies serve at once. Active-active: a standby takes over when the primary fails',
      'Active-passive: one copy takes reads, the other writes. Active-active: both take reads and writes',
      'Active-passive: the copies take turns, swapping every few hours. Active-active: all copies serve at once',
    ],
  },
  {
    id: 'sds-latency-vs-throughput',
    topic: 'sd-scaling',
    question: 'What is the difference between latency and throughput?',
    answer:
      'Latency is the time one request takes from start to finish, waiting and work included: for example 200 milliseconds.\nThroughput is how many requests the system completes per unit of time: for example 5,000 a second. It is a rate, not a duration.\nThey are separate: adding servers can raise throughput without making any single request faster.',
    right: 'Latency: how long one request takes. Throughput: how many requests finish per second',
    wrong: [
      'Latency: how many requests finish per second. Throughput: how long one request takes',
      'Latency: how long a request waits in a queue. Throughput: how long the work itself takes',
      'Latency: the time of the slowest request. Throughput: the average time of all requests',
    ],
  },
  {
    id: 'sds-availability-nines',
    topic: 'sd-scaling',
    question: 'A service promises 99.9% availability. About how much downtime a year does that allow?',
    answer:
      'About 8.8 hours a year.\nA year has about 8,760 hours (365 × 24), and 0.1% of that is about 8.8 hours.\nEach extra nine divides the allowance by ten: 99% allows about 3.7 days, 99.99% about 53 minutes, 99.999% about 5 minutes.',
    right: 'About 8.8 hours',
    wrong: ['About 53 minutes', 'About 3.7 days', 'About 5 minutes'],
  },
  {
    id: 'sds-availability-in-series',
    topic: 'sd-scaling',
    question: 'A request must pass through two services in a row, and each is available 99.9% of the time. About how available is the whole path?',
    answer:
      'About 99.8%: 0.999 × 0.999 = 0.998001.\nThe request succeeds only when both services are up, so their availabilities multiply.\nEach part added in series (one after another) lowers the total, so the chain is less available than its weakest part.',
    right: 'About 99.8%',
    wrong: ['About 99.9%', 'About 99.99%', 'About 99.0%'],
  },
  {
    id: 'sds-estimate-requests-per-second',
    topic: 'sd-scaling',
    question: 'A service gets 10 million requests a day. Roughly how many requests a second is that on average?',
    answer:
      'About 100 a second (about 116 without rounding).\nA day has 86,400 seconds; round it to 100,000 for mental arithmetic.\n10,000,000 ÷ 100,000 = 100. Without rounding: 10,000,000 ÷ 86,400 ≈ 116.\nTraffic is not spread evenly over the day, so the busiest hours run above this average.',
    right: 'About 100 a second',
    wrong: ['About 10 a second', 'About 1,000 a second', 'About 10,000 a second'],
  },
  {
    id: 'sds-estimate-storage',
    topic: 'sd-scaling',
    question: 'Users upload 100 million photos a day, averaging 2 MB each. About how much new storage does that need per day?',
    answer:
      'About 200 TB a day.\n100,000,000 photos × 2 MB = 200,000,000 MB.\n200,000,000 MB = 200,000 GB = 200 TB, dividing by 1,000 at each step; 2 PB would be 2,000 TB.',
    right: 'About 200 TB',
    wrong: ['About 200 GB', 'About 2 TB', 'About 2 PB'],
  },
  {
    id: 'sds-idempotency',
    topic: 'sd-scaling',
    question: 'What does it mean for an operation to be idempotent, and why does it matter when a client retries a request?',
    answer:
      'Doing it twice has the same effect as doing it once.\nFor example, "set the balance to 50" is idempotent; "add 10 to the balance" is not: run twice, it adds 20.\nA client whose request timed out cannot tell whether it went through; if the operation is idempotent, sending it again is safe.\nIt can still change data (setting a value does), and it is not about all-or-nothing (that is atomicity) or about timing.',
    right: 'Repeating it has the same effect as doing it once, so a client can safely retry it',
    wrong: [
      'It never changes any data, so calling it any number of times is always harmless',
      'It happens all at once or not at all, so a failed try leaves no partial change',
      'It finishes within a fixed time, so a client knows exactly when to give up and retry',
    ],
  },
  {
    id: 'sds-retries-backoff',
    topic: 'sd-scaling',
    question: 'A service slows down, and thousands of clients retry every failed request once a second, so the service never recovers. What should the clients do instead?',
    answer:
      'Retry with exponential backoff and jitter, and give up after a few tries.\nExponential backoff: wait longer after each failure, for example doubling the wait each time, so the total load drops while the service is struggling.\nJitter: add a random extra wait, so clients that failed together do not all retry at the same moment.\nA fixed wait keeps the clients retrying in step, and retrying sooner or to two servers at once only adds load.',
    right: 'Wait longer after each failure, plus a random extra wait, so the retries spread out',
    wrong: [
      'Wait a fixed 5 seconds after each failure, the same for every client, then retry',
      'Retry at once with no wait, so that each request gets through sooner',
      'Keep retrying every second, but send each retry to two servers at once',
    ],
  },
  {
    id: 'sds-circuit-breaker',
    topic: 'sd-scaling',
    question: 'A product page calls a recommendations service that has stopped responding: every request waits 30 seconds for a timeout, and the web servers run out of threads. Which pattern fixes this, and how does it work?',
    answer:
      'A circuit breaker: after repeated failures it opens (stops passing calls through), so calls fail at once or return a fallback (a default answer) instead of waiting 30 seconds.\nThreads are freed straight away, and the page still loads, for example without recommendations.\nAfter a pause it lets a trial request through: if that succeeds, normal calls resume; if not, it stays open.\nRetrying, waiting longer or adding servers still ties threads up waiting on a service that is not answering.',
    right: 'A circuit breaker: after repeated failures, fail fast for a while, then let a trial call through',
    wrong: [
      'Retries with backoff: keep calling, waiting longer each time, until the service answers again',
      'A longer timeout: wait 60 seconds instead of 30, so that slow replies have time to arrive',
      'More web servers: add machines so there are more threads to wait on the dead service',
    ],
  },
];
