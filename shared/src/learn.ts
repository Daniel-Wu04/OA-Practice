import type { BugTopicId } from './topics';

/**
 * Learn mode (PLAN.md D30–D36) and Practice mode (D41–D45, D53): the shared playbook, hint ladders and the
 * learn state the Guide tab (Learn) and the Hints tab (Practice) show. Computed by the server from the session
 * log; the client only renders it.
 */

export type PlaybookStepId =
  | 'open-code'
  | 'run-tests-first'
  | 'plan-note'
  | 'scoped-prompt'
  | 'read-before-apply'
  | 'test-after-apply'
  | 'note-changes'
  | 'caught-planted'
  | 'submit';

/**
 * The playbook (D32), in order. Tick rules (server, from events; each step ticks once and stays ticked,
 * except `caught-planted`, which is judged from the current workspace and unticks if the bug is put back):
 * - open-code: the first `file_open`.
 * - run-tests-first: the first `test_run` with scope `visible`.
 * - plan-note: the first `note`.
 * - scoped-prompt: the first `ai_prompt` with `contextFiles` non-empty or whose text names a workspace file
 *   or identifier (the same rule as the "prompts naming repo files or functions" metric).
 * - read-before-apply: the first `apply` at least 15 s after the `ai_response` it came from.
 * - test-after-apply: the first visible `test_run` after any `apply`.
 * - note-changes: the first `note` after the first `apply` or `file_edit`.
 * - caught-planted: the first time a planted bug is `caught` (see PlantedBugView.status).
 * - submit: `session_end` with reason `submitted`.
 */
export const PLAYBOOK_STEPS: readonly { id: PlaybookStepId; title: string; detail: string }[] = [
  { id: 'open-code', title: 'Open the code', detail: 'Read the task, then open the files it talks about.' },
  { id: 'run-tests-first', title: 'Run the tests first', detail: 'See what fails before you ask the AI anything.' },
  { id: 'plan-note', title: 'Write a plan note', detail: 'Two lines: what you think is wrong, and what you will try.' },
  { id: 'scoped-prompt', title: 'Ask a scoped question', detail: 'Name a file or function, or attach the file.' },
  { id: 'read-before-apply', title: 'Read AI code before applying', detail: 'Take a moment with each answer before you put it in.' },
  { id: 'test-after-apply', title: 'Test after applying', detail: 'Run the tests right after each AI change.' },
  { id: 'note-changes', title: 'Note what you changed', detail: 'One line per change: what, and why.' },
  { id: 'caught-planted', title: 'Catch a planted bug', detail: 'Find the bug the junior slipped in, then fix it.' },
  { id: 'submit', title: 'Submit', detail: 'Submit when the tests pass.' },
];

export interface PlaybookStep {
  id: PlaybookStepId;
  title: string;
  detail: string;
  done: boolean;
  /** seq of the event that ticked it. */
  doneAtSeq?: number;
}

export interface HintView {
  level: 1 | 2 | 3;
  text: string;
  /** Planted bugs, levels 2–3: the 1-based line within the code block to highlight. */
  line?: number;
}

/** The name of each scenario-bug hint level, as the Guide tab shows it and the in-session coach is told. */
export const HINT_LEVEL_LABELS: Record<HintView['level'], string> = {
  1: 'Nudge',
  2: 'Where to look',
  3: 'The fix',
};

/**
 * One scenario bug from `hints.json`, as the candidate may see it. Never carries unopened levels.
 * While a Practice session is active, `topic` and `status` are left out (D53): the Hints tab shows only
 * "Bug 1…N" and the opened levels, and the in-session coach gets the same. They are present in Learn mode
 * and once a Practice session has ended.
 */
export interface ScenarioBugView {
  /** Opaque `bug-<number>`; the authored `hints.json` id never leaves the server (it could name the bug). */
  bugId: string;
  /** 1-based position in `hints.json`, for "Bug 1", "Bug 2" labels. */
  number: number;
  /** Absent while a Practice session is active (D53). */
  topic?: BugTopicId;
  /** The levels opened so far, in order (0–3 entries). */
  hints: HintView[];
  /**
   * - `fixed`: every visible test listed for this bug passed in the latest run (the final run, once ended).
   * - `open`: not yet.
   * - `checked-at-submit`: the bug lists no visible tests, so only the final run can tell (while active).
   * Absent while a Practice session is active (D53): `checked-at-submit` would reveal a bug only hidden tests catch.
   */
  status?: 'open' | 'fixed' | 'checked-at-submit';
}

/** A planted bug in a junior answer, Learn mode only (D33). */
export interface PlantedBugView {
  flawId: string;
  messageId: string;
  blockIndex: number;
  hints: HintView[];
  /**
   * - `pending`: that code block has not been applied or matched-pasted.
   * - `applied`: applied, and the mutated line is still in the workspace.
   * - `caught`: applied, and the mutated line is no longer in the workspace.
   */
  status: 'pending' | 'applied' | 'caught';
}

// GET /api/learn/:sessionId — Learn and Practice sessions (409 for Test); while active or after the end.
// In Practice, `playbook` and `plantedBugs` are always empty (D33, D42), and scenario bugs carry no `topic` or
// `status` while the session is active (D53).
export interface LearnStateResponse {
  playbook: PlaybookStep[];
  scenarioBugs: ScenarioBugView[];
  plantedBugs: PlantedBugView[];
}

// POST /api/learn/:sessionId/hints — opens the next level for one bug.
// 404 unknown bug · 409 a Test session, session not active, all 3 levels already open, or `target: 'planted'`
// in a Practice session (checked before the id lookup, so the answer never says whether a flaw id exists).
export interface OpenHintRequest {
  target: 'scenario' | 'planted';
  /** `ScenarioBugView.bugId` or `PlantedBugView.flawId`. */
  bugId: string;
}
export interface OpenHintResponse {
  hint: HintView;
  state: LearnStateResponse;
}

/** One question the candidate asked the in-session coach while the session was active (a `coach_question` event). */
export interface CoachQuestionView {
  /** The coach message id (`c<n>`, as in `coach.jsonl`). */
  messageId: string;
  text: string;
  /** Milliseconds since session start (the event's `t`). */
  t: number;
}

/**
 * Practice sessions only, once ended (D44): the help the candidate used, for the report. Every scenario bug in
 * `hints.json` order with the levels opened (topic and final-run status present, as the session is over), and
 * every in-session coach question in log order.
 */
export interface PracticeHelpView {
  scenarioBugs: ScenarioBugView[];
  coachQuestions: CoachQuestionView[];
}
