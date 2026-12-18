import type { Card } from '@lp/shared';
import { arraysStrings } from './arraysStrings';
import { bigO } from './bigO';
import { designPatterns } from './designPatterns';
import { designPrinciples } from './designPrinciples';
import { graphs } from './graphs';
import { hashTables } from './hashTables';
import { listsStacksQueues } from './listsStacksQueues';
import { oodProblems } from './oodProblems';
import { oopBasics } from './oopBasics';
import { patterns } from './patterns';
import { sdBuildingBlocks } from './sdBuildingBlocks';
import { sdData } from './sdData';
import { sdScaling } from './sdScaling';
import { sdScenarios } from './sdScenarios';
import { searching } from './searching';
import { sorting } from './sorting';
import { treesHeaps } from './treesHeaps';

/** The whole deck (PLAN.md D60, D61), in CARD_TOPICS order. One file per topic; checked by deck.test.ts. */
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
  ...oopBasics,
  ...designPrinciples,
  ...designPatterns,
  ...oodProblems,
  ...sdBuildingBlocks,
  ...sdData,
  ...sdScaling,
  ...sdScenarios,
];
