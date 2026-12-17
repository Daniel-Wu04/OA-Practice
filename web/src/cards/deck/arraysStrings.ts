import type { Card } from '@lp/shared';

export const arraysStrings: Card[] = [
  {
    id: 'arr-operation-costs',
    topic: 'arrays-strings',
    question: 'Dynamic array (Python list): cost of reading a[i], appending at the end, and inserting at the front?',
    answer:
      'Read by index: O(1).\nAppend at the end: amortized O(1).\nInsert (or delete) at the front or in the middle: O(n), because every later item shifts by one.',
    right: 'O(1), amortized O(1), O(n)',
    wrong: ['O(1), O(1), O(1)', 'O(n), O(1), O(n)', 'O(1), O(n), O(n)'],
  },
  {
    id: 'arr-why-constant-access',
    topic: 'arrays-strings',
    question: 'Why is reading an array element by index O(1)?',
    answer:
      'The elements sit side by side in one block of memory, each the same size.\nThe address is computed directly: start + index × element size. Nothing is walked through.',
    right: 'The address is computed directly from the index',
    wrong: [
      'The array is kept in sorted order',
      'A hash function maps the index to a slot',
      'The array caches recently used items',
    ],
  },
  {
    id: 'arr-how-it-grows',
    topic: 'arrays-strings',
    question: 'What happens when you append to a dynamic array that is full?',
    answer:
      'It allocates a larger block (bigger by a constant factor, for example double), copies every item across, then appends. That one append is O(n).\nGrowing by a factor keeps appends amortized O(1); growing by a fixed amount would make n appends cost O(n²).',
    right: 'It allocates a block larger by a constant factor and copies everything over',
    wrong: [
      'It links a new block onto the end of the old one',
      'It grows by exactly one slot, with no copying',
      'It raises an error: arrays have a fixed size',
    ],
  },
  {
    id: 'arr-string-concat',
    topic: 'arrays-strings',
    question: 'Building a string of total length n with s += piece inside a loop: worst-case time, and the fix?',
    answer:
      'O(n²) in the worst case: strings are immutable, so each += can copy everything built so far.\nFix: append the pieces to a list and call "".join(parts) once, which is O(n).',
    right: 'O(n²); collect the pieces in a list and join once for O(n)',
    wrong: [
      'O(n); nothing to fix',
      'O(n log n); sort the pieces first',
      'O(n²); write s = s + piece instead',
    ],
  },
  {
    id: 'arr-reverse-in-place',
    topic: 'arrays-strings',
    question: 'What does this do, and at what cost?',
    code: `i, j = 0, len(a) - 1
while i < j:
    a[i], a[j] = a[j], a[i]
    i += 1
    j -= 1`,
    answer: 'Reverses the list in place by swapping the two ends and moving inward.\nO(n) time (n/2 swaps), O(1) extra space.',
    right: 'Reverses the list in place: O(n) time, O(1) extra space',
    wrong: [
      'Sorts the list in place: O(n log n) time, O(1) extra space',
      'Reverses the list into a copy: O(n) time, O(n) extra space',
      'Rotates the list by one position: O(n) time, O(1) extra space',
    ],
  },
  {
    id: 'arr-pop-front',
    topic: 'arrays-strings',
    question: 'Python list: how do a.pop() and a.pop(0) differ in cost?',
    answer:
      'a.pop() removes the last item: O(1).\na.pop(0) removes the first item and shifts every other item left: O(n).\nFor a queue use collections.deque, whose popleft() is O(1).',
    right: 'pop() is O(1); pop(0) is O(n) because every item shifts left',
    wrong: ['Both are O(1)', 'Both are O(n)', 'pop() is O(n); pop(0) is O(1)'],
  },
  {
    id: 'arr-slice-cost',
    topic: 'arrays-strings',
    question: 'What does a Python slice such as a[i:j] cost?',
    answer: 'O(k) time and O(k) space for a slice of k items: a slice is a new list (or string), not a view.\nSlicing inside a loop is a common hidden O(n²).',
    right: 'O(k) time and space for k items, because it makes a copy',
    wrong: [
      'O(1): it is a view onto the same memory',
      'O(k) time but O(1) space',
      'O(log k) time and space',
    ],
  },
  {
    id: 'arr-prefix-sums',
    topic: 'arrays-strings',
    question: 'Prefix sums: what does it cost to build the prefix array, and to answer each range-sum query afterwards?',
    answer:
      'Build: O(n) time and space, where prefix[i] is the sum of the first i items.\nQuery: O(1), since sum(a[l..r]) = prefix[r + 1] − prefix[l].\nWorth it when there are many range queries.',
    right: 'O(n) to build, then O(1) per query',
    wrong: ['O(n) to build, then O(log n) per query', 'O(n²) to build, then O(1) per query', 'O(1) to build, then O(n) per query'],
  },
  {
    id: 'arr-anagram-check',
    topic: 'arrays-strings',
    question: 'Fastest standard way to check whether two strings of length n are anagrams?',
    answer:
      'Count each character with a hash map (collections.Counter) and compare the counts: O(n) time, O(k) space for k distinct characters.\nSorting both strings and comparing also works but is O(n log n).',
    right: 'Count the characters with a hash map and compare: O(n)',
    wrong: [
      'Sort both strings and compare: O(n)',
      'Compare each character with every other: O(n)',
      'Compare the two lengths: O(1)',
    ],
  },
  {
    id: 'arr-vs-linked-list',
    topic: 'arrays-strings',
    question: 'Array or linked list: what is each one good at?',
    answer:
      'Array: O(1) access by index, compact and cache-friendly; inserting or deleting in the middle is O(n).\nLinked list: O(1) insert or delete at a node you already hold, no resizing; reaching the k-th item is O(k), and each node carries a pointer.',
    right: 'Arrays: O(1) access by index. Linked lists: O(1) insert or delete at a known node',
    wrong: [
      'Linked lists: O(1) access by index. Arrays: O(1) insert at the front',
      'Both give O(1) access by index',
      'Arrays: O(1) insert anywhere. Linked lists: O(1) search',
    ],
  },
];
