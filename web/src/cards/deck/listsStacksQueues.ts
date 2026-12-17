import type { Card } from '@lp/shared';

export const listsStacksQueues: Card[] = [
  {
    id: 'lsq-list-costs',
    topic: 'lists-stacks-queues',
    question: 'Singly linked list: cost of inserting at the head, and of reaching the k-th item?',
    answer: 'Insert at the head: O(1), just repoint two links.\nReach the k-th item: O(k), so O(n) in the worst case. There is no index: you walk from the head.',
    right: 'O(1) and O(n)',
    wrong: ['O(n) and O(1)', 'O(1) and O(1)', 'O(n) and O(n)'],
  },
  {
    id: 'lsq-list-tail',
    topic: 'lists-stacks-queues',
    question: 'Appending at the end of a singly linked list: what does it cost with and without a tail pointer?',
    answer: 'Without a tail pointer: O(n), you walk the whole list to find the end.\nWith a tail pointer kept up to date: O(1).',
    right: 'O(n) without a tail pointer, O(1) with one',
    wrong: ['O(1) either way', 'O(n) either way', 'O(log n) without a tail pointer, O(1) with one'],
  },
  {
    id: 'lsq-doubly-linked',
    topic: 'lists-stacks-queues',
    question: 'What does a doubly linked list add over a singly linked list, and what does it cost?',
    answer:
      'Each node also points to the previous node.\nGain: remove a node in O(1) when you hold only that node, and walk in both directions.\nCost: one more pointer per node and more links to keep correct.',
    right: 'A previous pointer per node: O(1) removal of a known node, for extra memory',
    wrong: [
      'An index per node: O(1) access by position',
      'A sorted order: O(log n) search',
      'A shared pointer per pair of nodes: half the memory',
    ],
  },
  {
    id: 'lsq-reverse-list',
    topic: 'lists-stacks-queues',
    question: 'What does this do to a singly linked list, and at what cost?',
    code: `prev = None
while head:
    nxt = head.next
    head.next = prev
    prev = head
    head = nxt`,
    answer: 'Reverses the list in place: each node is repointed at the one before it.\nWhen the loop ends, prev is the new head. O(n) time, O(1) space.',
    right: 'Reverses it in place; prev ends as the new head. O(n) time, O(1) space',
    wrong: [
      'Copies it in reverse; prev ends as the new head. O(n) time, O(n) space',
      'Removes every node; prev ends as None. O(n) time, O(1) space',
      'Finds the middle node; prev ends there. O(n) time, O(1) space',
    ],
  },
  {
    id: 'lsq-cycle-detection',
    topic: 'lists-stacks-queues',
    question: 'How do you detect a cycle in a linked list using O(1) extra space?',
    answer:
      'Floyd\u2019s tortoise and hare: move one pointer one step at a time and another two steps.\nIf there is a cycle the fast one laps the slow one and they meet; if the fast one reaches the end there is no cycle. O(n) time.\nA set of visited nodes also works but needs O(n) space.',
    right: 'Two pointers, one moving one step and one moving two; they meet only if there is a cycle',
    wrong: [
      'Store every visited node in a set and look for a repeat',
      'Walk the list twice and compare the two lengths',
      'Sort the nodes by value and look for duplicates',
    ],
  },
  {
    id: 'lsq-middle-node',
    topic: 'lists-stacks-queues',
    question: 'How do you find the middle node of a linked list in one pass?',
    answer: 'Slow and fast pointers: slow moves one node per step, fast moves two.\nWhen fast reaches the end, slow is at the middle. O(n) time, O(1) space.',
    right: 'Advance one pointer by one and another by two; when the fast one ends, the slow one is in the middle',
    wrong: [
      'Jump straight to position n/2 in O(1)',
      'Binary search over the nodes',
      'Reverse the list and take the new head',
    ],
  },
  {
    id: 'lsq-stack',
    topic: 'lists-stacks-queues',
    question: 'Stack: in what order do items come out, and what do push and pop cost?',
    answer:
      'Last in, first out (LIFO). Push, pop and peek are all O(1).\nUsed for the call stack, undo, matching brackets and depth-first search. In Python a list works: append() and pop().',
    right: 'Last in, first out; push and pop are O(1)',
    wrong: [
      'First in, first out; push and pop are O(1)',
      'Last in, first out; pop is O(n)',
      'Smallest out first; push and pop are O(log n)',
    ],
  },
  {
    id: 'lsq-queue',
    topic: 'lists-stacks-queues',
    question: 'Queue: in what order do items come out, and what should you use for one in Python?',
    answer:
      'First in, first out (FIFO). Enqueue and dequeue are O(1).\nUse collections.deque: append() and popleft(). A list is a poor queue because pop(0) is O(n).\nUsed for breadth-first search, scheduling and buffers.',
    right: 'First in, first out; collections.deque gives O(1) at both ends',
    wrong: [
      'First in, first out; a list with pop(0) gives O(1) dequeue',
      'Last in, first out; collections.deque gives O(1) at both ends',
      'Largest out first; heapq gives O(1) dequeue',
    ],
  },
  {
    id: 'lsq-balanced-brackets',
    topic: 'lists-stacks-queues',
    question: 'Which data structure checks that brackets such as ([{}]) are balanced, and why?',
    answer:
      'A stack. Push each opening bracket; on a closing bracket, pop and check that it matches.\nValid if every pop matched and the stack is empty at the end. O(n) time, O(n) space.',
    right: 'A stack: the most recently opened bracket must close first',
    wrong: [
      'A queue: the first opened bracket must close first',
      'A heap: brackets close in priority order',
      'A hash set: each bracket only needs to be seen once',
    ],
  },
  {
    id: 'lsq-queue-from-stacks',
    topic: 'lists-stacks-queues',
    question: 'A queue built from two stacks: what do its operations cost?',
    answer:
      'Enqueue pushes onto an "in" stack. Dequeue pops from an "out" stack; when "out" is empty, everything is moved over from "in" first, which reverses the order.\nEach item is moved at most once, so operations are amortized O(1); one dequeue can cost O(n).',
    right: 'Amortized O(1) each, though a single dequeue can cost O(n)',
    wrong: ['O(n) for every dequeue', 'O(1) worst case for every operation', 'O(log n) for every operation'],
  },
  {
    id: 'lsq-deque',
    topic: 'lists-stacks-queues',
    question: 'What does a deque (collections.deque) give you that a Python list does not?',
    answer:
      'O(1) add and remove at the left end as well as the right (appendleft, popleft).\nThe trade: reading from the middle by index is O(n). Used for queues, breadth-first search and sliding windows.',
    right: 'O(1) add and remove at the left end as well as the right',
    wrong: [
      'O(1) access to the middle by index',
      'Automatic sorting of its items',
      'O(1) search for any value',
    ],
  },
  {
    id: 'lsq-min-stack',
    topic: 'lists-stacks-queues',
    question: 'How can a stack also report its smallest item in O(1)?',
    answer:
      'Keep a second stack of minimums: on each push, also push min(new value, current minimum); pop both together.\nThe top of the second stack is always the minimum of what is left. Every operation stays O(1), for O(n) extra space.',
    right: 'Keep a second stack holding the minimum so far at each depth',
    wrong: [
      'Keep one variable with the smallest value ever pushed',
      'Scan the whole stack whenever the minimum is asked for',
      'Keep the stack sorted on every push',
    ],
  },
];
