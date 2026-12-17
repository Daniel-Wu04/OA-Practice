import type { Card } from '@lp/shared';

export const searching: Card[] = [
  {
    id: 'search-linear-when',
    topic: 'searching',
    question: 'When do you have to use linear search instead of binary search?',
    answer:
      'When the data is not sorted, or cannot be read by index in O(1) (a linked list, for example).\nLinear search is O(n) but needs nothing from the data. For a single lookup, sorting first (O(n log n)) costs more than just scanning.',
    right: 'When the data is not sorted',
    wrong: [
      'When the data has more than a million items',
      'When the data contains duplicates',
      'When the data is stored in an array',
    ],
  },
  {
    id: 'search-binary-basics',
    topic: 'searching',
    question: 'Binary search: what does it require, and what does it cost?',
    answer:
      'It requires sorted data with O(1) access by index.\nIt compares the target with the middle item and throws away the half that cannot contain it.\nO(log n) time. O(1) space as a loop, O(log n) as recursion.',
    right: 'Sorted data with O(1) index access; O(log n) time, O(1) space as a loop',
    wrong: [
      'Any data; O(log n) time, O(1) space',
      'Sorted data; O(n) time, O(log n) space',
      'Sorted data; O(1) time, O(1) space',
    ],
  },
  {
    id: 'search-binary-loop-bug',
    topic: 'searching',
    question: 'What goes wrong if lo = mid + 1 is written as lo = mid?',
    code: `def search(a, target):
    lo, hi = 0, len(a) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if a[mid] == target:
            return mid
        if a[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1`,
    answer:
      'It can loop forever. Once lo and hi are next to each other (or equal), mid equals lo, so lo = mid changes nothing and the range stops shrinking.\nEvery step must exclude mid: lo = mid + 1 or hi = mid − 1.',
    right: 'It can loop forever, because the range stops shrinking when mid equals lo',
    wrong: [
      'It returns a wrong index but always finishes',
      'Nothing: the two are equivalent',
      'It raises an IndexError on the first step',
    ],
  },
  {
    id: 'search-binary-steps',
    topic: 'searching',
    question: 'About how many steps does binary search need, at most, on 1,000,000 sorted items?',
    answer: 'About 20: log₂(1,000,000) ≈ 19.9.\nEach step halves what is left. Doubling the data adds only one step.',
    right: 'About 20',
    wrong: ['About 100', 'About 1,000', 'About 500,000'],
  },
  {
    id: 'search-midpoint-overflow',
    topic: 'searching',
    question: 'In Java or C++, what can go wrong with mid = (lo + hi) / 2, and what is the fix?',
    answer:
      'lo + hi can overflow a 32-bit integer on a very large array, giving a negative mid.\nFix: mid = lo + (hi − lo) / 2.\nPython integers do not overflow, but interviewers and multiple-choice questions still expect you to know this.',
    right: 'lo + hi can overflow a fixed-size integer; use lo + (hi − lo) / 2',
    wrong: [
      'Integer division rounds the wrong way; use ceiling division',
      'It skips the middle item; use (lo + hi + 1) / 2',
      'It is slower than a bit shift; nothing can go wrong',
    ],
  },
  {
    id: 'search-first-occurrence',
    topic: 'searching',
    question: 'A sorted array has duplicates. How do you find the FIRST position of a target in O(log n)?',
    answer:
      'Binary search, but do not stop at a match: record the index and carry on in the left half (hi = mid − 1).\nStopping at any match and then stepping left one at a time is O(n) when there are many duplicates.\nIn Python: bisect.bisect_left(a, target).',
    right: 'On a match, record it and keep searching the left half',
    wrong: [
      'Stop at any match, then step left one item at a time',
      'Scan from the start until the target appears',
      'It cannot be done in less than O(n)',
    ],
  },
  {
    id: 'search-rotated-array',
    topic: 'searching',
    question: 'Searching a rotated sorted array such as [4, 5, 6, 7, 0, 1, 2]: what cost is possible, and what is the idea?',
    answer:
      'O(log n).\nAt every step, at least one half (lo..mid or mid..hi) is properly sorted. Check whether the target lies inside that sorted half; if so search it, otherwise search the other half.',
    right: 'O(log n): one half is always sorted, so half can still be discarded each step',
    wrong: [
      'O(n): the rotation destroys the order, so scan',
      'O(n log n): sort it again first',
      'O(1): the rotation point gives the index directly',
    ],
  },
  {
    id: 'search-on-the-answer',
    topic: 'searching',
    question: '"Binary search on the answer": when does it apply?',
    answer:
      'When you are asked for the smallest (or largest) value that works, and a yes/no check is monotonic: once a value works, every larger value works too.\nBinary search the range of candidate answers, running the check each time: O(log(range) × cost of one check).\nExample: the smallest ship capacity that delivers everything within D days.',
    right: 'When a yes/no check is monotonic over the candidate answers, so the range of answers can be halved',
    wrong: [
      'Whenever the input array is unsorted',
      'Only when the input has no duplicates',
      'When the answer is always the middle element',
    ],
  },
];
