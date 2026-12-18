import type { Card } from '@lp/shared';

export const tfDsa: Card[] = [
  {
    id: 'sort-tf-merge-stable',
    topic: 'sorting',
    question: 'True or false: Merge sort is a stable sort.',
    answer:
      'True. A stable sort keeps equal items in their original order.\nOn a tie, the merge takes the item from the left half first, so equal items never pass each other.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sort-tf-quicksort-always-nlogn',
    topic: 'sorting',
    question: 'True or false: Quicksort runs in O(n log n) time in every case.',
    answer:
      'False. It is O(n log n) on average but O(n²) in the worst case.\nThat happens when each pivot (the item a step splits around) is the smallest or largest, so every split is lopsided.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'sort-tf-heap-sort-stable',
    topic: 'sorting',
    question: 'True or false: Heap sort is a stable sort.',
    answer:
      'False. It is O(n log n) in every case and in place (O(1) extra memory), but it can reorder equal items.\nIts long-distance swaps can jump an item over an equal one.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'sort-tf-comparison-lower-bound',
    topic: 'sorting',
    question: 'True or false: A sort that works only by comparing items needs about n log n comparisons in the worst case.',
    answer:
      'True. There are n! possible orders and each comparison at best halves them, so about log₂(n!) ≈ n log n comparisons are needed.\nCounting sort and radix sort get below it only because they do not compare items.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'sort-tf-insertion-sorted-input',
    topic: 'sorting',
    question: 'True or false: Insertion sort takes O(n) time on an array that is already sorted.',
    answer: 'True. Each item is compared once with the item before it and stays where it is.\nOn average and in the worst case it is O(n²).',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'search-tf-binary-unsorted',
    topic: 'searching',
    question: 'True or false: Binary search gives correct results on unsorted data.',
    answer:
      'False. Binary search relies on order: each step discards the half that cannot hold the target, and on unsorted data that half might hold it.\nUnsorted data needs linear search, O(n), or sorting first.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'hash-tf-lookup-worst-case',
    topic: 'hash-tables',
    question: 'True or false: A hash table lookup is O(1) even in the worst case.',
    answer:
      'False. It is O(1) on average but O(n) in the worst case, when many keys collide (land in the same bucket, one slot of the table) and that bucket must be searched.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'lsq-tf-stack-lifo',
    topic: 'lists-stacks-queues',
    question: 'True or false: A stack removes the most recently added item first.',
    answer: 'True. A stack is last in, first out (LIFO).\nA queue is the opposite, first in, first out (FIFO): the oldest item leaves first.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'lsq-tf-linked-list-index',
    topic: 'lists-stacks-queues',
    question: 'True or false: Reading the k-th item of a singly linked list takes O(1) time.',
    answer:
      'False. There is no index: you walk k nodes from the head, so it is O(k), O(n) in the worst case.\nAn array does it in O(1), because it computes the address from the index.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'graph-tf-bfs-shortest-path',
    topic: 'graphs',
    question: 'True or false: Breadth-first search finds a shortest path in an unweighted graph.',
    answer:
      'True. Breadth-first search visits vertices in order of distance from the start, so it first reaches each vertex by a path with the fewest edges.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'tree-tf-heap-peek',
    topic: 'trees-heaps',
    question: 'True or false: Reading the smallest item of a min-heap takes O(1) time.',
    answer:
      'True. A min-heap keeps its smallest item at the root, so reading it is O(1).\nRemoving it costs O(log n), because the heap must then be repaired along one path from the root down.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'tree-tf-bst-always-logn',
    topic: 'trees-heaps',
    question: 'True or false: Searching any binary search tree takes O(log n) time.',
    answer:
      'False. Search costs O(height): O(log n) when the tree is balanced (no branch much deeper than the rest), O(n) when it has become a chain.\nInserting keys in sorted order into a plain binary search tree builds that chain.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'bigo-tf-nlogn-vs-n-squared',
    topic: 'big-o',
    question: 'True or false: O(n log n) grows faster than O(n²).',
    answer:
      'False. O(n²) grows faster: n² is n · n, and log n grows far more slowly than n.\nFor n = 1,000: n log₂ n is about 10,000, while n² is 1,000,000.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'arr-tf-insert-middle',
    topic: 'arrays-strings',
    question: 'True or false: Inserting an item in the middle of an array takes O(1) time.',
    answer:
      'False. Every item after that point must shift one place to make room, so it is O(n).\nAppending at the end is the cheap case: amortized O(1), meaning O(1) on average over many appends.',
    right: 'False',
    wrong: ['True'],
  },
];
