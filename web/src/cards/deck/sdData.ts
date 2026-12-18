import type { Card } from '@lp/shared';

export const sdData: Card[] = [
  {
    id: 'sdd-sql-vs-nosql',
    topic: 'sd-data',
    question: 'An online bank stores customers, accounts and transfers that refer to each other, and a transfer must never be half-recorded. Which kind of database fits best, and why?',
    answer:
      'A relational (SQL) database, for example PostgreSQL: tables with a fixed schema (declared columns and types), joins, and transactions (changes that all succeed or all fail).\nLinked records and money that must never be half-moved are exactly what joins and transactions are for.\nNoSQL families (key-value, document, wide-column) often give up joins or multi-record transactions in exchange for a flexible shape and easier horizontal scaling (adding machines).\nThis bank needs correctness across linked records more than a flexible shape or raw write volume, and key-by-key lookups cannot keep linked records correct together.',
    right: 'Relational: joins and transactions keep linked records correct together',
    wrong: [
      'Key-value: single-key lookups are the fastest way to read linked records',
      'Document: no fixed schema lets every record hold whatever fields it needs',
      'Wide-column: it spreads huge write volumes over many machines with ease',
    ],
  },
  {
    id: 'sdd-acid',
    topic: 'sd-data',
    question: 'A bank transfer debits one account, then the server crashes before the matching credit is written. Which ACID guarantee makes the database undo the debit?',
    answer:
      'Atomicity: a transaction (a group of changes) happens completely or not at all, so the half-done transfer is rolled back.\nConsistency: every transaction leaves the data obeying its rules, such as a balance never going below zero.\nIsolation: transactions running at the same time do not see each other\u2019s half-done work.\nDurability: once a transaction is committed (confirmed as done), it survives a crash; this transfer was never committed.',
    right: 'Atomicity',
    wrong: ['Consistency', 'Isolation', 'Durability'],
  },
  {
    id: 'sdd-index',
    topic: 'sd-data',
    question: 'A query that finds users by email scans all 50 million rows of the users table. What does an index on the email column do, and what does it cost?',
    answer:
      'The database finds matching rows without scanning the table: about O(log n) steps instead of O(n).\nAn index is a separate sorted structure, usually a B-tree (a balanced tree with many keys per node), mapping each email to its row; the database keeps it exact, unlike a cache.\nThe cost: extra storage, and slower writes, since every insert, delete or email change must update the index too.\nReads that do not use the index are not slowed.',
    right: 'Lookups by email skip the full scan; the cost is extra storage and slower writes',
    wrong: [
      'Lookups by email skip the full scan; the cost is slower reads on all the other columns',
      'Lookups by email skip the full scan; it costs nothing, so every column should have one',
      'Email results are kept in memory; the cost is stale answers until the entries expire',
    ],
  },
  {
    id: 'sdd-replication',
    topic: 'sd-data',
    question: 'In leader-follower replication, which copy takes the writes, what do the followers do, and what does the setup buy you?',
    answer:
      'The leader (primary) takes every write and sends each change to the followers (replicas), which keep full copies.\nFollowers serve reads, so read capacity grows with each one added, and one can be promoted to leader if the leader fails.\nIt does not scale writes: every write still goes through the one leader. Splitting the data by key is sharding, a different technique.',
    right: 'The leader takes writes and copies them to followers, which serve reads and can replace it',
    wrong: [
      'Followers take writes and pass them to the leader, which serves every read and is the backup',
      'Each copy takes writes for its own slice of the data, which spreads write load over machines',
      'The leader takes writes and followers keep offline backups only, which scales writes, not reads',
    ],
  },
  {
    id: 'sdd-replication-lag',
    topic: 'sd-data',
    question: 'A user saves a new profile name, the save succeeds, and on reload the page shows the old name for about a second. The database has one leader and several read replicas; what is the likely cause?',
    answer:
      'Replication lag: the reload read from a follower (read replica) that had not yet received the write from the leader.\nFollowers usually copy changes asynchronously (a moment after the leader has confirmed the write), so they can trail it briefly.\nThe leader already had the change, since the save succeeded, and writes go to the leader, never to a replica.\nA common fix: read a user\u2019s own recent changes from the leader, for example for a short time after they save.',
    right: 'The reload read from a replica that had not yet received the write from the leader',
    wrong: [
      'The reload read from the leader before the write had been copied to the replicas',
      'The write went to a replica first and had not yet been passed on to the leader',
      'The leader had not yet saved the change to disk when the reload asked for it',
    ],
  },
  {
    id: 'sdd-sharding',
    topic: 'sd-data',
    question: 'What is sharding a database, what does it scale, and what does it make harder?',
    answer:
      'Splitting one data set across several databases (shards) by a key, such as user id, so each shard holds only part of the rows.\nEach shard takes its own writes and stores its own part, so write capacity and storage grow with the number of shards.\nThe cost: queries and transactions that span shards are hard, and so is moving data when shards are added (rebalancing).\nCopying all the data to more machines is replication, which scales reads, not writes.',
    right: 'Splitting rows over several databases by a key; scales writes; queries across shards get hard',
    wrong: [
      'Copying all the data to several databases; scales reads; keeping the copies in step gets hard',
      'Splitting a table\u2019s columns into new tables; removes duplicate data; joins get slower',
      'Keeping hot rows in memory in front of the database; scales reads; stale data gets hard',
    ],
  },
  {
    id: 'sdd-shard-key',
    topic: 'sd-data',
    question: 'An app shards its user data by country, and most of its users live in one country, so one shard holds most of the rows and traffic. What makes a better shard key?',
    answer:
      'A hash of the user id: a hash function scrambles each id into a number, so users spread evenly over the shards whatever their country.\nA good shard key spreads both data and load evenly; a key with a few dominant values creates a hot shard (one overloaded while the others idle).\nCity is still lopsided, since big cities dominate; sign-up date sends every new user to the newest shard; a bigger machine only delays the limit.',
    right: 'A hash of the user id, so rows and traffic spread evenly over the shards',
    wrong: [
      'The user\u2019s city, which splits the big country into many smaller groups',
      'The sign-up date, so each shard holds the users who joined in one period',
      'The country still, with the busiest country\u2019s shard on a bigger machine',
    ],
  },
  {
    id: 'sdd-consistent-hashing',
    topic: 'sd-data',
    question: 'Keys are placed on servers by hash(key) mod N, where N is the number of servers. What happens when a server is added, and how does consistent hashing improve on it?',
    answer:
      'With mod N, changing N changes the result for nearly every key, so almost all keys move to another server (for a cache, nearly everything misses at once).\nConsistent hashing puts servers and keys on a ring (the range of hash values bent into a circle); each key belongs to the next server clockwise.\nAdding or removing a server moves only the keys in its stretch of the ring: about 1/N of them.\nSome keys must move, since the new server takes a share; copying every key to every server would defeat the point of splitting them.',
    right: 'Nearly every key moves to another server; on a ring only about 1/N of them move',
    wrong: [
      'Only about 1/N of the keys move; on a ring no key ever has to move at all',
      'Nearly every key moves to another server; on a ring about half of them still move',
      'Nearly every key moves to another server; a ring avoids it by copying every key everywhere',
    ],
  },
  {
    id: 'sdd-cap',
    topic: 'sd-data',
    question: 'A network fault splits a distributed database into two groups of servers that cannot reach each other. According to the CAP theorem, what must the system choose while the split lasts?',
    answer:
      'Consistency or availability, for as long as the partition (the network split) lasts.\nConsistency here means every read sees the latest write; availability means every request gets an answer.\nA server cut off from the others must refuse some requests to stay consistent, or keep answering and risk stale data.\nThe split has already happened, so tolerating it is not optional; latency and throughput are speed measures, not part of this choice.',
    right: 'Consistency or availability: refuse some requests, or answer them and risk stale data',
    wrong: [
      'Consistency or partition tolerance: end the split at once, or let the halves drift apart',
      'Latency or throughput: answer each request faster, or handle more requests overall',
      'Nothing: a well-built system stays consistent and available through any split',
    ],
  },
  {
    id: 'sdd-strong-vs-eventual',
    topic: 'sd-data',
    question: 'Two features: a like count on a social media post, and the balance of a bank account. Which needs strong consistency, and which can make do with eventual consistency?',
    answer:
      'The balance needs strong consistency: every read sees the latest write, so money is never spent twice against an out-of-date balance.\nThe like count can be eventually consistent: copies may lag for a while but all agree in the end, and a count a few likes behind harms no one.\nEventual consistency is cheaper and faster at scale, so strong consistency is kept for where a stale read does real harm.',
    right: 'Strong for the balance, eventual for the like count',
    wrong: [
      'Strong for the like count, eventual for the balance',
      'Strong for both, since a stale read is never acceptable',
      'Eventual for both, since all copies agree in the end',
    ],
  },
  {
    id: 'sdd-cache-aside',
    topic: 'sd-data',
    question: 'With the cache-aside pattern, what happens on a read, and what happens to the cached entry when the data is updated?',
    answer:
      'Read: look in the cache; on a miss, read the database, put the result in the cache, and return it.\nWrite: update the database, then delete (or update) the cached entry, so the next read cannot return the old value.\nCache-aside means the application code manages the cache itself, beside the database; the two do not talk to each other.\nLeaving the old entry serves stale data until it expires, and writing only to the cache risks losing the change.',
    right: 'Read: cache, then the database on a miss, filling the cache. Write: database, then drop the entry',
    wrong: [
      'Read: cache, then the database on a miss, filling the cache. Write: database, entry left as is',
      'Read: database first, then copy to the cache. Write: cache only, the database updated later',
      'Read: cache only, never the database. Write: database, and the cache reloads on a timer',
    ],
  },
  {
    id: 'sdd-blob-storage',
    topic: 'sd-data',
    question: 'A social app lets users upload photos and videos. Where should the files themselves be kept, and what goes in the database?',
    answer:
      'In object storage (a store built for large files, each saved under a key), with the file\u2019s key or URL and details such as owner and size in a database row.\nLarge files inside a relational database bloat it: backups, replicas and queries all get slower and costlier.\nA cache is small, costly memory that may drop entries, and one server\u2019s local disk cannot be seen by the other servers and is lost if that server dies.',
    right: 'In object storage, with only each file\u2019s key or URL in a database row',
    wrong: [
      'In the relational database, as large binary values in each post\u2019s row',
      'In an in-memory cache, so every file is served straight from memory',
      'On the local disk of whichever application server took the upload',
    ],
  },
];
