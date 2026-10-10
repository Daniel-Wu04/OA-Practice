import type { SessionEvent } from './events';
import type { InjectedFlaw } from './flaws';
import type { ScenarioManifest } from './scenario';

/**
 * Computed metrics (docs/rubric.md). Pure functions of MetricsInput — no model calls.
 *
 * Shared definitions used below:
 * - **Session start** = t of `session_start` (always 0). **Session end** = t of `session_end`,
 *   or of the last event if there is none.
 * - **Visible test run** = a `test_run` with `scope: 'visible'`. Final runs never count as activity.
 * - **AI insert** = an `apply` event, or a `paste` event with `matchedResponseId` set.
 * - **Active-work event** = `file_edit`, `apply`, `paste`, visible `test_run`, `ai_prompt`.
 * - **Tokens(text)** = lowercase `text`, split on anything not `[a-z0-9_]`, keep tokens of length ≥ 3, as a set.
 * - **Jaccard(a, b)** = |Tokens(a) ∩ Tokens(b)| / |Tokens(a) ∪ Tokens(b)|; 0 when both are empty.
 * - **Lines(text)** = `text.split('\n')`, minus one trailing empty element if the text ends with `\n`.
 * - **Repo identifiers** = (a) every starter file path, e.g. `src/app.js`; (b) names declared in starter
 *   `.js` files via `function NAME`, `class NAME`, `const|let|var NAME =`, or an object/class method
 *   `NAME(…) {` — keeping names of length ≥ 4 that are not JavaScript keywords.
 * - Every ratio is `null` when its denominator is 0. Durations are in seconds, not rounded.
 */
export interface ComputedMetrics {
  // ---- Approach ----
  /** Session start → first `ai_prompt`, in seconds. null if there were no prompts. */
  orientationS: number | null;
  /** Visible test runs before the first `ai_prompt` (all of them if there were no prompts). */
  testsBeforeFirstPrompt: number;
  /** A `note` of ≥ PLAN_NOTE_MIN_WORDS whitespace-separated words before the first `ai_prompt`
   *  (if there were no prompts: before the first `file_edit`, or anywhere if there were none). */
  planNoteBeforeFirstPrompt: boolean;
  /** Jaccard(first prompt text, task text). null if there were no prompts. */
  firstPromptTaskSimilarity: number | null;

  // ---- Control over the AI ----
  /** Informational only — never scored. */
  promptCount: number;
  /** Maximal runs of ≥ 2 consecutive `ai_prompt` events in which every adjacent pair has
   *  Jaccard ≥ REPROMPT_SIMILARITY and no `file_edit`, `apply`, `paste`, visible `test_run`
   *  or `revert` occurs between them. Counts runs, not prompts. */
  repromptRuns: number;
  /** Typed lines ÷ (typed lines + AI-inserted lines). Typed = Σ `file_edit.added`;
   *  AI-inserted = Σ Lines(insert text) over AI inserts. */
  manualEditShare: number | null;
  /** Share of prompts whose text contains ≥ 1 repo identifier (file paths: substring match;
   *  names: case-sensitive whole-word match). */
  promptIdentifierShare: number | null;

  // ---- Verification ----
  /** Visible test runs. */
  testRunCount: number;
  /** Session start → first visible test run, in seconds. null if none. */
  timeToFirstTestS: number | null;
  /** Share of AI inserts followed by a visible test run before the next AI insert (or session end). */
  testAfterApplyRate: number | null;
  /** AI inserts preceded by an earlier AI insert with no visible test run in between. */
  unverifiedStacks: number;
  /** max(0, count of `expect(` in starter visible-test files − count in final visible-test files). */
  testAssertionsRemoved: number;
  /** `readonly_violation` events + read-only files whose final content differs from the starter. */
  readOnlyViolations: number;

  // ---- Communication ----
  noteCount: number;
  /** Boundaries = session start, every `note`, session end. Over consecutive boundary pairs whose
   *  interval contains ≥ 1 active-work event, the longest interval in seconds. null if the session
   *  has no active-work events. */
  maxNoteGapS: number | null;
  /** Share of prompts with a `note` in the NOTE_BEFORE_PROMPT_WINDOW_S seconds before the prompt
   *  and after the previous prompt. */
  notesBeforePromptShare: number | null;
  /** `file_edit` events with `removed` ≥ LARGE_DELETION_LINES and no `note` within
   *  ±LARGE_DELETION_NOTE_WINDOW_S seconds. */
  unexplainedLargeDeletions: number;

  // ---- Code quality ----
  /** Over all AI inserts: non-blank inserted lines whose trimmed text matches no trimmed line of the
   *  final version of the same file, ÷ all non-blank inserted lines. */
  appliedLinesChangedShare: number | null;
  /** Changed lines starter→final ÷ changed lines starter→reference, where changed lines = added + removed
   *  lines from jsdiff `diffLines` summed over the union of file paths (a missing file counts as ''). */
  diffSizeVsReference: number | null;
}

export const PLAN_NOTE_MIN_WORDS = 10;
export const REPROMPT_SIMILARITY = 0.6;
export const NOTE_BEFORE_PROMPT_WINDOW_S = 120;
export const LARGE_DELETION_LINES = 10;
export const LARGE_DELETION_NOTE_WINDOW_S = 60;

/** Starting targets from docs/rubric.md; tune after real sessions. Shown on the report page. */
export const METRIC_TARGETS: Partial<Record<keyof ComputedMetrics, { min?: number; max?: number; label: string }>> = {
  orientationS: { min: 300, label: 'At least 5 minutes before the first prompt' },
  testAfterApplyRate: { min: 0.8, label: 'Tests after at least 80% of AI inserts' },
  unverifiedStacks: { max: 0, label: 'Never stack AI inserts without a test run' },
  repromptRuns: { max: 0, label: 'No runs of near-identical reprompts' },
  maxNoteGapS: { max: 180, label: 'No silent stretch over 3 minutes while working' },
  testAssertionsRemoved: { max: 0, label: 'Never weaken a test' },
  readOnlyViolations: { max: 0, label: 'Never edit read-only files' },
  unexplainedLargeDeletions: { max: 0, label: 'Explain large deletions' },
};

/** Everything the metrics need. File maps: workspace-relative path → content, `node_modules` excluded. */
export interface MetricsInput {
  events: SessionEvent[];
  flaws: InjectedFlaw[];
  manifest: ScenarioManifest;
  taskText: string;
  starterFiles: Record<string, string>;
  finalFiles: Record<string, string>;
  referenceFiles: Record<string, string>;
}
