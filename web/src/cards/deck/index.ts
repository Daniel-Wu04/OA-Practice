import { CARD_TOPICS, type Card } from '@lp/shared';
import { arraysStrings } from './arraysStrings';
import { bigO } from './bigO';
import { concurrency } from './concurrency';
import { designPatterns } from './designPatterns';
import { designPrinciples } from './designPrinciples';
import { graphs } from './graphs';
import { hashTables } from './hashTables';
import { listsStacksQueues } from './listsStacksQueues';
import { memoryMachine } from './memoryMachine';
import { networking } from './networking';
import { oodProblems } from './oodProblems';
import { oopBasics } from './oopBasics';
import { patterns } from './patterns';
import { sdBuildingBlocks } from './sdBuildingBlocks';
import { sdData } from './sdData';
import { sdScaling } from './sdScaling';
import { sdScenarios } from './sdScenarios';
import { searching } from './searching';
import { softwareEngineering } from './softwareEngineering';
import { sorting } from './sorting';
import { tfDsa } from './tfDsa';
import { tfOod } from './tfOod';
import { tfSd } from './tfSd';
import { treesHeaps } from './treesHeaps';

/** One file per topic, then the true/false files, whose cards belong to topics the files above also fill. */
const FILES: readonly Card[][] = [
  bigO,
  arraysStrings,
  listsStacksQueues,
  hashTables,
  treesHeaps,
  graphs,
  sorting,
  searching,
  patterns,
  oopBasics,
  designPrinciples,
  designPatterns,
  oodProblems,
  concurrency,
  memoryMachine,
  networking,
  softwareEngineering,
  sdBuildingBlocks,
  sdData,
  sdScaling,
  sdScenarios,
  tfDsa,
  tfOod,
  tfSd,
];

const TOPIC_ORDER = new Map<string, number>(CARD_TOPICS.map((topic, index) => [topic.id, index]));

/**
 * The whole deck (PLAN.md D60 to D62), in CARD_TOPICS order; checked by deck.test.ts.
 * The sort is stable, so within a topic a card keeps its place: the topic file's cards first, then its true/false cards.
 */
export const DECK: readonly Card[] = FILES.flat().sort(
  (a, b) => (TOPIC_ORDER.get(a.topic) ?? 0) - (TOPIC_ORDER.get(b.topic) ?? 0),
);
