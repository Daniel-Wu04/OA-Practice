import type { Card } from '@lp/shared';

export const softwareEngineering: Card[] = [
  {
    id: 'swe-unit-vs-integration',
    topic: 'software-engineering',
    question: 'How does a unit test differ from an integration test?',
    answer:
      'A unit test checks one small piece, such as a function, in isolation, with its dependencies swapped for fakes (simple stand-ins).\nAn integration test checks that several pieces, such as the code and a real database, work together.',
    right: 'Unit: one piece alone; integration: pieces working together',
    wrong: [
      'Unit: pieces working together; integration: one piece alone',
      'Unit: written by developers; integration: written by testers',
      'Unit: tests the screens; integration: tests the database',
    ],
  },
  {
    id: 'swe-compiled-vs-interpreted',
    topic: 'software-engineering',
    question: 'How does a compiler differ from an interpreter?',
    answer:
      'A compiler translates the whole program to machine code, or to bytecode (compact instructions for a virtual machine), before it runs; an interpreter executes the source step by step as it runs.\nMany languages mix the two: compile to bytecode first, then interpret or compile that while running.',
    right: 'A compiler translates before running; an interpreter, while running',
    wrong: [
      'A compiler translates while running; an interpreter, before running',
      'A compiler finds bugs; an interpreter fixes them',
      'A compiler is for servers; an interpreter is for browsers',
    ],
  },
  {
    id: 'swe-static-vs-dynamic-typing',
    topic: 'software-engineering',
    question: 'What is the difference between static and dynamic typing?',
    answer:
      'Static typing checks types before the program runs (at compile time); dynamic typing checks them while it runs.\nStatic types can still be inferred (worked out by the compiler without being written), and neither is about whether a value can change.',
    right: 'Static checks types before running; dynamic, while running',
    wrong: [
      'Static checks types while running; dynamic, before running',
      'Static: values cannot change; dynamic: values can change',
      'Static: types must be written out; dynamic: they are inferred',
    ],
  },
  {
    id: 'swe-tf-static-typing-errors',
    topic: 'software-engineering',
    question: 'True or false: A statically typed language can report a type error before the program runs.',
    answer:
      'True.\nIts compiler or type checker checks types before anything runs, so passing text where a number is expected is reported straight away.',
    right: 'True',
    wrong: ['False'],
  },
  {
    id: 'swe-short-circuit',
    topic: 'software-engineering',
    question: 'What does this print?',
    code: `x = 0
if x != 0 and 10 / x > 1:
    print "yes"
else:
    print "no"`,
    answer:
      'It prints no, with no error.\nThe and operator stops at the first false operand (short-circuit evaluation): x != 0 is false, so 10 / x never runs.\nPutting the guard first is the standard way to avoid dividing by zero.',
    right: 'no',
    wrong: ['yes', 'A divide-by-zero error', 'Nothing'],
  },
  {
    id: 'swe-integer-division',
    topic: 'software-engineering',
    question: 'With integer division, what are 7 / 2 and 7 mod 2?',
    answer:
      '3 and 1.\nInteger division drops the remainder: 7 / 2 is 3 remainder 1, and mod (the remainder operator, % in many languages) gives that 1.\nWith negative numbers languages differ: −7 / 2 is −3 in some and −4 in others.',
    right: '3 and 1',
    wrong: ['3.5 and 1', '4 and 1', '3 and 2'],
  },
  {
    id: 'swe-loop-count',
    topic: 'software-engineering',
    question: 'This loop runs while i <= n. How many times does its body run?',
    code: `for i from 0 to n:
    print i`,
    answer:
      'n + 1.\nThe variable i takes every value from 0 to n with both ends included: 0, 1, …, n.\nA loop that runs while i < n would run n times; mixing the two up is the classic off-by-one error.',
    right: 'n + 1',
    wrong: ['n', 'n − 1', 'n + 2'],
  },
  {
    id: 'swe-git-merge-vs-rebase',
    topic: 'software-engineering',
    question: 'In Git, how does merge differ from rebase?',
    answer:
      'Merge joins two branches with a merge commit and keeps both histories as they were.\nRebase replays your commits one by one on top of the other branch, giving a straight history with new commit ids.\nNeither deletes a branch, and both work offline.',
    right: 'Merge adds a merge commit; rebase replays commits on top',
    wrong: [
      'Rebase adds a merge commit; merge replays commits on top',
      'Merge deletes the other branch; rebase keeps it',
      'Merge works offline; rebase needs the remote server',
    ],
  },
  {
    id: 'swe-sql-inner-vs-left-join',
    topic: 'software-engineering',
    question: 'SQL: how do an inner join and a left join differ?',
    answer:
      'An inner join keeps only rows that match in both tables; a left join also keeps every left-table row with no match, filling the right side with empty values (NULL).\nKeeping every row of both tables is a full outer join; joining a table to itself is a self join.',
    right: 'Inner: only matches; left: also unmatched left rows',
    wrong: [
      'Inner: also unmatched left rows; left: only matches',
      'Inner: every row of both tables; left: only matches',
      'Inner: a table with itself; left: two tables',
    ],
  },
  {
    id: 'swe-sql-primary-key',
    topic: 'software-engineering',
    question: 'What is a table\u2019s primary key?',
    answer:
      'A column (or set of columns) whose value identifies each row uniquely and can never be empty (NULL).\nOther tables point at a row through a foreign key: a column holding that row\u2019s primary key value.',
    right: 'A column whose values are unique and never empty',
    wrong: [
      'A column whose values point to rows in another table',
      'A column whose values are encrypted for security',
      'A column whose values may repeat but are never empty',
    ],
  },
  {
    id: 'swe-tf-unit-test-database',
    topic: 'software-engineering',
    question: 'True or false: A good unit test needs a live database or network connection to run.',
    answer:
      'False.\nA unit test checks one piece in isolation and should be fast and repeatable, so a database or network call is replaced by a fake (a stand-in that returns fixed answers).\nTests that use the real thing are integration tests.',
    right: 'False',
    wrong: ['True'],
  },
];
