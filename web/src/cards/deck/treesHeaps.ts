import type { Card } from '@lp/shared';

export const treesHeaps: Card[] = [
  {
    id: 'tree-height',
    topic: 'trees-heaps',
    question: 'Height of a binary tree with n nodes: when it is balanced, and in the worst case?',
    answer:
      'Balanced: O(log n), since each level holds about twice as many nodes as the one above.\nWorst case: O(n), when every node has one child and the tree is really a linked list.\nMost tree operations cost O(height), so this is what decides their speed.',
    right: 'O(log n) when balanced, O(n) in the worst case',
    wrong: ['O(log n) in both cases', 'O(n) when balanced, O(n²) in the worst case', 'O(1) when balanced, O(log n) in the worst case'],
  },
  {
    id: 'tree-bst-property',
    topic: 'trees-heaps',
    question: 'What rule makes a binary tree a binary search tree (BST)?',
    answer:
      'At every node: every key in its left subtree is smaller, and every key in its right subtree is larger.\nIt applies to whole subtrees, not just the two children, which is the usual trap when validating a BST.',
    right: 'At every node, the whole left subtree is smaller and the whole right subtree is larger',
    wrong: [
      'Each parent is larger than both of its children',
      'Each node has exactly two children',
      'Every level is filled from left to right',
    ],
  },
  {
    id: 'tree-bst-costs',
    topic: 'trees-heaps',
    question: 'Plain (unbalanced) BST: cost of search, insert and delete?',
    answer:
      'O(height): O(log n) on average, O(n) in the worst case.\nThe worst case is easy to hit: inserting keys in sorted order builds a chain.',
    right: 'O(log n) on average, O(n) in the worst case',
    wrong: ['O(log n) in every case', 'O(1) on average, O(n) in the worst case', 'O(n) on average, O(n²) in the worst case'],
  },
  {
    id: 'tree-self-balancing',
    topic: 'trees-heaps',
    question: 'What do self-balancing trees (AVL, red-black) guarantee, and how?',
    answer:
      'They restructure the tree with rotations after inserts and deletes so the height stays O(log n).\nSearch, insert and delete are therefore O(log n) in the worst case. Java\u2019s TreeMap and C++\u2019s std::map are red-black trees.',
    right: 'Height stays O(log n), so search, insert and delete are O(log n) in the worst case',
    wrong: [
      'Search becomes O(1) in the worst case',
      'Insert stays O(1) while search is O(log n)',
      'The tree never holds two equal keys',
    ],
  },
  {
    id: 'tree-inorder-sorted',
    topic: 'trees-heaps',
    question: 'Which traversal visits the keys of a BST in sorted order?',
    answer: 'In-order: left subtree, then the node, then the right subtree.\nEverything smaller is visited before the node and everything larger after it.',
    right: 'In-order',
    wrong: ['Pre-order', 'Post-order', 'Level-order'],
  },
  {
    id: 'tree-traversal-orders',
    topic: 'trees-heaps',
    question: 'In what order do pre-order, in-order and post-order traversal visit a node and its subtrees?',
    answer:
      'Pre-order: node, left, right.\nIn-order: left, node, right.\nPost-order: left, right, node.\nThe name says where the node comes. Each is O(n) time and O(height) space.',
    right: 'Pre: node, left, right. In: left, node, right. Post: left, right, node',
    wrong: [
      'Pre: left, node, right. In: node, left, right. Post: left, right, node',
      'Pre: node, left, right. In: left, right, node. Post: left, node, right',
      'Pre: left, right, node. In: left, node, right. Post: node, left, right',
    ],
  },
  {
    id: 'tree-preorder-example',
    topic: 'trees-heaps',
    question: 'What is the pre-order traversal of this tree?',
    code: `        4
      /   \\
     2     6
    / \\   / \\
   1   3 5   7`,
    answer:
      'Pre-order (node, left, right): 4 2 1 3 6 5 7\nFor comparison: in-order 1 2 3 4 5 6 7, post-order 1 3 2 5 7 6 4, level-order 4 2 6 1 3 5 7.',
    right: '4 2 1 3 6 5 7',
    wrong: ['1 2 3 4 5 6 7', '1 3 2 5 7 6 4', '4 2 6 1 3 5 7'],
  },
  {
    id: 'tree-level-order',
    topic: 'trees-heaps',
    question: 'Level-order traversal (level by level, top to bottom): which data structure, and at what cost?',
    answer:
      'A queue: it is breadth-first search. Take a node from the front, add its children to the back.\nO(n) time. O(n) space in the worst case, since the widest level can hold about half the nodes.',
    right: 'A queue (breadth-first search): O(n) time, O(n) space in the worst case',
    wrong: [
      'A stack (depth-first search): O(n) time, O(log n) space',
      'A heap: O(n log n) time, O(n) space',
      'Plain recursion: O(n) time, O(1) space',
    ],
  },
  {
    id: 'tree-recursion-space',
    topic: 'trees-heaps',
    question: 'How much space does a recursive depth-first traversal of a binary tree use?',
    answer: 'O(height) for the call stack: O(log n) on a balanced tree, O(n) on a skewed one.',
    right: 'O(height): O(log n) if balanced, O(n) if skewed',
    wrong: ['O(1): recursion needs no memory', 'O(n) for every tree', 'O(n log n) for every tree'],
  },
  {
    id: 'tree-height-function',
    topic: 'trees-heaps',
    question: 'Time and space of this function on a tree with n nodes?',
    code: `def height(node):
    if node is None:
        return 0
    return 1 + max(height(node.left), height(node.right))`,
    answer: 'O(n) time: every node is visited exactly once.\nO(height) space for the call stack.',
    right: 'O(n) time, O(height) space',
    wrong: ['O(log n) time, O(log n) space', 'O(n) time, O(1) space', 'O(n log n) time, O(height) space'],
  },
  {
    id: 'tree-heap-property',
    topic: 'trees-heaps',
    question: 'What is a min-heap?',
    answer:
      'A complete binary tree (every level full except possibly the last, which fills from the left) in which every parent is ≤ its children.\nSo the smallest item is at the root. It is not fully sorted: siblings are in no particular order.',
    right: 'A complete binary tree where every parent is ≤ its children, so the smallest is at the root',
    wrong: [
      'A binary search tree where the smallest is the leftmost leaf',
      'A sorted array with the smallest item first',
      'A complete binary tree where each left child is ≤ its right sibling',
    ],
  },
  {
    id: 'tree-heap-costs',
    topic: 'trees-heaps',
    question: 'Binary heap: cost of peeking at the top, pushing, popping the top, and building a heap from n items?',
    answer:
      'Peek: O(1).\nPush: O(log n), the new item sifts up.\nPop: O(log n), the last item moves to the root and sifts down.\nBuild (heapify): O(n), not O(n log n).',
    right: 'O(1), O(log n), O(log n), O(n)',
    wrong: ['O(1), O(log n), O(log n), O(n log n)', 'O(log n), O(log n), O(log n), O(n)', 'O(1), O(1), O(log n), O(n)'],
  },
  {
    id: 'tree-heap-array-index',
    topic: 'trees-heaps',
    question: 'A heap is stored in a 0-indexed array. Where are the children and the parent of the item at index i?',
    answer: 'Children: 2i + 1 and 2i + 2.\nParent: (i − 1) // 2.\nNo pointers are needed because the tree is complete, with no gaps.',
    right: 'Children at 2i + 1 and 2i + 2; parent at (i − 1) // 2',
    wrong: [
      'Children at 2i and 2i + 1; parent at i // 2',
      'Children at i + 1 and i + 2; parent at i − 1',
      'Children at 2i − 1 and 2i; parent at (i + 1) // 2',
    ],
  },
  {
    id: 'tree-heap-search',
    topic: 'trees-heaps',
    question: 'What does it cost to find an arbitrary value in a heap?',
    answer:
      'O(n). The heap rule only relates a parent to its children, so it does not say which subtree a value is in: you may have to look everywhere.\nA heap is for getting the smallest (or largest) quickly, not for searching.',
    right: 'O(n): the heap order does not say which subtree holds a value',
    wrong: [
      'O(log n): follow the smaller child each time',
      'O(1): the value is always at the root',
      'O(log n): binary search the underlying array',
    ],
  },
  {
    id: 'tree-heapq-python',
    topic: 'trees-heaps',
    question: 'Is Python\u2019s heapq a min-heap or a max-heap? How do you get the other kind?',
    answer:
      'A min-heap kept in a plain list: heapq.heappush, heapq.heappop, heapq.heapify. The smallest item is at index 0.\nFor max-heap behaviour, push the negated values (or tuples that start with a negated priority) and negate again on the way out.',
    right: 'A min-heap; push negated values to get max-heap behaviour',
    wrong: [
      'A max-heap; push negated values to get min-heap behaviour',
      'A min-heap; pass reverse=True to get a max-heap',
      'A sorted list; reverse it to get a max-heap',
    ],
  },
  {
    id: 'tree-top-k',
    topic: 'trees-heaps',
    question: 'Find the k largest of n items using a heap: how, and at what cost?',
    answer:
      'Keep a min-heap of at most k items. Push each item; when the heap holds more than k, pop the smallest.\nWhat remains is the k largest. O(n log k) time, O(k) space, against O(n log n) for sorting everything.',
    right: 'A min-heap of size k: O(n log k) time, O(k) space',
    wrong: [
      'A max-heap of size k: O(n log n) time, O(n) space',
      'A min-heap of size n: O(k) time, O(1) space',
      'A max-heap of size k: O(k log k) time, O(k) space',
    ],
  },
  {
    id: 'tree-trie',
    topic: 'trees-heaps',
    question: 'Trie (prefix tree): what does it cost to insert or look up a word of length L, and what is it good for?',
    answer:
      'O(L), however many words are stored: each character is one step down the tree, and words with the same prefix share a path.\nGood for prefix search and autocomplete. The cost is memory: one node per character.',
    right: 'O(L), however many words are stored; good for prefix search and autocomplete',
    wrong: [
      'O(log n) for n stored words; good for sorting numbers',
      'O(1); good only for exact-match lookups',
      'O(L · n) for n stored words; good for range sums',
    ],
  },
  {
    id: 'tree-full-complete-perfect',
    topic: 'trees-heaps',
    question: 'Full, complete and perfect binary trees: what does each word mean?',
    answer:
      'Full: every node has 0 or 2 children.\nComplete: every level is full except possibly the last, which fills from left to right (the shape of a heap).\nPerfect: every level is full, so all leaves are at the same depth.',
    right: 'Full: 0 or 2 children per node. Complete: only the last level may be partly filled, from the left. Perfect: every level full',
    wrong: [
      'Full: every level full. Complete: 0 or 2 children per node. Perfect: only the last level may be partly filled',
      'Full: all leaves at the same depth. Complete: exactly 2 children per node. Perfect: keys in sorted order',
      'They are three names for the same shape',
    ],
  },
];
