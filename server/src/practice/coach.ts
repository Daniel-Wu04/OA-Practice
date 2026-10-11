import type {
  ChatMessage,
  CompletionResult,
  JuniorMessageView,
  ListCoachMessagesResponse,
  SendCoachMessageResponse,
  SessionSummary,
} from '@lp/shared';
import { buildCoachRequest, type CoachRequestInput } from '../coach/request';
import { makeUnifiedDiff } from '../grader/judge';
import { ProviderError } from '../providers/errors';
import { badRequest, conflict, isRecord, PracticeError } from './errors';
import { explainBlocksFor } from './explain';
import { coachKey, exclusive } from './inflight';
import { buildMetricsInput } from './metricsInput';
import { answerKeyFor, revealedFlawsFor } from './reveal';
import { loadScenarioById, readNotes } from './scenario';
import type { PracticeServices } from './services';

const MAX_TEXT_CHARS = 4_000;
/** Runaway guard (PLAN.md D25): coach questions per session. */
const MAX_QUESTIONS = 40;
const PROVIDER_TIMEOUT_MS = 120_000;

/** 404 for an unknown session; 409 while it is active (the coach sees every secret). */
async function requireEnded(services: PracticeServices, sessionId: string): Promise<SessionSummary> {
  const summary = await services.store.readSummary(sessionId);
  if (summary.status === 'active') throw conflict('The coach is available once the session has ended');
  return summary;
}

export async function listCoachMessages(
  services: PracticeServices,
  sessionId: string,
): Promise<ListCoachMessagesResponse> {
  await requireEnded(services, sessionId);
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
    model: services.coachModel,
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

/**
 * Logs the question to coach.jsonl, asks the provider, logs the answer. Never writes events.jsonl.
 * One question per session at a time; 409 while the session is active, 429 after MAX_QUESTIONS.
 */
export function sendCoachMessage(
  services: PracticeServices,
  sessionId: string,
  body: unknown,
): Promise<SendCoachMessageResponse> {
  const question = parseQuestion(body);
  return exclusive(services, coachKey(sessionId), 'A question to the coach is already in flight', async () => {
    const { store } = services;
    const summary = await requireEnded(services, sessionId);
    const messages = await store.readCoachMessages(sessionId);
    const asked = messages.filter((m) => m.role === 'user').length;
    if (asked >= MAX_QUESTIONS) {
      throw new PracticeError(429, `Question limit reached (${MAX_QUESTIONS} per session)`);
    }

    const n = asked + 1;
    const request = buildCoachRequest(await coachInput(services, summary, buildHistory(messages), question));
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
