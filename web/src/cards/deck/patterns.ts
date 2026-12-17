import type { Card } from '@lp/shared';

export const patterns: Card[] = [
  {
    id: 'pat-recursion-parts',
    topic: 'patterns',
    question: 'What two parts does every recursive function need, and what happens without them?',
    answer:
      'A base case that returns without recursing, and a recursive step that moves toward the base case.\nWithout them the calls never stop: the call stack overflows (RecursionError in Python, whose default limit is about 1,000 frames).',
    right: 'A base case that stops, and a recursive step that moves toward it',
    wrong: [
      'A loop and a counter',
      'Two recursive calls and a cache',
      'A global variable and a return value',
    ],
  },
  {
    id: 'pat-memoization',
    topic: 'patterns',
    question: 'What is memoization, and what does it do to recursive Fibonacci?',
    answer:
      'Caching the result of a function call by its arguments, so each subproblem is solved once.\nFibonacci drops from O(2ⁿ) to O(n) time, with O(n) space for the cache.\nIn Python: a dict, or @functools.lru_cache.',
    right: 'Caching each subproblem\u2019s result; Fibonacci drops from O(2ⁿ) to O(n) time',
    wrong: [
      'Running subproblems in parallel; Fibonacci drops to O(log n)',
      'Sorting the inputs first; Fibonacci drops to O(n log n)',
      'Turning recursion into a loop; Fibonacci stays O(2ⁿ)',
    ],
  },
  {
    id: 'pat-dp-conditions',
    topic: 'patterns',
    question: 'Which two properties tell you a problem suits dynamic programming (DP)?',
    answer:
      'Overlapping subproblems: the same smaller problems come up again and again.\nOptimal substructure: the best answer is built from the best answers to smaller problems.',
    right: 'Overlapping subproblems and optimal substructure',
    wrong: [
      'Sorted input and unique keys',
      'Independent subproblems and a random pivot',
      'A greedy choice and no recursion',
    ],
  },
  {
    id: 'pat-top-down-bottom-up',
    topic: 'patterns',
    question: 'Top-down or bottom-up dynamic programming: what is the difference?',
    answer:
      'Top-down: write the recursion and add a cache (memoization). Solves only the subproblems it needs; deep recursion is the risk.\nBottom-up: fill a table in a loop, from the smallest subproblems up (tabulation). No recursion, and the table can often be cut down to a few variables.\nSame time complexity.',
    right: 'Top-down is recursion with a cache; bottom-up fills a table in a loop from the smallest subproblems',
    wrong: [
      'Top-down fills a table in a loop; bottom-up is recursion with a cache',
      'Top-down always has a better Big-O than bottom-up',
      'Bottom-up cannot be used when subproblems overlap',
    ],
  },
  {
    id: 'pat-dp-vs-divide-conquer',
    topic: 'patterns',
    question: 'Divide and conquer or dynamic programming: what separates them?',
    answer:
      'Divide and conquer splits into independent subproblems, solves each once and combines them (merge sort, binary search).\nDynamic programming is for subproblems that overlap: it stores each answer so it is never recomputed.',
    right: 'Divide and conquer has independent subproblems; DP has overlapping ones and stores their answers',
    wrong: [
      'DP has independent subproblems; divide and conquer has overlapping ones',
      'Divide and conquer always uses a table; DP never does',
      'They are two names for the same technique',
    ],
  },
  {
    id: 'pat-greedy',
    topic: 'patterns',
    question: 'What is a greedy algorithm, and when is it correct?',
    answer:
      'It makes the best-looking choice at each step and never goes back on it.\nIt is correct only when the problem has the greedy-choice property: a locally best choice is always part of some best overall answer. That has to be argued, not assumed.\nWorks for interval scheduling (earliest finish first) and Dijkstra; fails for 0/1 knapsack.',
    right: 'It takes the best-looking choice each step and never revisits it; correct only with the greedy-choice property',
    wrong: [
      'It tries every combination and keeps the best',
      'It caches subproblem results to avoid repeats',
      'It always gives the optimal answer, only more slowly',
    ],
  },
  {
    id: 'pat-greedy-coin-failure',
    topic: 'patterns',
    question: 'Coins of value 1, 3 and 4; make the amount 6 with the fewest coins. What does "largest coin first" give, and what is the best answer?',
    answer:
      'Greedy: 4 + 1 + 1, three coins.\nBest: 3 + 3, two coins.\nSo greedy fails for general coin sets; dynamic programming solves it in O(amount × number of coin values).',
    right: 'Greedy: 4 + 1 + 1 (3 coins). Best: 3 + 3 (2 coins)',
    wrong: [
      'Greedy: 3 + 3 (2 coins). Best: 3 + 3 (2 coins)',
      'Greedy: 4 + 1 + 1 (3 coins). Best: 4 + 1 + 1 (3 coins)',
      'Greedy: 4 + 3 (2 coins). Best: 3 + 3 (2 coins)',
    ],
  },
  {
    id: 'pat-two-pointers',
    topic: 'patterns',
    question: 'Find two numbers that add up to a target in a SORTED array using two pointers: how, and at what cost?',
    answer:
      'Start one pointer at each end. If the sum is too small, move the left pointer right; if too large, move the right pointer left; stop when it matches.\nO(n) time, O(1) space: each pointer only ever moves inward.',
    right: 'Move a left and a right pointer inward according to the sum: O(n) time, O(1) space',
    wrong: [
      'Check every pair of positions: O(n²) time, O(1) space',
      'Binary search for each possible pair: O(n² log n) time',
      'Jump both pointers to the middle: O(log n) time',
    ],
  },
  {
    id: 'pat-sliding-window',
    topic: 'patterns',
    question: 'What is the sliding window technique, and what does it cost?',
    answer:
      'Keep a contiguous range [left, right] of the array or string. Grow it on the right; while it breaks the rule, shrink it from the left; update the answer as you go.\nEach item enters and leaves the window at most once: O(n).\nUsed for "longest or shortest subarray or substring such that…".',
    right: 'A range that grows on the right and shrinks on the left; each item enters and leaves once, so O(n)',
    wrong: [
      'Every possible subarray checked in turn; O(n²)',
      'A sorted copy searched with binary search; O(n log n)',
      'A heap of the k largest items; O(n log k)',
    ],
  },
  {
    id: 'pat-backtracking',
    topic: 'patterns',
    question: 'What is backtracking, and what does it cost in the worst case?',
    answer:
      'Build a solution one choice at a time; when a partial solution cannot work, undo the last choice and try the next (a depth-first search over choices).\nUsed for permutations, subsets, N-queens and Sudoku.\nExponential in the worst case, e.g. O(2ⁿ) or O(n!); cutting off dead ends early is what makes it practical.',
    right: 'Try a choice, recurse, and undo it if it fails; exponential in the worst case',
    wrong: [
      'Take the best-looking choice and never undo it; O(n log n)',
      'Cache every subproblem; polynomial time',
      'Split in half and merge the results; O(n log n)',
    ],
  },
  {
    id: 'pat-subsets-permutations',
    topic: 'patterns',
    question: 'How many subsets and how many permutations do n distinct items have?',
    answer: '2ⁿ subsets: each item is either in or out.\nn! permutations: n choices for the first place, n − 1 for the next, and so on.\nAny algorithm that lists them all takes at least that long.',
    right: '2ⁿ subsets and n! permutations',
    wrong: ['n² subsets and 2ⁿ permutations', 'n! subsets and nⁿ permutations', '2ⁿ subsets and n² permutations'],
  },
  {
    id: 'pat-knapsack',
    topic: 'patterns',
    question: '0/1 knapsack with n items and capacity W, solved by dynamic programming: time and space?',
    answer:
      'O(n · W) time: one table cell for each (item, capacity) pair.\nO(n · W) space for the full table, which can be reduced to O(W) by keeping one row.\nTrying every subset instead would be O(2ⁿ).',
    right: 'O(n · W) time; O(n · W) space, reducible to O(W)',
    wrong: ['O(2ⁿ) time; O(n) space', 'O(n log n) time; O(1) space', 'O(n + W) time; O(W) space'],
  },
];
