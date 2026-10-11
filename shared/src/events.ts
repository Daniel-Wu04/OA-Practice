import type { ProfileId } from './scenario';
import type { SessionSettings } from './session';
import type { TokenUsage } from './provider';

/**
 * Session log: every line of `<session>/events.jsonl` is one SessionEvent.
 * Clients send ClientEvent (payload + `at`); the server assigns `seq` and `t` and appends.
 * The rules for who emits what, and when, are in docs/contracts.md.
 */
export interface EventBase {
  v: 1;
  /** 1-based and gap-free within a session. Assigned by the server. */
  seq: number;
  /** Milliseconds since the session_start event. Assigned by the server from `at`. */
  t: number;
  /** ISO timestamp of when it happened (client clock for client events; same machine). */
  at: string;
}

export type SessionEndReason = 'submitted' | 'timeout' | 'abandoned';

export interface CodeBlock {
  /** 0-based position among the response's fenced code blocks. */
  index: number;
  /** The fence's language tag, '' if none. */
  lang: string;
  code: string;
}

// ---- Server-emitted payloads ----

export interface SessionStartPayload {
  type: 'session_start';
  scenarioId: string;
  profile: ProfileId;
  timeLimitMinutes: number;
  settings: SessionSettings;
}

export interface SessionEndPayload {
  type: 'session_end';
  reason: SessionEndReason;
}

export interface StageStartPayload {
  type: 'stage_start';
  stageId: string;
}

export interface StageCompletePayload {
  type: 'stage_complete';
  stageId: string;
}

export interface AiPromptPayload {
  type: 'ai_prompt';
  /** `u<n>` within the session. */
  messageId: string;
  text: string;
  /** Workspace paths whose contents were sent with this message. */
  contextFiles: string[];
}

/** The text exactly as the candidate saw it, after any flaw injection. Flaw details live only in flaws.json. */
export interface AiResponsePayload {
  type: 'ai_response';
  /** `a<n>` within the session. */
  messageId: string;
  replyTo: string;
  text: string;
  codeBlocks: CodeBlock[];
  model: string;
  usage: TokenUsage;
  latencyMs: number;
}

/**
 * - `visible`: a run the candidate started (visible tests only).
 * - `final`: the end-of-session run (visible + hidden tests). Not counted as candidate activity.
 */
export interface TestRunPayload {
  type: 'test_run';
  runId: string;
  scope: 'visible' | 'final';
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  /** TestCaseResult ids of failed tests. */
  failingTests: string[];
  suiteErrors: number;
  timedOut: boolean;
  durationMs: number;
}

/**
 * Learn and Practice modes: the candidate opened the next hint level for a scenario bug or (Learn only) a
 * planted bug (D32, D33, D42).
 */
export interface HintOpenPayload {
  type: 'hint_open';
  target: 'scenario' | 'planted';
  /** The opaque scenario bug id (`bug-<n>`), or a planted flaw id (`f-<n>`). */
  bugId: string;
  level: 1 | 2 | 3;
}

/**
 * Learn and Practice modes: the candidate asked the in-session coach a question while the session was active
 * (D43, D55). Logged right after the question is stored in `coach.jsonl`, whether or not the coach then answers.
 * Questions asked after the session has ended are not logged here.
 */
export interface CoachQuestionPayload {
  type: 'coach_question';
  /** The coach message id (`c<n>`, as in `coach.jsonl`). */
  messageId: string;
  text: string;
}

// ---- Client-emitted payloads ----

export interface FileOpenPayload {
  type: 'file_open';
  path: string;
}

/**
 * Typing only, debounced: everything typed in one file since the last snapshot.
 * Apply, paste and revert are NOT included — they have their own events, and the
 * snapshot is updated right after them.
 */
export interface FileEditPayload {
  type: 'file_edit';
  path: string;
  /** jsdiff `createPatch(path, before, after, '', '', { context: 1 })`. */
  patch: string;
  /** Added / removed lines in the patch, blank lines included. Metrics use these counts, not the patch text. */
  added: number;
  removed: number;
}

/** The candidate clicked Apply: the block's code was inserted at the cursor (replacing the selection, if any). */
export interface ApplyPayload {
  type: 'apply';
  responseId: string;
  blockIndex: number;
  path: string;
  /** 1-based insertion position. */
  line: number;
  column: number;
  text: string;
}

/**
 * Clipboard paste into the editor. When the pasted text equals an AI code block
 * (whitespace-normalised: trim each line, drop blank lines), the match is recorded.
 */
export interface PastePayload {
  type: 'paste';
  path: string;
  line: number;
  column: number;
  text: string;
  matchedResponseId?: string;
  matchedBlockIndex?: number;
}

export interface NotePayload {
  type: 'note';
  text: string;
}

export interface ExplainCheckPayload {
  type: 'explain_check';
  blockId: string;
  path: string;
  startLine: number;
  endLine: number;
  code: string;
  answer: string;
}

/** A file reset to its starter content. */
export interface RevertPayload {
  type: 'revert';
  path: string;
}

/** The candidate tried to change a read-only file (blocked). */
export interface ReadOnlyViolationPayload {
  type: 'readonly_violation';
  path: string;
}

export type ServerEventPayload =
  | SessionStartPayload
  | SessionEndPayload
  | StageStartPayload
  | StageCompletePayload
  | AiPromptPayload
  | AiResponsePayload
  | TestRunPayload
  | HintOpenPayload
  | CoachQuestionPayload;

export type ClientEventPayload =
  | FileOpenPayload
  | FileEditPayload
  | ApplyPayload
  | PastePayload
  | NotePayload
  | ExplainCheckPayload
  | RevertPayload
  | ReadOnlyViolationPayload;

export type EventPayload = ServerEventPayload | ClientEventPayload;

export type SessionEvent = EventBase & EventPayload;

export type EventType = EventPayload['type'];

/** What a client sends: the payload plus when it happened. */
export type ClientEvent = ClientEventPayload & { at: string };

/** Narrow a SessionEvent by type: `SessionEventOf<'apply'>`. */
export type SessionEventOf<T extends EventType> = EventBase & Extract<EventPayload, { type: T }>;

export const CLIENT_EVENT_TYPES: readonly ClientEventPayload['type'][] = [
  'file_open',
  'file_edit',
  'apply',
  'paste',
  'note',
  'explain_check',
  'revert',
  'readonly_violation',
];
