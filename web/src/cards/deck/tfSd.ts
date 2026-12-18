import type { Card } from '@lp/shared';

export const tfSd: Card[] = [
  {
    id: 'sdb-tf-cache-tradeoff',
    topic: 'sd-building-blocks',
    question: 'True or false: A cache gives faster reads at the cost of extra memory and possibly stale data.',
    answer:
      'True. A cache keeps copies of results in fast memory, and a copy can lag behind the source: stale (out of date) data.\nExpiring entries, or deleting them when the data changes, limits how stale they get.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sdb-tf-cdn-static',
    topic: 'sd-building-blocks',
    question: 'True or false: A CDN speeds up static files by serving them from servers near the user.',
    answer:
      'True. A CDN (content delivery network) keeps copies of static files (the same for every user: images, video, scripts) on servers around the world.\nEach user is served from a nearby one, so the files travel a shorter distance.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sdb-tf-queue-waits',
    topic: 'sd-building-blocks',
    question: 'True or false: With a message queue, the producer waits until a consumer has finished the work.',
    answer:
      'False. The producer (the service that sends the work) moves on as soon as the message is on the queue; a consumer (the service that does the work) takes it off later.\nThat is the point: a slow or briefly down consumer does not hold the producer up.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'sdd-tf-index-tradeoff',
    topic: 'sd-data',
    question: 'True or false: A database index speeds up lookups on the indexed column and makes inserts slower.',
    answer:
      'True. An index is a separate sorted structure that maps column values to rows, so a lookup can skip the full table scan.\nEvery insert, update or delete must also update the index, so writes do more work.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sdd-tf-replicas-writes',
    topic: 'sd-data',
    question: 'True or false: Adding read replicas spreads a database\u2019s writes across more machines.',
    answer:
      'False. Read replicas are copies that serve reads; every write still goes through the leader (the one copy that takes writes).\nSharding, splitting the data across databases by a key, is what scales writes.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'sdd-tf-eventual-consistency',
    topic: 'sd-data',
    question: 'True or false: Under eventual consistency, a read can return an old value shortly after a write.',
    answer:
      'True. Copies agree only after the write has spread to all of them, so a read from a copy that has not caught up returns the old value.\nStrong consistency rules this out: every read sees the latest write.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sds-tf-horizontal-scaling',
    topic: 'sd-scaling',
    question: 'True or false: Horizontal scaling means adding more machines.',
    answer:
      'True. Horizontal scaling adds machines and spreads the load across them.\nVertical scaling means moving to a bigger machine (more CPU and memory).',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sds-tf-idempotent-retry',
    topic: 'sd-scaling',
    question: 'True or false: An idempotent request has the same effect whether it is sent once or several times.',
    answer:
      'True. That is what idempotent means, and it is why such a request is safe to retry after a timeout.\nFor example, "set the balance to 50" is idempotent; "add 10 to the balance" is not.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sds-tf-throughput',
    topic: 'sd-scaling',
    question: 'True or false: Throughput is the time one request takes.',
    answer:
      'False. That is latency. Throughput is how many requests the system completes per unit of time, such as 5,000 a second.',
    right: 'False',
    wrong: ['True'],
  },
];
