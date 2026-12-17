import type { Card } from '@lp/shared';

export const hashTables: Card[] = [
  {
    id: 'hash-operation-costs',
    topic: 'hash-tables',
    question: 'Hash table (Python dict or set): average and worst-case cost of insert, lookup and delete?',
    answer: 'Average O(1).\nWorst case O(n), when many keys land in the same bucket. Good hash functions and resizing make that rare.',
    right: 'O(1) on average, O(n) in the worst case',
    wrong: [
      'O(1) on average, O(log n) in the worst case',
      'O(log n) on average, O(n) in the worst case',
      'O(1) in every case',
    ],
  },
  {
    id: 'hash-how-lookup-works',
    topic: 'hash-tables',
    question: 'How does a hash table find a key without scanning?',
    answer:
      'It runs the key through a hash function to get a number, reduces that to a bucket index (for example hash mod number of buckets), and looks only in that bucket.\nThe work does not depend on how many keys are stored.',
    right: 'It hashes the key to a bucket index and looks only in that bucket',
    wrong: [
      'It binary-searches a sorted list of keys',
      'It follows a tree from the root, comparing keys',
      'It keeps the most recent keys in a small cache',
    ],
  },
  {
    id: 'hash-collisions',
    topic: 'hash-tables',
    question: 'Two different keys hash to the same bucket. What is that called, and what are the two standard ways to handle it?',
    answer:
      'A collision.\nSeparate chaining: each bucket holds a small list of entries.\nOpen addressing: the entry goes in another free slot found by probing (linear probing, quadratic probing, double hashing).',
    right: 'A collision: chaining (a list per bucket) or open addressing (probe for another slot)',
    wrong: [
      'A collision: reject the second key or overwrite the first',
      'An overflow: sort the bucket or double the key size',
      'A miss: rehash with a random number or fall back to a tree',
    ],
  },
  {
    id: 'hash-load-factor',
    topic: 'hash-tables',
    question: 'What is a hash table\u2019s load factor, and what happens when it gets too high?',
    answer:
      'Load factor = number of entries ÷ number of buckets.\nPast a threshold (0.75 in Java\u2019s HashMap, about two thirds in Python) the table allocates more buckets and rehashes every entry: O(n) that once, which keeps inserts amortized O(1).',
    right: 'Entries divided by buckets; past a threshold the table grows and rehashes every entry',
    wrong: [
      'Buckets divided by entries; past a threshold the table shrinks',
      'The length of the longest chain; it never triggers a resize',
      'The number of collisions so far; at zero the table is rebuilt',
    ],
  },
  {
    id: 'hash-good-function',
    topic: 'hash-tables',
    question: 'What makes a good hash function for a hash table?',
    answer: 'Deterministic: the same key always gives the same hash.\nUniform: keys spread evenly over the buckets.\nFast to compute.\nKeys that are equal must hash equal.',
    right: 'Deterministic, fast, and spreads keys evenly over the buckets',
    wrong: [
      'Gives a different result on every call, to avoid collisions',
      'Keeps similar keys in neighbouring buckets',
      'Never gives two keys the same hash, for any input',
    ],
  },
  {
    id: 'hash-python-keys',
    topic: 'hash-tables',
    question: 'Which values can be a Python dict key or set member, and why can a list not be one?',
    answer:
      'Hashable values, which in practice means immutable ones: int, str, tuple (of hashables), frozenset.\nA list can change after it is stored; its hash would change and the entry would be lost in the wrong bucket. Use a tuple instead.',
    right: 'Hashable (immutable) values such as int, str and tuple; not list, dict or set',
    wrong: [
      'Any value at all',
      'Only strings and numbers; not tuples',
      'Any value shorter than a fixed length',
    ],
  },
  {
    id: 'hash-set-vs-list-membership',
    topic: 'hash-tables',
    question: 'Cost of "x in items" when items is a list, and when it is a set?',
    answer: 'List: O(n), it scans item by item.\nSet: O(1) on average, it hashes x and checks one bucket.\nConverting a list to a set costs O(n) once, which pays off after a few lookups.',
    right: 'O(n) for a list, O(1) on average for a set',
    wrong: ['O(1) for both', 'O(n) for both', 'O(log n) for a list, O(1) for a set'],
  },
  {
    id: 'hash-no-order',
    topic: 'hash-tables',
    question: 'Does a hash table keep its keys in sorted order? What does finding the smallest key cost?',
    answer:
      'No. Finding the smallest or largest key means checking them all: O(n). Sorted iteration is O(n log n).\n(Python dicts remember insertion order, which is not sorted order.)\nWhen you need order, use a balanced search tree or a heap.',
    right: 'No: the smallest key costs O(n); use a balanced tree or heap when order matters',
    wrong: [
      'Yes: keys come out in sorted order',
      'No, but the smallest key is still O(1)',
      'Yes: Python dicts sort their keys automatically',
    ],
  },
  {
    id: 'hash-two-sum',
    topic: 'hash-tables',
    question: 'Two-sum (find two numbers in an unsorted list that add to a target) with a hash map: how, and at what cost?',
    answer:
      'One pass: for each number x, check whether target − x is already in the map; if not, store x.\nO(n) time, O(n) space. The brute-force check of every pair is O(n²) time, O(1) space: the map trades memory for speed.',
    right: 'O(n) time, O(n) space',
    wrong: ['O(n²) time, O(1) space', 'O(n log n) time, O(1) space', 'O(n) time, O(1) space'],
  },
  {
    id: 'hash-vs-balanced-tree',
    topic: 'hash-tables',
    question: 'Hash table or balanced binary search tree: how do they compare?',
    answer:
      'Hash table: O(1) average insert and lookup, O(n) worst case, no ordering.\nBalanced tree: O(log n) guaranteed, and keys stay sorted, so smallest, largest, range queries and in-order iteration are cheap.',
    right: 'The tree keeps keys sorted with guaranteed O(log n); the hash table is O(1) on average but unordered',
    wrong: [
      'The tree is O(1) on average; the hash table is O(log n)',
      'Both keep their keys in sorted order',
      'The hash table guarantees O(1) even in the worst case',
    ],
  },
];
