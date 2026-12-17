import type {
  AppendEventsRequest,
  AppendEventsResponse,
  CardProgressResponse,
  ClientEvent,
  CreateSessionRequest,
  CreateSessionResponse,
  EndSessionRequest,
  EndSessionResponse,
  FileContentResponse,
  GradeResponse,
  ListCoachMessagesResponse,
  ListJuniorMessagesResponse,
  LearnStateResponse,
  ListScenariosResponse,
  ListSessionsResponse,
  OpenHintRequest,
  OpenHintResponse,
  ReportResponse,
  RoadmapResponse,
  RunTestsResponse,
  SaveCardAnswerRequest,
  SaveCardAnswerResponse,
  SaveFileRequest,
  SaveFileResponse,
  SendCoachMessageRequest,
  SendCoachMessageResponse,
  SendJuniorMessageRequest,
  SendJuniorMessageResponse,
  SessionEndReason,
  SessionView,
  SubmitExplainRequest,
} from '@lp/shared';

/** A non-2xx response. `message` is the server's `error` text when it sent one. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** A readable message for any thrown value. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function serverError(text: string): string | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && typeof (parsed as { error?: unknown }).error === 'string') {
      return (parsed as { error: string }).error;
    }
  } catch {
    // Not JSON: fall back to the status text.
  }
  return null;
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const response = await fetch(url, init);
  const text = await response.text();
  if (!response.ok) {
    const message = serverError(text) ?? (response.statusText || `Request failed (${response.status})`);
    throw new ApiError(response.status, message);
  }
  // Some routes may answer with an empty body (e.g. 204).
  return (text === '' ? undefined : JSON.parse(text)) as T;
}

const enc = encodeURIComponent;
const sessionUrl = (sessionId: string) => `/api/sessions/${enc(sessionId)}`;
const withPath = (url: string, path: string) => `${url}?${new URLSearchParams({ path }).toString()}`;

/** Where client events are posted; also the `sendBeacon` target. */
export function eventsUrl(sessionId: string): string {
  return `${sessionUrl(sessionId)}/events`;
}

export function listScenarios(): Promise<ListScenariosResponse> {
  return request('GET', '/api/scenarios');
}

/** The home page roadmap: one entry per topic with its learning scenarios and learned / practised / tested marks. */
export function getRoadmap(): Promise<RoadmapResponse> {
  return request('GET', '/api/roadmap');
}

export function createSession(body: CreateSessionRequest): Promise<CreateSessionResponse> {
  return request('POST', '/api/sessions', body);
}

export function listSessions(): Promise<ListSessionsResponse> {
  return request('GET', '/api/sessions');
}

export function getSession(sessionId: string): Promise<SessionView> {
  return request('GET', sessionUrl(sessionId));
}

export function getFile(sessionId: string, path: string): Promise<FileContentResponse> {
  return request('GET', withPath(`${sessionUrl(sessionId)}/file`, path));
}

export function getStarterFile(sessionId: string, path: string): Promise<FileContentResponse> {
  return request('GET', withPath(`${sessionUrl(sessionId)}/starter-file`, path));
}

export function saveFile(sessionId: string, path: string, content: string): Promise<SaveFileResponse> {
  const body: SaveFileRequest = { path, content };
  return request('PUT', `${sessionUrl(sessionId)}/file`, body);
}

export function appendEvents(sessionId: string, events: ClientEvent[]): Promise<AppendEventsResponse> {
  const body: AppendEventsRequest = { events };
  return request('POST', eventsUrl(sessionId), body);
}

export function runTests(sessionId: string): Promise<RunTestsResponse> {
  return request('POST', `${sessionUrl(sessionId)}/tests`);
}

export function endSession(sessionId: string, reason: SessionEndReason): Promise<EndSessionResponse> {
  const body: EndSessionRequest = { reason };
  return request('POST', `${sessionUrl(sessionId)}/end`, body);
}

export function listJuniorMessages(sessionId: string): Promise<ListJuniorMessagesResponse> {
  return request('GET', `/api/junior/${enc(sessionId)}/messages`);
}

export function sendJuniorMessage(
  sessionId: string,
  body: SendJuniorMessageRequest,
): Promise<SendJuniorMessageResponse> {
  return request('POST', `/api/junior/${enc(sessionId)}/messages`, body);
}

/** 409 while the session is still active. */
export function listCoachMessages(sessionId: string): Promise<ListCoachMessagesResponse> {
  return request('GET', `/api/coach/${enc(sessionId)}/messages`);
}

/** 409 while active or while another question is in flight, 429 after the question cap, 502/503 on provider problems. */
export function sendCoachMessage(sessionId: string, text: string): Promise<SendCoachMessageResponse> {
  const body: SendCoachMessageRequest = { text };
  return request('POST', `/api/coach/${enc(sessionId)}/messages`, body);
}

export function getReport(sessionId: string): Promise<ReportResponse> {
  return request('GET', `/api/grader/${enc(sessionId)}/report`);
}

/** The contract defines no response body; callers re-fetch the report. */
export async function submitExplain(sessionId: string, answers: SubmitExplainRequest['answers']): Promise<void> {
  const body: SubmitExplainRequest = { answers };
  await request<unknown>('POST', `/api/grader/${enc(sessionId)}/explain`, body);
}

/** Grading calls the model and can take a few minutes; the server answers 409, 501, 502 or 503 on problems. */
export function gradeSession(sessionId: string): Promise<GradeResponse> {
  return request('POST', `/api/grader/${enc(sessionId)}/grade`);
}

/** Learn sessions only: 409 for any other session. */
export function getLearnState(sessionId: string): Promise<LearnStateResponse> {
  return request('GET', `/api/learn/${enc(sessionId)}`);
}

/** Opens the next hint level for one bug. 404 unknown bug; 409 not Learn, not active, or all levels already open. */
export function openHint(sessionId: string, body: OpenHintRequest): Promise<OpenHintResponse> {
  return request('POST', `/api/learn/${enc(sessionId)}/hints`, body);
}

/** The latest mark per card id; a card never answered has no entry. */
export function getCardProgress(): Promise<CardProgressResponse> {
  return request('GET', '/api/cards/progress');
}

/** Saves the answer to one card (400 for a malformed id, mode or correct) and returns the stored mark. */
export function saveCardAnswer(cardId: string, body: SaveCardAnswerRequest): Promise<SaveCardAnswerResponse> {
  return request('PUT', `/api/cards/progress/${enc(cardId)}`, body);
}
