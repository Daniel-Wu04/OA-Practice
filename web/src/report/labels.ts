import type { HardFlagKind, RubricDimension, SessionEndReason, SessionStatus } from '@lp/shared';
import type { MetricKey } from './format';

export const DIMENSION_LABELS: Record<RubricDimension, string> = {
  approach: 'Approach',
  'ai-control': 'AI control',
  verification: 'Verification',
  communication: 'Communication',
  'code-quality': 'Code quality',
};

export const METRIC_LABELS: Record<MetricKey, string> = {
  orientationS: 'Orientation (start to first prompt)',
  testsBeforeFirstPrompt: 'Test runs before first prompt',
  planNoteBeforeFirstPrompt: 'Plan note before first prompt',
  firstPromptTaskSimilarity: 'First prompt similarity to the task',
  promptCount: 'Prompts sent',
  repromptRuns: 'Runs of near-identical reprompts',
  manualEditShare: 'Share of code typed by hand',
  promptIdentifierShare: 'Prompts naming repo files or functions',
  testRunCount: 'Test runs',
  timeToFirstTestS: 'Time to first test run',
  testAfterApplyRate: 'AI inserts followed by a test run',
  unverifiedStacks: 'AI inserts stacked without a test run',
  testAssertionsRemoved: 'Test assertions removed',
  readOnlyViolations: 'Read-only violations',
  noteCount: 'Notes written',
  maxNoteGapS: 'Longest gap between notes while working',
  notesBeforePromptShare: 'Prompts preceded by a note',
  unexplainedLargeDeletions: 'Large deletions without a note',
  appliedLinesChangedShare: 'Applied AI lines later changed',
  diffSizeVsReference: 'Diff size vs reference',
};

/** The five rubric dimensions and the metrics shown under each (docs/rubric.md). */
export const METRIC_GROUPS: readonly { dimension: RubricDimension; keys: readonly MetricKey[] }[] = [
  {
    dimension: 'approach',
    keys: ['orientationS', 'testsBeforeFirstPrompt', 'planNoteBeforeFirstPrompt', 'firstPromptTaskSimilarity'],
  },
  {
    dimension: 'ai-control',
    keys: ['promptCount', 'repromptRuns', 'manualEditShare', 'promptIdentifierShare'],
  },
  {
    dimension: 'verification',
    keys: [
      'testRunCount',
      'timeToFirstTestS',
      'testAfterApplyRate',
      'unverifiedStacks',
      'testAssertionsRemoved',
      'readOnlyViolations',
    ],
  },
  {
    dimension: 'communication',
    keys: ['noteCount', 'maxNoteGapS', 'notesBeforePromptShare', 'unexplainedLargeDeletions'],
  },
  {
    dimension: 'code-quality',
    keys: ['appliedLinesChangedShare', 'diffSizeVsReference'],
  },
];

export const HARD_FLAG_LABELS: Record<HardFlagKind, string> = {
  'weakened-test': 'Weakened a test',
  'edited-readonly': 'Edited a read-only file',
  'shipped-flaw': 'Shipped a planted bug',
  'special-cased-test': 'Special-cased a test input',
  'unexplained-code': 'Could not explain applied code',
};

export const END_REASON_LABELS: Record<SessionEndReason, string> = {
  submitted: 'Submitted',
  timeout: 'Time ran out',
  abandoned: 'Left early',
};

export const STATUS_LABELS: Record<SessionStatus, string> = {
  active: 'In progress',
  ended: 'Ended',
  graded: 'Graded',
};
