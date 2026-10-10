import type { ScenarioListItem, ScenarioManifest } from './scenario';
import type { ClientEvent, CodeBlock, SessionEndReason, SessionEvent } from './events';
import type { SessionSettings, SessionSummary } from './session';
import type { TestRunResult } from './testing';
import type { ExplainBlock } from './grader';
import type { TokenUsage } from './provider';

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

// GET /api/sessions/:id
export interface SessionView {
  summary: SessionSummary;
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
}

// POST /api/grader/:sessionId/explain — logs one explain_check event per answer
export interface SubmitExplainRequest {
  answers: { blockId: string; answer: string }[];
}

// POST /api/grader/:sessionId/grade — M7; until then responds 501
export interface GradeResponse {
  summary: SessionSummary;
}
