import type { Card } from '@lp/shared';

export const sorting: Card[] = [
  {
    id: 'sort-bubble',
    topic: 'sorting',
    question: 'Bubble sort: time, space, and is it stable?',
    answer:
      'It swaps neighbouring items that are out of order, pass after pass; each pass carries the largest remaining item to the end.\nO(n²) average and worst. O(n) best, on sorted input, if it stops after a pass with no swaps.\nO(1) space. Stable.',
    right: 'O(n²) average and worst, O(n) best with an early exit; O(1) space; stable',
    wrong: [
      'O(n log n) average, O(n²) worst; O(1) space; not stable',
      'O(n²) in every case; O(n) space; stable',
      'O(n²) average and worst, O(n) best; O(1) space; not stable',
    ],
  },
  {
    id: 'sort-selection',
    topic: 'sorting',
    question: 'Selection sort: time, space, and is it stable?',
    answer:
      'It finds the smallest item of the unsorted part and swaps it into place, again and again.\nO(n²) in every case, since it always scans the whole unsorted part.\nO(1) space. Not stable: the long-distance swap can jump an item over an equal one. It makes at most n − 1 swaps.',
    right: 'O(n²) in every case; O(1) space; not stable',
    wrong: [
      'O(n²) worst, O(n) best; O(1) space; stable',
      'O(n log n) in every case; O(1) space; not stable',
      'O(n²) in every case; O(n) space; stable',
    ],
  },
  {
    id: 'sort-insertion',
    topic: 'sorting',
    question: 'Insertion sort: time, space, and is it stable?',
    answer:
      'It takes each item in turn and shifts it left into its place in the already sorted part.\nO(n²) average and worst. O(n) best, on sorted or nearly sorted input.\nO(1) space. Stable. The usual choice for small or nearly sorted arrays.',
    right: 'O(n²) average and worst, O(n) best on nearly sorted input; O(1) space; stable',
    wrong: [
      'O(n²) in every case; O(1) space; not stable',
      'O(n log n) average and worst; O(n) space; stable',
      'O(n) in every case; O(1) space; stable',
    ],
  },
  {
    id: 'sort-merge',
    topic: 'sorting',
    question: 'Merge sort: time, space, and is it stable?',
    answer:
      'It splits the array in half, sorts each half recursively, and merges the two sorted halves.\nO(n log n) in every case.\nO(n) extra space for the merge buffer, so it is not in-place. Stable.',
    right: 'O(n log n) in every case; O(n) extra space; stable',
    wrong: [
      'O(n log n) average, O(n²) worst; O(log n) space; not stable',
      'O(n log n) in every case; O(1) extra space; not stable',
      'O(n log n) average, O(n²) worst; O(n) extra space; stable',
    ],
  },
  {
    id: 'sort-quick',
    topic: 'sorting',
    question: 'Quicksort: time, space, and is it stable?',
    answer:
      'It picks a pivot, moves smaller items to its left and larger to its right (partition), then sorts each side recursively.\nO(n log n) average, O(n²) worst.\nIn-place apart from the recursion stack: O(log n) on average. Not stable.',
    right: 'O(n log n) average, O(n²) worst; O(log n) stack space; not stable',
    wrong: [
      'O(n log n) in every case; O(n) extra space; stable',
      'O(n log n) average, O(n²) worst; O(n) extra space; stable',
      'O(n²) average and worst; O(1) space; not stable',
    ],
  },
  {
    id: 'sort-quick-worst-case',
    topic: 'sorting',
    question: 'When does quicksort degrade to O(n²), and how is that avoided?',
    answer:
      'When each pivot turns out to be the smallest or largest item, so every partition is as lopsided as possible.\nClassic trigger: already sorted (or reverse sorted) input with the first or last item as pivot.\nAvoid it with a random pivot or median-of-three.',
    right: 'When each pivot is the smallest or largest item, e.g. sorted input with a first-item pivot; use a random pivot',
    wrong: [
      'When the input is in random order; sort it first',
      'When the pivot is always the median; use the first item instead',
      'When the array has an odd number of items; pad it',
    ],
  },
  {
    id: 'sort-heap',
    topic: 'sorting',
    question: 'Heapsort: time, space, and is it stable?',
    answer:
      'It builds a max-heap in O(n), then repeatedly swaps the largest item to the end and repairs the heap.\nO(n log n) in every case.\nO(1) extra space. Not stable.',
    right: 'O(n log n) in every case; O(1) extra space; not stable',
    wrong: [
      'O(n log n) in every case; O(n) extra space; stable',
      'O(n log n) average, O(n²) worst; O(1) extra space; not stable',
      'O(n) in every case; O(1) extra space; stable',
    ],
  },
  {
    id: 'sort-stable-meaning',
    topic: 'sorting',
    question: 'What does it mean for a sort to be stable?',
    answer:
      'Items with equal keys stay in their original relative order.\nIt matters when you sort by one field and then another: sort by name, then stably by age, and people of the same age stay in name order.\nStable: bubble, insertion, merge, counting, Timsort. Not stable: selection, quicksort, heapsort.',
    right: 'Items with equal keys keep their original relative order',
    wrong: [
      'Its running time is the same for every input',
      'It uses no extra memory',
      'It never moves an item that is already in place',
    ],
  },
  {
    id: 'sort-which-is-unstable',
    topic: 'sorting',
    question: 'Which of these is NOT a stable sort: merge sort, insertion sort, quicksort, bubble sort?',
    answer: 'Quicksort: partitioning swaps items across long distances, which can reorder equal keys.\nMerge sort, insertion sort and bubble sort are stable.',
    right: 'Quicksort',
    wrong: ['Merge sort', 'Insertion sort', 'Bubble sort'],
  },
  {
    id: 'sort-in-place-meaning',
    topic: 'sorting',
    question: 'What does "in-place" mean for a sort, and which common sort is not in-place?',
    answer:
      'It rearranges the items inside the input array, using only O(1) extra memory (or O(log n) for a recursion stack).\nMerge sort is the common one that is not: it needs an O(n) buffer.\nBubble, selection, insertion, heapsort and quicksort are in-place.',
    right: 'It needs only O(1) or O(log n) extra memory; merge sort is the one that is not',
    wrong: [
      'It keeps equal items in order; heapsort is the one that is not',
      'It never moves an item twice; quicksort is the one that is not',
      'It runs in O(n log n); bubble sort is the one that is not',
    ],
  },
  {
    id: 'sort-comparison-lower-bound',
    topic: 'sorting',
    question: 'What is the best possible worst-case time for a sort that works by comparing items?',
    answer:
      'Ω(n log n).\nThere are n! possible orderings, and each comparison can at best halve the possibilities, so about log₂(n!) ≈ n log n comparisons are needed.\nCounting sort and radix sort get below it only because they do not compare items.',
    right: 'Ω(n log n): no comparison sort can beat it in the worst case',
    wrong: [
      'Ω(n): one pass is enough in principle',
      'Ω(n²): faster sorts only work on special data',
      'Ω(log n): binary search over the positions',
    ],
  },
  {
    id: 'sort-counting',
    topic: 'sorting',
    question: 'Counting sort: how does it work, what does it cost, and when is it a good choice?',
    answer:
      'It counts how many times each key value occurs, then writes the keys out in order. No comparisons.\nO(n + k) time and O(n + k) space, for n items whose keys fall in a range of size k. Stable.\nGood when the keys are integers in a small range, e.g. ages or exam marks.',
    right: 'O(n + k) for n items with keys in a range of size k; good when k is small',
    wrong: [
      'O(n log k); good for any comparable keys',
      'O(n · k); good when keys are long strings',
      'O(n) time and O(1) space; good for any integers',
    ],
  },
  {
    id: 'sort-radix',
    topic: 'sorting',
    question: 'Radix sort: how does it work, and what does it cost?',
    answer:
      'It sorts the numbers one digit at a time, least significant digit first, using a stable sort (usually counting sort) for each digit.\nO(d · (n + b)) for d digits in base b. The per-digit sort must be stable, or earlier digits\u2019 work is undone.',
    right: 'O(d · (n + b)) for d digits in base b, with a stable sort per digit',
    wrong: [
      'O(n log n), by comparing whole numbers',
      'O(n²), by swapping neighbouring digits',
      'O(d + n), with any unstable sort per digit',
    ],
  },
  {
    id: 'sort-python-builtin',
    topic: 'sorting',
    question: 'What algorithm do Python\u2019s sorted() and list.sort() use, and what are its properties?',
    answer:
      'Timsort: a hybrid of merge sort and insertion sort that takes advantage of runs that are already in order.\nO(n log n) worst case, O(n) on already sorted input, O(n) extra space, stable.\nsorted() returns a new list; list.sort() sorts in place and returns None.',
    right: 'Timsort: O(n log n) worst, O(n) on sorted input, stable',
    wrong: [
      'Quicksort: O(n log n) average, O(n²) worst, not stable',
      'Heapsort: O(n log n) in every case, not stable',
      'Merge sort: O(n log n) in every case, not stable',
    ],
  },
  {
    id: 'sort-nearly-sorted-choice',
    topic: 'sorting',
    question: 'An array is almost sorted: every item is at most a few places from where it belongs. Which simple sort is fastest on it, and why?',
    answer:
      'Insertion sort. Each item shifts only a few places, so the total work is about O(n · k) for a displacement of k: effectively O(n).\nSelection sort still takes O(n²), and quicksort with a first-item pivot is at its worst on nearly sorted input.',
    right: 'Insertion sort: about O(n) when items are close to their final places',
    wrong: [
      'Selection sort: it always makes the fewest comparisons',
      'Quicksort with a first-item pivot: sorted input is its best case',
      'Heapsort: it detects input that is already sorted',
    ],
  },
  {
    id: 'sort-identify-code',
    topic: 'sorting',
    question: 'Which sort is this, and what is its worst-case time?',
    code: `def mystery(a):
    for i in range(1, len(a)):
        key = a[i]
        j = i - 1
        while j >= 0 and a[j] > key:
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = key`,
    answer:
      'Insertion sort: it takes a[i] and shifts larger items right until its place in the sorted left part opens up.\nO(n²) worst case (reverse sorted input), O(n) best. Because the test is > and not >=, equal items never pass each other: stable.',
    right: 'Insertion sort; O(n²)',
    wrong: ['Bubble sort; O(n²)', 'Selection sort; O(n²)', 'Merge sort; O(n log n)'],
  },
];
