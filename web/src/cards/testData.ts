// Test-only: a small deck for the component tests, so they never depend on the real deck's wording or size.
import type { Card } from '@lp/shared';

/** Two Sorting cards and two Searching cards; `search-loop` has a code block. Right choice listed first. */
export const FIXTURE_DECK: readonly Card[] = [
  {
    id: 'sort-alpha',
    topic: 'sorting',
    question: 'Alpha question?',
    answer: 'Alpha answer.\nSecond line.',
    right: 'Alpha right',
    wrong: ['Alpha wrong 1', 'Alpha wrong 2', 'Alpha wrong 3'],
  },
  {
    id: 'sort-beta',
    topic: 'sorting',
    question: 'Beta question?',
    answer: 'Beta answer.',
    right: 'Beta right',
    wrong: ['Beta wrong 1', 'Beta wrong 2', 'Beta wrong 3'],
  },
  {
    id: 'search-gamma',
    topic: 'searching',
    question: 'Gamma question?',
    answer: 'Gamma answer.',
    right: 'Gamma right',
    wrong: ['Gamma wrong 1', 'Gamma wrong 2', 'Gamma wrong 3'],
  },
  {
    id: 'search-loop',
    topic: 'searching',
    question: 'What does this loop cost?',
    code: 'for i in range(n):\n    for j in range(n):\n        total += 1',
    answer: 'Loop answer.',
    right: 'Loop right',
    wrong: ['Loop wrong 1', 'Loop wrong 2', 'Loop wrong 3'],
  },
];

/** With this rng `shuffle` keeps the order (each swap picks the item's own index), so a round runs in deck order. */
export const KEEP_ORDER = () => 0.999;
