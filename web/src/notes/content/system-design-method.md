## What the round is

A system design round asks you to sketch a service that runs on many machines, such as a URL
shortener or a chat app, in about 45 minutes. There is usually no code to run. You talk through
what the system must do, how big it gets and which parts you would use, drawing boxes and arrows
as you go.

The interviewer judges how you reason about scale and trade-offs, not whether you match one
"correct" diagram. A trade-off is what a choice costs you in return for what it gives.

## The six steps

1. **Requirements, functional and non-functional.** Functional: what users can do.
   Non-functional: how well it must work, such as speed, availability (the share of time it is
   up) and scale. Agree what is out of scope. Say: "Let me list what the system must do, then
   how fast and how available it has to be."
2. **Estimates.** Rough requests a second and storage over the years, to find which parts need
   care. Say: "Let me size this roughly, so we know what has to scale."
3. **API.** The few calls a client makes, with inputs and outputs. Say: "The client needs two
   calls: one to create a link and one to follow it."
4. **Data model.** What is stored, the key it is looked up by, and which kind of database fits.
   Say: "Each record is fetched by one key and never joined, so a key-value store fits."
5. **High-level design.** Boxes and arrows from the client to storage, then one request walked
   through them. Say: "A request goes through the load balancer to any app server, which checks
   the cache first, then the database."
6. **Deep dives and trade-offs.** Pick the two or three hardest parts, such as the bottleneck or
   a single point of failure, go deeper, and name what each choice costs. Say: "The hard part
   here is making unique codes on several servers; let me go deeper there."

## A time plan for 45 minutes

- **0 to 5:** requirements, both kinds, and scope.
- **5 to 10:** estimates. Round hard: the size matters, not the decimals.
- **10 to 15:** API and data model.
- **15 to 25:** high-level design, with one request walked through it.
- **25 to 40:** deep dives and trade-offs.
- **40 to 45:** bottlenecks, what you would build next, and your questions.

## Numbers worth remembering

- A day has 86,400 seconds; use about 100,000 for mental arithmetic.
- 1 million requests a day is about 12 a second; 100 million a day is about 1,200 a second.
- Peak traffic is often taken as about twice the average. That is an assumption, so state it out
  loud.
- 1 KB = 1,000 bytes, 1 MB = 1,000 KB, 1 GB = 1,000 MB, 1 TB = 1,000 GB. Estimates use these
  decimal units because they keep the arithmetic easy.
- 99.9% availability allows about 8.8 hours of downtime a year; 99.99% allows about 53 minutes.
- Two services in a row at 99.9% each give about 99.8%, because a request needs both to be up.
- Reading from memory is far faster than reading from disk, which is far faster than a network
  call to another data centre.

## The building blocks and what each is for

- **DNS** (domain name system): turns a site's name into the address of a server.
- **Load balancer:** spreads requests over several servers and stops sending to any that fails
  its health check.
- **Application servers:** run your code; kept stateless (holding no user data between
  requests), any server can answer any request, and you can add more.
- **Cache:** keeps often-read data in memory so repeat reads skip the database (Memcached is a
  well-known open-source example).
- **Database:** the durable source of truth: relational (SQL, with joins and transactions) or
  key-value (fast lookups by one key, easier to spread over machines).
- **Read replicas:** copies of the database that serve reads while the primary takes the writes;
  they can lag slightly behind.
- **Sharding:** splitting data across several databases by a key, such as user id, when one
  machine cannot hold or write it all.
- **Message queue:** holds work for background workers, so slow tasks do not keep the user
  waiting and bursts are smoothed out (Kafka and RabbitMQ are open-source examples).
- **CDN** (content delivery network): servers near users that keep copies of static files such
  as images and scripts.
- **Object storage:** cheap storage for large files such as images, video and backups, fetched
  by key.
- **Rate limiter:** caps how many requests each client may make in a time window and refuses
  the rest with HTTP 429.

## Common mistakes

- Drawing boxes before agreeing the requirements.
- Spending ten minutes on exact arithmetic; round numbers are the point.
- Naming parts without the problem each one solves, such as "add a queue" with no reason.
- Ignoring the ratio of reads to writes, which decides where caches and replicas go.
- Leaving a single point of failure: one part whose loss takes the whole service down.
- Going quiet, or not naming the cost of each choice.
