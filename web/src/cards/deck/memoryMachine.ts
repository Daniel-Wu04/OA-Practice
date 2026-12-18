import type { Card } from '@lp/shared';

export const memoryMachine: Card[] = [
  {
    id: 'mem-stack-vs-heap',
    topic: 'memory-machine',
    question: 'How do the stack and the heap differ?',
    answer:
      'The stack holds each function call\u2019s local variables and is freed automatically when the call returns.\nThe heap holds memory allocated while the program runs, such as objects; it stays until it is freed, by hand or by garbage collection (the runtime freeing objects nothing refers to any more).',
    right: 'Stack: locals, freed on return; heap: kept until freed',
    wrong: [
      'Stack: kept until freed; heap: locals, freed on return',
      'Stack: the program\u2019s code; heap: all of its data',
      'Stack: CPU registers; heap: data saved on disk',
    ],
  },
  {
    id: 'mem-tf-recursion-no-base-case',
    topic: 'memory-machine',
    question: 'True or false: Recursion with no base case eventually overflows the call stack.',
    answer:
      'True.\nEach call adds a stack frame (the memory for one call\u2019s local variables and return point), and with no base case no call ever returns, so the stack runs out: a stack overflow.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'mem-memory-leak',
    topic: 'memory-machine',
    question: 'What is a memory leak?',
    answer:
      'Memory the program no longer needs but never releases, so its usage keeps growing until it slows down or runs out.\nGarbage collection (the runtime freeing objects nothing refers to) does not prevent it: objects still referenced, such as entries in a cache that only grows, are never collected.',
    right: 'Memory no longer needed that is never released',
    wrong: [
      'Memory that is read again after it has been freed',
      'Data written past the end of a buffer',
      'Memory that another program can read',
    ],
  },
  {
    id: 'mem-dangling-pointer',
    topic: 'memory-machine',
    question: 'What is a dangling pointer?',
    answer:
      'A pointer or reference to memory that has already been freed (a pointer is a variable holding a memory address).\nUsing it reads or overwrites whatever lives there now, causing crashes or silent corruption.\nA null pointer points at nothing on purpose; memory nothing points to is garbage or a leak.',
    right: 'A pointer to memory that was already freed',
    wrong: [
      'A pointer set to null, pointing at nothing',
      'A pointer that stores the address of another pointer',
      'Memory that no pointer points to any more',
    ],
  },
  {
    id: 'mem-garbage-collection',
    topic: 'memory-machine',
    question: 'What does a garbage collector do?',
    answer:
      'It automatically frees objects the program can no longer reach, meaning no variable or live object refers to them.\nThe programmer never frees memory by hand, at the cost of some extra run-time work.\nMoving unused memory out to disk is paging, which the operating system does.',
    right: 'Frees objects the program can no longer reach',
    wrong: [
      'Frees each object as soon as its function returns',
      'Deletes temporary files the program has left',
      'Moves rarely used memory out to disk',
    ],
  },
  {
    id: 'mem-pass-by-value',
    topic: 'memory-machine',
    question: 'What does this print, with arguments passed by value?',
    code: `function addOne(x):
    x = x + 1

a = 5
addOne(a)
print a`,
    answer:
      '5.\nPass by value hands the function a copy of a, so x = x + 1 changes only that copy and a is still 5.\nIf a were passed by reference (the function gets the caller\u2019s variable itself), it would print 6.',
    right: '5',
    wrong: ['6', '1', 'An error'],
  },
  {
    id: 'mem-cache-locality',
    topic: 'memory-machine',
    question: 'Why does looping over an array usually beat a linked list of equal length?',
    answer:
      'Array items sit next to each other in memory, so one fetch brings several into the CPU cache (a small, fast memory beside the processor) at once.\nA linked list\u2019s nodes can be scattered, so many steps wait on slower main memory.\nBoth loops are O(n); only the constant factor differs.',
    right: 'Neighbouring items reach the CPU cache together',
    wrong: [
      'Array loops are O(1); list loops are O(n)',
      'Arrays always live on the faster stack',
      'The compiler splits array loops over several cores',
    ],
  },
  {
    id: 'mem-virtual-memory',
    topic: 'memory-machine',
    question: 'What does virtual memory give each process?',
    answer:
      'Each process gets its own address space (the range of addresses it can use), which the operating system maps onto physical memory in fixed-size pages, often 4 KB.\nSo processes cannot touch each other\u2019s memory, and pages not in use can be moved out to disk.',
    right: 'Its own address space, mapped onto physical memory in pages',
    wrong: [
      'Extra RAM, created by compressing the data it holds',
      'A single address space that all processes on the machine share',
      'Direct access to physical addresses, for speed',
    ],
  },
  {
    id: 'mem-tlb',
    topic: 'memory-machine',
    question: 'What does the TLB (translation lookaside buffer) cache?',
    answer:
      'Recent translations from virtual page numbers to physical ones, held in a small, fast cache inside the processor.\nA hit skips the page table walk: the extra memory reads needed to look the translation up in the page tables.\nCaching data and instructions is the job of the ordinary CPU caches.',
    right: 'Recent virtual-to-physical page translations',
    wrong: [
      'Recently used blocks of data from main memory',
      'Recently run machine instructions',
      'Recent lookups of domain names to IP addresses',
    ],
  },
  {
    id: 'mem-tf-floating-point-exact',
    topic: 'memory-machine',
    question: 'True or false: With 64-bit floating-point numbers, 0.1 + 0.2 == 0.3 evaluates to true.',
    answer:
      'False.\n0.1, 0.2 and 0.3 have no exact binary form, so only close approximations are stored; with 64-bit floats the sum comes out as 0.30000000000000004.\nCompare floats with a small tolerance, such as abs(a − b) < 1e-9.',
    right: 'False',
    wrong: ['True'],
  },
  {
    id: 'mem-integer-overflow',
    topic: 'memory-machine',
    question: 'What is integer overflow?',
    answer:
      'A result too large for the type\u2019s fixed number of bits, so the stored value is wrong.\nIn many languages it wraps round: adding 1 to the largest 32-bit signed integer, 2,147,483,647, gives −2,147,483,648.\nA classic case: (low + high) / 2 in a binary search over a huge array.',
    right: 'A result too large for the type\u2019s fixed number of bits',
    wrong: [
      'Dividing an integer by zero, which has no result',
      'Storing a decimal in an integer, which drops the fraction',
      'A program using more memory than the machine has',
    ],
  },
  {
    id: 'mem-bit-clear-lowest',
    topic: 'memory-machine',
    question: 'What does x & (x - 1) do, where & is bitwise AND?',
    answer:
      'It clears the lowest set bit of x, the rightmost 1.\nExample: 12 is 1100 and 11 is 1011; 1100 & 1011 = 1000, which is 8. Bitwise AND keeps a 1 only where both numbers have one.\nSo for x > 0, x & (x - 1) is 0 exactly when x is a power of two.',
    right: 'Clears the lowest set bit of x',
    wrong: [
      'Doubles x by shifting its bits left',
      'Tests whether x is an odd number',
      'Flips each of the bits of x',
    ],
  },
];
