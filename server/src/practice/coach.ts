import type {
  ChatMessage,
  CompletionResult,
  JuniorMessageView,
  ListCoachMessagesResponse,
  SendCoachMessageResponse,
  SessionSummary,
} from '@lp/shared';
import { buildLiveCoachRequest, type LiveCoachRequestInput } from '../coach/liveRequest';
import { buildCoachRequest, type CoachRequestInput } from '../coach/request';
import { makeUnifiedDiff } from '../grader/judge';
import { ProviderError } from '../providers/errors';
import { badRequest, conflict, isRecord, PracticeError } from './errors';
import { explainBlocksFor } from './explain';
import { coachKey, exclusive } from './inflight';
import { computeLearnState, readLearnInput } from './learn';
import { buildMetricsInput } from './metricsInput';
import { answerKeyFor, revealedFlawsFor } from './reveal';
import { loadScenarioById, readNotes, readTaskText } from './scenario';
import type { PracticeServices } from './services';
import { currentStageId, sessionMode } from './session';

const MAX_TEXT_CHARS = 4_000;
/** Runaway guard (PLAN.md D25): coach questions per session. */
const MAX_QUESTIONS = 40;
const PROVIDER_TIMEOUT_MS = 120_000;

/** A real provider needs a real model id; the fake one keeps `fake-coach`, as the junior keeps `fake-junior`. */
function coachModelFor(services: PracticeServices): string {
  return services.provider.name === 'fake' ? 'fake-coach' : services.coachModel;
}

/**
 * 404 for an unknown session; 409 while it is active (the post-session coach sees every secret) — except in
 * Learn mode, whose in-session coach (D35) gets only what the candidate has seen.
 */
async function requireCoachAvailable(services: PracticeServices, sessionId: string): Promise<SessionSummary> {
  const summary = await services.store.readSummary(sessionId);
  if (summary.status === 'active' && sessionMode(summary) !== 'learn') {
    throw conflict('The coach is available once the session has ended');
  }
  return summary;
}

export async function listCoachMessages(
  services: PracticeServices,
  sessionId: string,
): Promise<ListCoachMessagesResponse> {
  await requireCoachAvailable(services, sessionId);
  return services.store.readCoachMessages(sessionId);
}

function parseQuestion(body: unknown): string {
  const text = isRecord(body) ? body.text : undefined;
  if (typeof text !== 'string' || text.trim() === '') throw badRequest('text must be a non-empty string');
  if (text.length > MAX_TEXT_CHARS) throw badRequest(`text must be at most ${MAX_TEXT_CHARS} characters`);
  return text;
}

/** Earlier answered questions in order: question `c<n>`, then its answer `k<n>`. Unanswered questions are left out. */
function buildHistory(messages: JuniorMessageView[]): ChatMessage[] {
  const answers = new Map(messages.filter((m) => m.role === 'assistant').map((m) => [m.messageId.slice(1), m]));
  return messages
    .filter((m) => m.role === 'user')
    .flatMap((question): ChatMessage[] => {
      const answer = answers.get(question.messageId.slice(1));
      if (!answer) return [];
      return [
        { role: 'user', content: question.text },
        { role: 'assistant', content: answer.text },
      ];
    });
}

/** The ended session's material, read fresh: scenario, log, files, notes, explain answers and the summary. */
async function coachInput(
  services: PracticeServices,
  summary: SessionSummary,
  history: ChatMessage[],
  question: string,
): Promise<CoachRequestInput> {
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const [input, notes, answers] = await Promise.all([
    buildMetricsInput(services, summary.sessionId, scenario),
    readNotes(scenario),
    services.store.readExplainAnswers(summary.sessionId),
  ]);
  return {
    model: coachModelFor(services),
    taskText: input.taskText,
    stages: scenario.manifest.stages.map(({ title, description }) => ({ title, description })),
    answerKey: answerKeyFor(notes, input),
    finalDiff: makeUnifiedDiff(input.starterFiles, input.finalFiles),
    outcome: summary.outcome,
    metrics: summary.metrics,
    revealedFlaws: revealedFlawsFor(summary, input),
    events: input.events,
    // Unanswered blocks are left out.
    explain: explainBlocksFor(summary.profile, input).flatMap((block) => {
      const answer = answers?.[block.blockId];
      return answer === undefined ? [] : [{ block, answer }];
    }),
    report: summary.report,
    history,
    question,
  };
}

