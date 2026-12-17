import type { Card } from '@lp/shared';
import { arraysStrings } from './arraysStrings';
import { bigO } from './bigO';
import { graphs } from './graphs';
import { hashTables } from './hashTables';
import { listsStacksQueues } from './listsStacksQueues';
import { patterns } from './patterns';
import { searching } from './searching';
import { sorting } from './sorting';
import { treesHeaps } from './treesHeaps';

/** The whole deck (PLAN.md D60), in CARD_TOPICS order. One file per topic; checked by deck.test.ts. */
export const DECK: readonly Card[] = [
  ...bigO,
  ...arraysStrings,
  ...listsStacksQueues,
  ...hashTables,
  ...treesHeaps,
  ...graphs,
  ...sorting,
  ...searching,
  ...patterns,
];
