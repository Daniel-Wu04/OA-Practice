import type { ScenarioListItem, ScenarioManifest } from './scenario';
import type { ClientEvent, CodeBlock, SessionEndReason, SessionEvent } from './events';
import type { SessionSettings, SessionSummary } from './session';
import type { TestRunResult } from './testing';
import type { ExplainBlock } from './grader';
import type { TokenUsage } from './provider';
import type { FlawOutcome, MutationOperator } from './flaws';
import type { LearnStateResponse, PracticeHelpView } from './learn';
import type { TopicId } from './topics';

/**
 * HTTP contract between web/ and server/. All bodies are JSON; errors are ApiError with a 4xx/5xx status.
 * The route table, with the owner of each route, is in docs/contracts.md.
 */
export interface ApiError {
  error: string;
}

/** A workspace file as the UI sees it. Paths are workspace-relative with forward slashes. */
export interface FileEntry {
  path: string;
  readOnly: boolean;
  /** Under one of the manifest's visibleTestPaths. */
  isTest: boolean;
}

/** One message in the junior panel, as the candidate sees it (post-injection text; never flaw details). */
export interface JuniorMessageView {
  messageId: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  contextFiles?: string[];
  codeBlocks?: CodeBlock[];
  model?: string;
  /** Tokens this response used (assistant messages only). */
  usage?: TokenUsage;
  /**
   * Learn mode only (D33): the code block that carries a planted bug, so the card can show its badge.
   * Never set in Practice or Test mode.
   */
  planted?: { flawId: string; blockIndex: number };
}

// GET /api/scenarios
export type ListScenariosResponse = ScenarioListItem[];

// POST /api/sessions
export interface CreateSessionRequest {
  scenarioId: string;
  settings?: Partial<SessionSettings>;
}
export interface CreateSessionResponse {
  session: SessionView;
}

// GET /api/sessions — newest first
export type ListSessionsResponse = SessionSummary[];

// GET /api/roadmap — the home page roadmap (PLAN.md D34, D47), one entry per topic in `TOPICS` order.
export interface RoadmapTopic {
  id: TopicId;
  title: string;
  blurb: string;
  /** The D34 roadmap step (0 = the AI-assisted workflow). */
  step: number;
  /** Learning scenarios whose manifest lists this topic, in scenario-list order. Never a practice scenario. */
  learningScenarios: { scenarioId: string; title: string }[];
  /**
   * Lit when at least one session in that mode ended with `endReason: 'submitted'` on a scenario whose manifest
   * lists this topic: learned = Learn, practised = Practice, tested = Test (a summary without a mode is Test).
   * Abandoned and timed-out sessions, active sessions and sessions whose scenario no longer exists never count.
   * Computed on the server, so a practice scenario's topics never reach the client except through a lit mark.
   */
  marks: { learned: boolean; practised: boolean; tested: boolean };
}
export type RoadmapResponse = RoadmapTopic[];

// GET /api/sessions/:id
export interface SessionView {
  summary: SessionSummary;
  /** `topics` is `[]` unless the scenario is a learning one: a practice scenario's topics would hint at its bugs (D47, D53). */
  manifest: ScenarioManifest;
  /** Contents of manifest.taskFile. */
  taskText: string;
  files: FileEntry[];
  currentStageId: string;
  /** Notes so far, from the log (so a reloaded page shows them). */
  notes: { at: string; text: string }[];
}

// GET /api/sessions/:id/file?path=…   → FileContentResponse
// GET /api/sessions/:id/starter-file?path=…   → FileContentResponse (starter version, for "revert file")
export interface FileContentResponse {
  path: string;
  content: string;
  readOnly: boolean;
}

// PUT /api/sessions/:id/file — 403 for read-only paths (the server also logs readonly_violation)
export interface SaveFileRequest {
  path: string;
  content: string;
}
export interface SaveFileResponse {
  ok: true;
}

// POST /api/sessions/:id/events
export interface AppendEventsRequest {
  events: ClientEvent[];
}
export interface AppendEventsResponse {
  accepted: number;
  lastSeq: number;
}

// POST /api/sessions/:id/tests — runs the visible tests, logs a visible test_run
export type RunTestsResponse = TestRunResult;

// POST /api/sessions/:id/end — final run, outcome, metrics, flaw outcomes; logs test_run(final) + session_end
export interface EndSessionRequest {
  reason: SessionEndReason;
}
export interface EndSessionResponse {
  summary: SessionSummary;
  explainBlocks: ExplainBlock[];
}

// GET /api/junior/:sessionId/messages
export type ListJuniorMessagesResponse = JuniorMessageView[];

// POST /api/junior/:sessionId/messages — 409 if the current stage has aiAllowed: false
export interface SendJuniorMessageRequest {
  text: string;
  contextFiles: string[];
}
export interface SendJuniorMessageResponse {
  prompt: JuniorMessageView;
  response: JuniorMessageView;
}

// GET /api/grader/:sessionId/report
export interface ReportResponse {
  summary: SessionSummary;
  explainBlocks: ExplainBlock[];
  /** blockId → answer, once submitted. */
  explainAnswers: Record<string, string> | null;
  /** The full log, for evidence links. Only served once the session has ended. */
  events: SessionEvent[];
  /** True when a real model provider is configured, so the Grade button can be shown. */
  gradingAvailable?: boolean;
  /** Every planted AI bug with a plain-language explanation. Only once the session has ended. */
  revealedFlaws?: RevealedFlaw[];
  /** The scenario's own bugs and fixes. Only once the session has ended; the UI hides it until asked. */
  answerKey?: AnswerKey;
  /** Learn sessions only: the debrief (D36) — final playbook, scenario bugs (status from the final run), planted bugs. */
  learn?: LearnStateResponse;
  /** Practice sessions only (D44): the hints opened per bug and the in-session coach questions. */
  practice?: PracticeHelpView;
}

/** A planted "unreliable junior" bug, revealed after the session. */
export interface RevealedFlaw {
  flawId: string;
  operator: MutationOperator;
  /** The line as it should have been. */
  originalLine: string;
  /** The line the assistant actually showed. */
  mutatedLine: string;
  outcome: FlawOutcome;
  appliedAtSeq?: number;
  /** Two or three plain sentences: what changed, why it breaks things, and what the outcome means. */
  explanation: string;
}

export interface AnswerKey {
  /** The scenario author's notes on each planted scenario bug and its fix (markdown). */
  notes: string;
  /** Unified diff from the starter to the reference solution. */
  referenceDiff: string;
}

// GET /api/coach/:sessionId/messages — 409 while the session is active
export type ListCoachMessagesResponse = JuniorMessageView[];

// POST /api/coach/:sessionId/messages — 409 while active, 429 after the message cap
export interface SendCoachMessageRequest {
  text: string;
}
export interface SendCoachMessageResponse {
  prompt: JuniorMessageView;
  response: JuniorMessageView;
}

// POST /api/grader/:sessionId/explain — logs one explain_check event per answer
export interface SubmitExplainRequest {
  answers: { blockId: string; answer: string }[];
}

// POST /api/grader/:sessionId/grade — M7; until then responds 501
export interface GradeResponse {
  summary: SessionSummary;
}
