import type { ProfileId } from './scenario';
import type { SessionEndReason } from './events';
import type { ComputedMetrics } from './metrics';
import type { FlawOutcomeRecord } from './flaws';
import type { GraderReport } from './grader';

/** File and folder names inside a session directory: `<dataDir>/sessions/<id>/`. */
export const SESSION_LAYOUT = {
  events: 'events.jsonl',
  summary: 'summary.json',
  /** Injected flaws (secret until the session ends). */
  flaws: 'flaws.json',
  /** Answers to the explain check. */
  explain: 'explain.json',
  /** The post-session coach conversation (one JSON message per line). */
  coach: 'coach.jsonl',
  workspace: 'workspace',
} as const;

/**
 * Learn → Practice → Test (PLAN.md D30). Learning scenarios run only in `learn`; practice scenarios in
 * `practice` or `test`. Absent (sessions created before L2) means `test`.
 * - `learn`: no deadline, Guide tab (playbook + hint ladders), planted-bug badge, in-session coach, not graded.
 * - `practice`: a deadline the client counts down to but never ends the session at (D41); Hints tab
 *   (scenario-bug ladders only, D42/D53); in-session coach (D43); graded with the help used listed (D44).
 * - `test`: the deadline ends the session (`timeout`); no hints, coach only after the end; graded.
 */
export type SessionMode = 'learn' | 'practice' | 'test';

export interface SessionSettings {
  /**
   * Absent means `test`. In `learn` the server forces `unreliable: true` and `flawRate: 0.5` (D33). In `practice`
   * and `test` the client's `unreliable` / `flawRate` are kept; the home page sends `unreliable: true` unless the
   * candidate unticks it (D45, D54). The server's own default stays `false`.
   */
  mode?: SessionMode;
  /** Model id for the junior assistant; the default is chosen in M6. */
  juniorModel: string;
  /** "Unreliable junior": inject flaws into some code-bearing responses. */
  unreliable: boolean;
  /** Share (0–1) of code-bearing responses that get a flaw when `unreliable` is on. */
  flawRate: number;
}

export const DEFAULT_SESSION_SETTINGS: SessionSettings = {
  juniorModel: 'fake-junior',
  unreliable: false,
  flawRate: 0.25,
};

export type SessionStatus = 'active' | 'ended' | 'graded';

export type OutcomeScore =
  /** Amazon profile: visible + hidden tests passing in the final run. */
  | { kind: 'tests'; passed: number; total: number }
  /** Meta profile: stages cleared. */
  | { kind: 'stages'; cleared: number; total: number };

/** `summary.json`. Rewritten atomically (write a temp file, then rename). */
export interface SessionSummary {
  v: 1;
  /** `s-YYYYMMDD-HHMMSS-<4 hex>` */
  sessionId: string;
  scenarioId: string;
  scenarioTitle: string;
  profile: ProfileId;
  settings: SessionSettings;
  status: SessionStatus;
  startedAt: string;
  /** startedAt + the scenario's time limit. Absent in Learn mode (no timer). */
  deadlineAt?: string;
  endedAt?: string;
  endReason?: SessionEndReason;
  outcome?: OutcomeScore;
  metrics?: ComputedMetrics;
  /** Only after the session ends. */
  flawOutcomes?: FlawOutcomeRecord[];
  report?: GraderReport;
}
