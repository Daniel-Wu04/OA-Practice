import fs from 'node:fs/promises';
import type {
  ChatMessage,
  CompletionResult,
  JuniorMessageView,
  SendJuniorMessageResponse,
  SessionEvent,
  SessionEventOf,
} from '@lp/shared';
import { extractCodeBlocks, maybeInjectFlaw } from '../junior/flaws';
import { buildJuniorRequest } from '../junior/request';
import { ProviderError } from '../providers/errors';
import { badRequest, conflict, isRecord, PracticeError } from './errors';
import { exclusive, juniorKey } from './inflight';
import { resolveFile, type ResolvedFile } from './paths';
import { loadScenarioById, readTaskText } from './scenario';
import type { PracticeServices } from './services';
import { currentStageId, eventsOf, requireActive, workspaceDir } from './session';

const MAX_TEXT_CHARS = 8_000;
const MAX_CONTEXT_FILES = 10;
/** Runaway guard (PLAN.md → Model usage): prompts per session. */
const MAX_PROMPTS = 60;
const PROVIDER_TIMEOUT_MS = 120_000;

function promptView(event: SessionEventOf<'ai_prompt'>): JuniorMessageView {
  return { messageId: event.messageId, role: 'user', text: event.text, at: event.at, contextFiles: event.contextFiles };
}

function responseView(event: SessionEventOf<'ai_response'>): JuniorMessageView {
  return {
    messageId: event.messageId,
    role: 'assistant',
    text: event.text,
    at: event.at,
    codeBlocks: event.codeBlocks,
    model: event.model,
    usage: event.usage,
  };
}

export async function listJuniorMessages(services: PracticeServices, sessionId: string): Promise<JuniorMessageView[]> {
  const events = await services.store.readEvents(sessionId);
  return events.flatMap((event) => {
    if (event.type === 'ai_prompt') return [promptView(event)];
    if (event.type === 'ai_response') return [responseView(event)];
    return [];
  });
}

function parseMessage(body: unknown): { text: string; contextFiles: string[] } {
  const input = isRecord(body) ? body : {};
  const { text, contextFiles } = input;
  if (typeof text !== 'string' || text.trim() === '') throw badRequest('text must be a non-empty string');
  if (text.length > MAX_TEXT_CHARS) throw badRequest(`text must be at most ${MAX_TEXT_CHARS} characters`);
  if (!Array.isArray(contextFiles) || !contextFiles.every((p) => typeof p === 'string')) {
    throw badRequest('contextFiles must be an array of paths');
  }
  if (contextFiles.length > MAX_CONTEXT_FILES) throw badRequest(`At most ${MAX_CONTEXT_FILES} contextFiles`);
  return { text, contextFiles };
}

/** Earlier answered prompts, in order: the raw question, then the response as the candidate saw it. */
function buildHistory(events: SessionEvent[]): ChatMessage[] {
  const responses = new Map(eventsOf(events, 'ai_response').map((r) => [r.replyTo, r]));
  return eventsOf(events, 'ai_prompt').flatMap((prompt): ChatMessage[] => {
    const response = responses.get(prompt.messageId);
    if (!response) return [];
    return [
      { role: 'user', content: prompt.text },
      { role: 'assistant', content: response.text },
    ];
  });
}

const stripTrailingNewlines = (text: string) => text.replace(/[\r\n]+$/, '');

function uniqueByPath(files: ResolvedFile[]): ResolvedFile[] {
  const seen = new Set<string>();
  return files.filter((file) => {
    if (seen.has(file.rel)) return false;
    seen.add(file.rel);
    return true;
  });
}

/**
 * Logs the prompt, asks the provider, injects a flaw when the session is unreliable, logs the response.
 * Flaw details go only to flaws.json. One message per session at a time.
 */
export function sendJuniorMessage(
  services: PracticeServices,
  sessionId: string,
  body: unknown,
): Promise<SendJuniorMessageResponse> {
  const message = parseMessage(body);
  return exclusive(services, juniorKey(sessionId), 'A message to the assistant is already in flight', async () => {
    const { store } = services;
    const summary = await requireActive(services, sessionId);
    const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
    const { manifest } = scenario;
    const workspace = workspaceDir(services, sessionId);
    const files: ResolvedFile[] = [];
    for (const p of message.contextFiles) files.push(await resolveFile(workspace, p));

    const events = await store.readEvents(sessionId);
    const stage = manifest.stages.find((s) => s.id === currentStageId(events, manifest));
    if (stage && !stage.aiAllowed) throw conflict(`The assistant is not available in stage "${stage.title}"`);
    const prompts = eventsOf(events, 'ai_prompt');
    if (prompts.length >= MAX_PROMPTS) {
      throw new PracticeError(429, `Message limit reached (${MAX_PROMPTS} per session)`);
    }

    const n = prompts.length + 1;
    const contextFiles = await Promise.all(
      uniqueByPath(files).map(async (f) => ({
        path: f.rel,
        content: stripTrailingNewlines(await fs.readFile(f.abs, 'utf8')),
      })),
    );
    const request = buildJuniorRequest({
      profile: manifest.profile,
      model: summary.settings.juniorModel,
      taskText: stripTrailingNewlines(await readTaskText(scenario)),
      contextFiles,
      history: buildHistory(events),
      userText: message.text,
    });

    const prompt = (await store.appendServer(
      sessionId,
      { type: 'ai_prompt', messageId: `u${n}`, text: message.text, contextFiles: contextFiles.map((f) => f.path) },
      services.now(),
    )) as SessionEventOf<'ai_prompt'>;

    let result: CompletionResult;
    try {
      result = await services.provider.complete(request, AbortSignal.timeout(PROVIDER_TIMEOUT_MS));
    } catch (err) {
      // The prompt stays logged; no response is made up.
      const status = err instanceof ProviderError ? err.status : 502;
      throw new PracticeError(status, `The assistant could not answer: ${(err as Error).message}`);
    }

    const responseId = `a${n}`;
    const { settings } = summary;
    const shown = settings.unreliable
      ? maybeInjectFlaw(result.text, {
          rate: settings.flawRate,
          rng: services.rng,
          responseMessageId: responseId,
          flawId: `f-${(await store.readFlaws(sessionId)).length + 1}`,
        })
      : { text: result.text, codeBlocks: extractCodeBlocks(result.text), flaw: null };

    const response = (await store.appendServer(
      sessionId,
      {
        type: 'ai_response',
        messageId: responseId,
        replyTo: prompt.messageId,
        text: shown.text,
        codeBlocks: shown.codeBlocks,
        model: result.model,
        usage: result.usage,
        latencyMs: result.latencyMs,
      },
      services.now(),
    )) as SessionEventOf<'ai_response'>;
    if (shown.flaw) await store.appendFlaw(sessionId, shown.flaw);

    return { prompt: promptView(prompt), response: responseView(response) };
  });
}
