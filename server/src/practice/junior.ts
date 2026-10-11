import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ChatMessage,
  CompletionResult,
  InjectedFlaw,
  JuniorMessageView,
  ScenarioManifest,
  SendJuniorMessageResponse,
  SessionEvent,
  SessionEventOf,
} from '@lp/shared';
import { extractCodeBlocks, maybeInjectFlaw } from '../junior/flaws';
import { buildJuniorRequest } from '../junior/request';
import { ProviderError } from '../providers/errors';
import { listFiles } from '../scenarios';
import { badRequest, conflict, isRecord, PracticeError } from './errors';
import { exclusive, juniorKey } from './inflight';
import { resolveFile, type ResolvedFile } from './paths';
import { loadScenarioById, readTaskText } from './scenario';
import type { PracticeServices } from './services';
import { currentStageId, eventsOf, requireActive, sessionMode, workspaceDir } from './session';

const MAX_TEXT_CHARS = 8_000;
const MAX_CONTEXT_FILES = 10;
/** Runaway guard (PLAN.md → Model usage): prompts per session. */
const MAX_PROMPTS = 60;
const PROVIDER_TIMEOUT_MS = 120_000;
/** Meta profile: an untagged file longer than this many characters is not sent. */
const MAX_AUTO_FILE_CHARS = 40_000;
/** Meta profile: no more untagged files are added once the files sent total this many characters. */
const MAX_AUTO_CONTEXT_CHARS = 200_000;

function promptView(event: SessionEventOf<'ai_prompt'>): JuniorMessageView {
  return { messageId: event.messageId, role: 'user', text: event.text, at: event.at, contextFiles: event.contextFiles };
}

type Planted = NonNullable<JuniorMessageView['planted']>;

/** `planted` is set only in Learn sessions (D33): which block carries the flaw, nothing else about it. */
function responseView(event: SessionEventOf<'ai_response'>, planted?: Planted): JuniorMessageView {
  return {
    messageId: event.messageId,
    role: 'assistant',
    text: event.text,
    at: event.at,
    codeBlocks: event.codeBlocks,
    model: event.model,
    usage: event.usage,
    ...(planted === undefined ? {} : { planted }),
  };
}

const plantedOf = (flaw: InjectedFlaw): Planted => ({ flawId: flaw.id, blockIndex: flaw.blockIndex });

export async function listJuniorMessages(services: PracticeServices, sessionId: string): Promise<JuniorMessageView[]> {
  const summary = await services.store.readSummary(sessionId);
  const events = await services.store.readEvents(sessionId);
  const flaws = sessionMode(summary) === 'learn' ? await services.store.readFlaws(sessionId) : [];
  const plantedBy = new Map(flaws.map((flaw) => [flaw.responseMessageId, plantedOf(flaw)]));
  return events.flatMap((event) => {
    if (event.type === 'ai_prompt') return [promptView(event)];
    if (event.type === 'ai_response') return [responseView(event, plantedBy.get(event.messageId))];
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

interface ContextFile {
  path: string;
  content: string;
}

/**
 * Meta profile: every workspace file the candidate did not tag, in path order. The listing already leaves
 * out node_modules, dotfiles and package-lock.json. Skips data/ and files over MAX_AUTO_FILE_CHARS, and
 * stops once the files sent (tagged ones included) reach MAX_AUTO_CONTEXT_CHARS.
 */
async function untaggedWorkspaceFiles(
  workspace: string,
  manifest: ScenarioManifest,
  tagged: ContextFile[],
): Promise<ContextFile[]> {
  const taggedPaths = new Set(tagged.map((f) => f.path));
  let total = tagged.reduce((sum, f) => sum + f.content.length, 0);
  const extra: ContextFile[] = [];
  for (const entry of await listFiles(workspace, manifest)) {
    if (total >= MAX_AUTO_CONTEXT_CHARS) break;
    if (taggedPaths.has(entry.path) || entry.path.startsWith('data/')) continue;
    const text = await fs.readFile(path.join(workspace, entry.path), 'utf8');
    if (text.length > MAX_AUTO_FILE_CHARS) continue;
    const content = stripTrailingNewlines(text);
    extra.push({ path: entry.path, content });
    total += content.length;
  }
  return extra;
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
    const stageId = currentStageId(events, manifest);
    const stageIndex = manifest.stages.findIndex((s) => s.id === stageId);
    const stage = manifest.stages[stageIndex];
    if (stage && !stage.aiAllowed) throw conflict(`The assistant is not available in stage "${stage.title}"`);
    const prompts = eventsOf(events, 'ai_prompt');
    if (prompts.length >= MAX_PROMPTS) {
      throw new PracticeError(429, `Message limit reached (${MAX_PROMPTS} per session)`);
    }

    const n = prompts.length + 1;
    const tagged = await Promise.all(
      uniqueByPath(files).map(async (f) => ({
        path: f.rel,
        content: stripTrailingNewlines(await fs.readFile(f.abs, 'utf8')),
      })),
    );
    // Meta: the interviewer's assistant sees the whole project, tagged files first.
    const contextFiles =
      manifest.profile === 'meta' ? [...tagged, ...(await untaggedWorkspaceFiles(workspace, manifest, tagged))] : tagged;
    const request = buildJuniorRequest({
      profile: manifest.profile,
      model: summary.settings.juniorModel,
      taskText: stripTrailingNewlines(await readTaskText(scenario)),
      contextFiles,
      stage: stage && { index: stageIndex, total: manifest.stages.length, title: stage.title, description: stage.description },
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
      // A ProviderError message is a fixed, user-safe string; anything else may quote the upstream, so it stays on the server.
      if (err instanceof ProviderError) {
        throw new PracticeError(err.status, `The assistant could not answer: ${err.message}`);
      }
      console.error('Junior provider call failed:', err);
      throw new PracticeError(502, 'The assistant could not answer');
    }

    const responseId = `a${n}`;
    const { settings } = summary;
    const shown = settings.unreliable
      ? maybeInjectFlaw(result.text, {
          rate: settings.flawRate,
          rng: services.rng,
          responseMessageId: responseId,
          flawId: `f-${(await store.readFlaws(sessionId)).length + 1}`,
          knownCode: contextFiles.map((f) => f.content),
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

    const planted = shown.flaw && sessionMode(summary) === 'learn' ? plantedOf(shown.flaw) : undefined;
    return { prompt: promptView(prompt), response: responseView(response, planted) };
  });
}