const stripTrailingNewlines = (text: string) => text.replace(/[\r\n]+$/, '');

/**
 * An active Learn session's material, read fresh: the task and current stage, the live learn state (opened
 * hints only), the log and the workspace. Never reads notes.md, the reference, hidden tests or hints.json
 * beyond the opened levels (computeLearnState drops the rest).
 */
async function liveCoachInput(
  services: PracticeServices,
  summary: SessionSummary,
  history: ChatMessage[],
  question: string,
): Promise<LiveCoachRequestInput> {
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const { manifest } = scenario;
  const [learn, taskText] = await Promise.all([
    readLearnInput(services, summary.sessionId, scenario, 'live'),
    readTaskText(scenario),
  ]);
  const stageIndex = manifest.stages.findIndex((s) => s.id === currentStageId(learn.events, manifest));
  const stage = manifest.stages[stageIndex];
  return {
    model: coachModelFor(services),
    taskText: stripTrailingNewlines(taskText),
    stage: stage && { index: stageIndex, total: manifest.stages.length, title: stage.title, description: stage.description },
    learn: computeLearnState(learn),
    events: learn.events,
    starterFiles: learn.starterFiles,
    workspaceFiles: learn.workspaceFiles,
    history,
    question,
  };
}

/**
 * Logs the question to coach.jsonl, asks the provider, logs the answer. Never writes events.jsonl.
 * One question per session at a time; 409 while the session is active (except Learn), 429 after MAX_QUESTIONS.
 * An active Learn session gets the live request; once ended, the post-session one (same history).
 */
export function sendCoachMessage(
  services: PracticeServices,
  sessionId: string,
  body: unknown,
): Promise<SendCoachMessageResponse> {
  const question = parseQuestion(body);
  return exclusive(services, coachKey(sessionId), 'A question to the coach is already in flight', async () => {
    const { store } = services;
    const summary = await requireCoachAvailable(services, sessionId);
    const messages = await store.readCoachMessages(sessionId);
    const asked = messages.filter((m) => m.role === 'user').length;
    if (asked >= MAX_QUESTIONS) {
      throw new PracticeError(429, `Question limit reached (${MAX_QUESTIONS} per session)`);
    }

    const n = asked + 1;
    const history = buildHistory(messages);
    const request =
      summary.status === 'active'
        ? buildLiveCoachRequest(await liveCoachInput(services, summary, history, question))
        : buildCoachRequest(await coachInput(services, summary, history, question));
    const prompt: JuniorMessageView = { messageId: `c${n}`, role: 'user', text: question, at: services.now().toISOString() };
    await store.appendCoachMessage(sessionId, prompt);

    let result: CompletionResult;
    try {
      result = await services.provider.complete(request, AbortSignal.timeout(PROVIDER_TIMEOUT_MS));
    } catch (err) {
      // The question stays logged; no answer is made up.
      // A ProviderError message is a fixed, user-safe string; anything else may quote the upstream, so it stays on the server.
      if (err instanceof ProviderError) {
        throw new PracticeError(err.status, `The coach could not answer: ${err.message}`);
      }
      console.error('Coach provider call failed:', err);
      throw new PracticeError(502, 'The coach could not answer');
    }

    const response: JuniorMessageView = {
      messageId: `k${n}`,
      role: 'assistant',
      text: result.text,
      at: services.now().toISOString(),
      model: result.model,
      usage: result.usage,
    };
    await store.appendCoachMessage(sessionId, response);
    return { prompt, response };
  });
}
