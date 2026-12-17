import type { Card } from '@lp/shared';

export const bigO: Card[] = [
  {
    id: 'bigo-what',
    topic: 'big-o',
    question: 'What does Big-O notation describe?',
    answer:
      'An upper bound on how running time (or memory) grows as the input size n grows.\nConstant factors and lower-order terms are ignored: it is about the growth rate, not seconds.',
    right: 'An upper bound on growth as n gets large, ignoring constant factors',
    wrong: [
      'The exact number of operations for a given n',
      'The running time in seconds on a typical machine',
      'The best-case running time only',
    ],
  },
  {
    id: 'bigo-order',
    topic: 'big-o',
    question: 'Put these in order from slowest-growing to fastest-growing:\nO(n log n), O(1), O(2ⁿ), O(n), O(log n), O(n²)',
    answer: 'O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2ⁿ)\nConstant, logarithmic, linear, linearithmic, quadratic, exponential.',
    right: 'O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ)',
    wrong: [
      'O(1), O(n), O(log n), O(n log n), O(n²), O(2ⁿ)',
      'O(1), O(log n), O(n log n), O(n), O(n²), O(2ⁿ)',
      'O(1), O(log n), O(n), O(n log n), O(2ⁿ), O(n²)',
    ],
  },
  {
    id: 'bigo-drop-terms',
    topic: 'big-o',
    question: 'Simplify O(3n² + 5n + 20).',
    answer: 'O(n²).\nDrop constant factors (the 3) and lower-order terms (5n and 20): for large n the n² term dominates.',
    right: 'O(n²)',
    wrong: ['O(3n²)', 'O(n² + n)', 'O(n³)'],
  },
  {
    id: 'bigo-theta-omega',
    topic: 'big-o',
    question: 'What is the difference between O, Ω (omega) and Θ (theta)?',
    answer:
      'O is an upper bound (grows no faster than), Ω is a lower bound (grows no slower than), Θ is a tight bound (both).\nThey are not "worst, best and average case": each case has its own bounds.',
    right: 'O is an upper bound, Ω a lower bound, Θ both at once',
    wrong: [
      'O is the worst case, Ω the best case, Θ the average case',
      'O is for time, Ω for space, Θ for both',
      'They are three names for the same thing',
    ],
  },
  {
    id: 'bigo-single-loop',
    topic: 'big-o',
    question: 'Time and extra space of this code?',
    code: `total = 0
for i in range(n):
    total += i`,
    answer: 'O(n) time: the body runs n times.\nO(1) extra space: one number, however large n is (range does not build a list).',
    right: 'O(n) time, O(1) space',
    wrong: ['O(n) time, O(n) space', 'O(1) time, O(1) space', 'O(n²) time, O(1) space'],
  },
  {
    id: 'bigo-nested-loops',
    topic: 'big-o',
    question: 'Time complexity?',
    code: `for i in range(n):
    for j in range(n):
        print(i, j)`,
    answer: 'O(n²): the inner loop runs n times for each of the n outer iterations.',
    right: 'O(n²)',
    wrong: ['O(n)', 'O(2n)', 'O(n log n)'],
  },
  {
    id: 'bigo-triangular-loop',
    topic: 'big-o',
    question: 'Time complexity?',
    code: `count = 0
for i in range(n):
    for j in range(i):
        count += 1`,
    answer: 'O(n²).\nThe inner loop runs 0 + 1 + … + (n − 1) = n(n − 1)/2 times; dropping the constant ½ leaves n².',
    right: 'O(n²)',
    wrong: ['O(n)', 'O(n log n)', 'O(log n)'],
  },
  {
    id: 'bigo-doubling-loop',
    topic: 'big-o',
    question: 'Time complexity?',
    code: `i = 1
while i < n:
    i *= 2`,
    answer: 'O(log n): i doubles each time, so it reaches n after about log₂ n steps.\nAnything that halves or doubles per step is logarithmic.',
    right: 'O(log n)',
    wrong: ['O(n)', 'O(√n)', 'O(n log n)'],
  },
  {
    id: 'bigo-loop-times-log',
    topic: 'big-o',
    question: 'Time complexity?',
    code: `for i in range(n):
    j = 1
    while j < n:
        j *= 2`,
    answer: 'O(n log n): the inner doubling loop is O(log n), and it runs n times.',
    right: 'O(n log n)',
    wrong: ['O(n²)', 'O(n)', 'O(log n)'],
  },
  {
    id: 'bigo-two-inputs',
    topic: 'big-o',
    question: 'Time complexity, with len(a) = n and len(b) = m?',
    code: `for x in a:
    print(x)
for y in b:
    print(y)`,
    answer:
      'O(n + m): the loops run one after the other, so their costs add.\nIf the second loop were nested inside the first, the costs would multiply: O(n · m).',
    right: 'O(n + m)',
    wrong: ['O(n · m)', 'O(n²)', 'O(log(n + m))'],
  },
  {
    id: 'bigo-fib-recursion',
    topic: 'big-o',
    question: 'Time and space of this recursive Fibonacci?',
    code: `def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)`,
    answer:
      'Time O(2ⁿ): every call makes two more calls, so the call tree roughly doubles at each level.\nSpace O(n): only one branch is on the call stack at a time, and it is at most n deep.',
    right: 'O(2ⁿ) time, O(n) space',
    wrong: ['O(n) time, O(n) space', 'O(2ⁿ) time, O(2ⁿ) space', 'O(n²) time, O(1) space'],
  },
  {
    id: 'bigo-recursion-stack',
    topic: 'big-o',
    question: 'Time and space?',
    code: `def total(n):
    if n == 0:
        return 0
    return n + total(n - 1)`,
    answer: 'O(n) time and O(n) space.\nThere are n calls, and all n stack frames are alive at once before any returns. Recursion depth counts as space.',
    right: 'O(n) time, O(n) space',
    wrong: ['O(n) time, O(1) space', 'O(log n) time, O(log n) space', 'O(n²) time, O(n) space'],
  },
  {
    id: 'bigo-amortized',
    topic: 'big-o',
    question: 'Appending to a dynamic array (a Python list) is "amortized O(1)". What does amortized mean?',
    answer:
      'Averaged over a sequence of operations.\nOne append can cost O(n) when the array is full and is copied to a bigger block, but that happens so rarely that n appends cost O(n) in total: O(1) each on average.',
    right: 'Averaged over a sequence of operations each costs O(1), though a single one can cost O(n)',
    wrong: [
      'Every single operation is guaranteed to cost O(1)',
      'It costs O(1) on average over random inputs',
      'It costs O(1) only if the array is never resized',
    ],
  },
  {
    id: 'bigo-linear-search-cases',
    topic: 'big-o',
    question: 'Linear search in an unsorted list of n items: best, average and worst case time?',
    answer:
      'Best O(1): the target is the first item.\nAverage O(n): about n/2 items checked.\nWorst O(n): the target is last or missing.\nWhen a case is not named, Big-O usually means the worst case.',
    right: 'Best O(1), average O(n), worst O(n)',
    wrong: [
      'Best O(1), average O(log n), worst O(n)',
      'Best O(n), average O(n), worst O(n)',
      'Best O(1), average O(1), worst O(n)',
    ],
  },
  {
    id: 'bigo-space-meaning',
    topic: 'big-o',
    question: 'What counts toward space complexity (auxiliary space)?',
    answer:
      'The extra memory the algorithm needs as n grows: new lists, sets, dicts, and the recursion call stack.\n"Auxiliary" means the input itself is not counted.',
    right: 'Extra memory beyond the input, including the recursion call stack',
    wrong: [
      'Only the size of the input',
      'Only data structures you create, never the call stack',
      'The number of variables named in the code',
    ],
  },
  {
    id: 'bigo-recurrence-merge',
    topic: 'big-o',
    question: 'What does the recurrence T(n) = 2T(n/2) + O(n) solve to, and which algorithm has it?',
    answer: 'O(n log n): merge sort.\nThe problem halves log n times, and each level does O(n) work in total.',
    right: 'O(n log n), as in merge sort',
    wrong: ['O(n), as in linear search', 'O(n²), as in bubble sort', 'O(log n), as in binary search'],
  },
  {
    id: 'bigo-recurrence-binary',
    topic: 'big-o',
    question: 'What does the recurrence T(n) = T(n/2) + O(1) solve to, and which algorithm has it?',
    answer: 'O(log n): binary search.\nOne half is thrown away at each step, with constant work per step.',
    right: 'O(log n), as in binary search',
    wrong: ['O(n), as in linear search', 'O(n log n), as in merge sort', 'O(1), as in a hash lookup'],
  },
  {
    id: 'bigo-hidden-slice',
    topic: 'big-o',
    question: 'Time complexity, with len(a) = n?',
    code: `def total(a):
    if not a:
        return 0
    return a[0] + total(a[1:])`,
    answer:
      'O(n²).\nThe slice a[1:] copies the rest of the list on every call: n − 1, then n − 2, … items.\nPassing an index instead of slicing makes it O(n).',
    right: 'O(n²), because each slice copies the list',
    wrong: ['O(n), one call per item', 'O(n log n), because the list shrinks', 'O(2ⁿ), because it is recursive'],
  },
  {
    id: 'bigo-hidden-in-list',
    topic: 'big-o',
    question: 'Time complexity, when a and b are both lists of n items? How would you speed it up?',
    code: `for x in a:
    if x in b:
        print(x)`,
    answer: 'O(n²): "x in b" scans the list b, which is O(n), and it runs n times.\nTurn b into a set first: "in" on a set is O(1) on average, giving O(n) overall.',
    right: 'O(n²); make b a set to get O(n)',
    wrong: ['O(n); it is already optimal', 'O(n log n); sort a to get O(n)', 'O(log n); make b a set to get O(1)'],
  },
  {
    id: 'bigo-input-limits',
    topic: 'big-o',
    question: 'A problem says n can be up to 100,000 and the time limit is about a second. Which complexities are fast enough?',
    answer:
      'O(n log n) or better.\nRough rule: about 10⁸ simple steps per second (fewer in Python). n log n is about 2 million steps; n² is 10¹⁰, far too slow.\nRead the limits first: they tell you which approach is expected.',
    right: 'O(n log n) or better; O(n²) would be about 10¹⁰ steps',
    wrong: [
      'O(n²) is fine; only O(2ⁿ) is too slow',
      'Only O(1) or O(log n) will pass',
      'O(n³) is fine if the constant factor is small',
    ],
  },
];
