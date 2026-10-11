import type { TestRunResult } from './testing';
import type { ScenarioKind, TopicId } from './topics';

/** Practice profiles. See PLAN.md D2 and research/interview-formats.md. */
export type ProfileId = 'amazon-oa' | 'meta';

/** File and folder names inside a scenario directory: `<dataDir>/scenarios/<id>/`. */
export const SCENARIO_LAYOUT = {
  manifest: 'scenario.json',
  /** The repo the candidate works on, visible tests included. Dependencies are installed here (`npm install`). */
  starter: 'starter',
  /** Extra test files, mirroring paths relative to `starter/`. Copied in only for the final run. */
  hiddenTests: 'hidden-tests',
  /** The fixed repo. Never shown in the UI. */
  reference: 'reference',
  /** The author's list of planted bugs, for the grader. Never shown in the UI. */
  notes: 'notes.md',
  /** Authored hint ladders (D32). Optional for practice scenarios, required for learning ones. Never shown in the UI by L1. */
  hints: 'hints.json',
} as const;

export interface StageSpec {
  id: string;
  title: string;
  /** Markdown shown when the stage starts. Must not reveal the bugs. */
  description: string;
  /** False disables the junior panel for this stage. */
  aiAllowed: boolean;
  /** Test ids (see TestCaseResult.id) that must pass to clear the stage. Meta profile only. */
  gateTests?: string[];
}

/** `scenario.json`. Contains no spoilers, so the whole manifest may be sent to the UI. */
export interface ScenarioManifest {
  schemaVersion: 1;
  /** Kebab-case; equals the folder name. */
  id: string;
  title: string;
  profile: ProfileId;
  /** One spoiler-free line for the scenario list. */
  summary: string;
  timeLimitMinutes: number;
  language: 'javascript';
  testRunner: 'jest';
  /** Task statement inside `starter/`, rendered in the Task panel. Usually `README.md`. */
  taskFile: string;
  /** Paths relative to `starter/` the candidate must not modify. A trailing `/` means a whole directory. */
  readOnlyPaths: string[];
  /** Paths relative to `starter/` that hold the visible tests. A trailing `/` means a whole directory. */
  visibleTestPaths: string[];
  /** Amazon profile: exactly one stage. */
  stages: StageSpec[];
  /** ISO date. */
  createdAt: string;
  /** Who wrote it, e.g. `opus-subagent` or `lead`. */
  author: string;
  /** Always present after parsing; the JSON may omit it (default `'practice'`). */
  kind: ScenarioKind;
  /** Always present after parsing; the JSON may omit it (default `[]`). A learning scenario lists at least one. */
  topics: TopicId[];
}

/** One row of the scenario list. Never includes notes, hidden tests or the reference. */
export interface ScenarioListItem {
  id: string;
  title: string;
  profile: ProfileId;
  summary: string;
  timeLimitMinutes: number;
  stageCount: number;
  kind: ScenarioKind;
  /**
   * Set only when `kind === 'learning'`. On a practice card the topics would hint at the bugs.
   */
  topics?: TopicId[];
  /** False when `scenario.json` is missing or malformed; `problem` says why. */
  valid: boolean;
  problem?: string;
}

export interface ValidationCheck {
  name: string;
  ok: boolean;
  detail: string;
}

/** Result of validating a scenario folder. The check list is defined in docs/contracts.md. */
export interface ValidationReport {
  scenarioId: string;
  ok: boolean;
  checks: ValidationCheck[];
  /** Visible tests run against `starter/`. */
  starterRun?: TestRunResult;
  /** Visible + hidden tests run against `reference/`. */
  referenceRun?: TestRunResult;
}
