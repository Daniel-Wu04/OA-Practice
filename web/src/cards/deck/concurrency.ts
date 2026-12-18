import type { Card } from '@lp/shared';

export const concurrency: Card[] = [
  {
    id: 'conc-process-vs-thread',
    topic: 'concurrency',
    question: 'Process versus thread: how do they differ in memory?',
    answer:
      'A process is a running program with its own memory; the threads inside one process share that memory.\nSo threads can pass data directly, which is also why shared data needs a lock; separate processes share no memory unless set up to.',
    right: 'A process has its own memory; its threads share it',
    wrong: [
      'Each thread has its own memory; processes share theirs',
      'Each thread copies its process\u2019s memory at start',
      'All processes on a machine share one memory',
    ],
  },
  {
    id: 'conc-tf-threads-share-memory',
    topic: 'concurrency',
    question: 'True or false: Threads in the same process share the same heap memory.',
    answer:
      'True.\nAll threads in a process use one heap (the memory for objects created while the program runs), so they can all reach the same objects.\nEach thread does get its own stack for its local variables.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'conc-race-condition',
    topic: 'concurrency',
    question: 'What is a race condition?',
    answer:
      'The result depends on timing: threads touch the same data, at least one of them writes, and the order they run in changes the outcome.\nThe usual fix is a lock, so only one thread touches the data at a time.\nWaiting forever for each other\u2019s locks is deadlock; never getting to run is starvation.',
    right: 'The result depends on the timing of threads sharing data',
    wrong: [
      'Two threads each wait forever for the other\u2019s lock',
      'A thread never gets to run because others always go first',
      'A program slows down as more threads are added',
    ],
  },
  {
    id: 'conc-lost-update',
    topic: 'concurrency',
    question: 'A shared count starts at 0. Two threads each run this line once, with no lock. What can count end up as?',
    code: `count = count + 1`,
    answer:
      '1 or 2.\nThe line is three steps: read count, add one, write it back. If both threads read 0 before either writes, both write 1 and one update is lost.\nIt can never end as 0, because every write stores at least 1.',
    right: '1 or 2',
    wrong: ['Always 2', '0 or 2', '0, 1 or 2'],
  },
  {
    id: 'conc-mutex',
    topic: 'concurrency',
    question: 'What does a mutex (mutual exclusion lock) do?',
    answer:
      'Only one thread at a time can be inside the code it protects, called the critical section.\nA thread locks the mutex on the way in and unlocks it on the way out; any other thread that tries to lock it meanwhile waits.\nThreads doing other work keep running as normal.',
    right: 'Lets one thread at a time into the code it guards',
    wrong: [
      'Lets several threads in at once, up to a limit',
      'Gives each thread a private copy of the data',
      'Stops the operating system from switching threads',
    ],
  },
  {
    id: 'conc-mutex-vs-semaphore',
    topic: 'concurrency',
    question: 'How does a counting semaphore differ from a mutex?',
    answer:
      'A counting semaphore lets up to N threads in at once, where N is set when it is created; a mutex lets exactly one.\nEach thread takes one of the N permits on the way in and returns it on the way out; with none left, the next thread waits.\nTypical use: capping access to a pool, such as 10 database connections.',
    right: 'It lets up to N threads in at once',
    wrong: [
      'It lets many readers in, but only one writer',
      'It counts how many times one thread has locked it',
      'It frees itself when held for too long',
    ],
  },
  {
    id: 'conc-deadlock',
    topic: 'concurrency',
    question: 'What is deadlock?',
    answer:
      'Each thread holds a lock and waits for a lock another thread holds, so none can ever continue.\nExample: A holds lock 1 and wants lock 2, while B holds lock 2 and wants lock 1.\nDeadlocked threads are stuck waiting; threads that stay busy but make no progress are in livelock.',
    right: 'Threads each hold a lock and wait for another\u2019s, forever',
    wrong: [
      'Two threads write to the same data at the very same moment',
      'A thread keeps losing its turn to busier threads',
      'Threads keep reacting to each other but never progress',
    ],
  },
  {
    id: 'conc-deadlock-condition',
    topic: 'concurrency',
    question: 'Deadlock needs four conditions to hold at once. Name one.',
    answer:
      'Circular wait.\nThe four: mutual exclusion (one holder per lock), hold and wait (holding one lock while waiting for another), no preemption (a held lock cannot be taken away) and circular wait (a cycle of threads, each waiting for the next).\nBreak any one and deadlock cannot happen.',
    right: 'Circular wait',
    wrong: ['Starvation', 'Context switching', 'Busy waiting'],
  },
  {
    id: 'conc-deadlock-prevention',
    topic: 'concurrency',
    question: 'Threads need locks A and B together. What standard rule prevents deadlock?',
    answer:
      'Every thread takes the locks in the same fixed order, for example always A before B.\nThen no thread can hold B while waiting for A, so no cycle of waiting threads can form.\nRelease order, priority and short hold times do not break that cycle.',
    right: 'All threads take the locks in one fixed order',
    wrong: [
      'Always release the locks in reverse order',
      'Give one of the threads a higher scheduling priority',
      'Hold each lock as briefly as possible',
    ],
  },
  {
    id: 'conc-tf-immutable-shared',
    topic: 'concurrency',
    question: 'True or false: An immutable object can be shared between threads without a lock.',
    answer:
      'True.\nImmutable means it cannot change after it is created, so threads only ever read it and there is no write to race with.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'conc-compare-and-swap',
    topic: 'concurrency',
    question: 'What does compare-and-swap do?',
    answer:
      'It writes a new value only if the current value still equals the expected one, all as one atomic (indivisible) step, without taking a lock.\nIf another thread changed it first, the write fails and the caller reads again and retries.\nIt is the building block of lock-free code.',
    right: 'Writes only if the value still equals the expected one',
    wrong: [
      'Swaps the values of two variables in one step',
      'Locks the value first, then always writes the new one',
      'Waits until another thread changes the value, then overwrites it',
    ],
  },
  {
    id: 'conc-producer-consumer',
    topic: 'concurrency',
    question: 'Producer-consumer: what does a producer do when the bounded buffer is full?',
    answer:
      'It waits (blocks) until a consumer takes an item out and frees a slot; a consumer likewise waits while the buffer is empty.\nA bounded buffer has a fixed number of slots and never grows, so waiting is what stops a fast producer from running ahead.',
    right: 'Waits until a consumer removes an item',
    wrong: [
      'Doubles the size of the buffer to make room',
      'Starts a new consumer thread to drain it',
      'Writes past the end of the buffer',
    ],
  },
  {
    id: 'conc-tf-more-threads-faster',
    topic: 'concurrency',
    question: 'True or false: Adding more threads always makes a program run faster.',
    answer:
      'False.\nOnce threads outnumber the CPU cores they take turns, and each switch between them costs time.\nThreads waiting for the same lock also hold each other up, so more threads can be slower.',
    right: 'False',
    wrong: ['True'],
  },
];
