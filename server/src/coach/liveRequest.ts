import {
  HINT_LEVEL_LABELS,
  type ChatMessage,
  type CompletionRequest,
  type HintView,
  type LearnStateResponse,
  type ScenarioBugView,
  type SessionEvent,
} from '@lp/shared';
import { makeUnifiedDiff, renderEventLog } from '../grader/judge';
import { sortEvents } from '../grader/metrics/sessionEvents';
import { buildTaskContext, type JuniorRequestInput } from '../junior/request';
import { loadCoachLiveSystemPrompt } from './prompts';

/**
 * Everything the in-session coach (Learn and Practice modes, D35, D43) sees, plus the conversation so far. The
 * boundary is by construction: there is no field for notes.md, the reference, hidden tests, unopened hint
 * levels or flaw details beyond the opened planted-bug levels. In Practice, `learn` is the Practice view: no
 * playbook, no planted bugs, and no bug topic or status (D53).
 */
export interface LiveCoachRequestInput {
  model: string;
  /** The session's mode: Practice gets no `<playbook>` section (D56). */
  mode: 'learn' | 'practice';
  /** The task file, trailing newlines stripped (as the junior gets it). */
  taskText: string;
  /** The current stage; sent only when the scenario has more than one. */
  stage?: JuniorRequestInput['stage'];
  /** The live learn state: only opened hint levels are in it. */
  learn: LearnStateResponse;
  events: SessionEvent[];
  starterFiles: Record<string, string>;
  /** The workspace now. */
  workspaceFiles: Record<string, string>;
  /** Earlier answered coach turns, in order: question, answer, question, answer… */
  history: ChatMessage[];
  question: string;
}

const MAX_TOKENS = 4096;
/** Total characters of opened-file content sent with one question. */
export const OPEN_FILES_MAX_CHARS = 60_000;

function section(tag: string, body: string): string {
  return `<${tag}>\n${body}\n</${tag}>`;
}

/** The `<mode>` section body, as the live coach prompt names the modes. */
const MODE_LABELS: Record<LiveCoachRequestInput['mode'], string> = { learn: 'Learn', practice: 'Practice' };

const stripTrailingNewlines = (text: string) => text.replace(/[\r\n]+$/, '');

function playbookLines(learn: LearnStateResponse): string {
  return learn.playbook.map((step) => `[${step.done ? 'x' : ' '}] ${step.title}`).join('\n');
}

/** Planted-bug hint levels, named for the coach (the third shows the original line, i.e. the fix). */
const PLANTED_HINT_LEVEL_LABELS: Record<HintView['level'], string> = { 1: 'Kind of bug', 2: 'Which line', 3: 'Original line' };

/**
 * One bug in `<hints_opened>`: a header naming what is open and what comes next, then one indented line per
 * opened hint. "Next" is the level after the highest opened one, whatever the array order.
 */
function bugHintLines(title: string, hints: HintView[], labels: Record<HintView['level'], string>): string[] {
  const levels = hints.map((hint) => hint.level).sort((a, b) => a - b);
  const highest = levels.at(-1) ?? 0;
  const ladder =
    highest === 0
      ? `no hints opened; next: ${labels[1]}`
      : highest >= 3
        ? 'all levels open (the fix is open)'
        : `opened: ${levels.map((level) => labels[level]).join(', ')}; next: ${labels[(highest + 1) as HintView['level']]}`;
  return [`${title} — ${ladder}`, ...hints.map((hint) => `  ${labels[hint.level]}: ${hint.text}`)];
}

/** "Bug 2 (types-coercion)"; just "Bug 2" when the view carries no topic (an active Practice session, D53). */
function scenarioBugTitle(bug: ScenarioBugView): string {
  return bug.topic === undefined ? `Bug ${bug.number}` : `Bug ${bug.number} (${bug.topic})`;
}

function hintsOpened(learn: LearnStateResponse): string {
  const lines = [
    ...learn.scenarioBugs.flatMap((bug) => bugHintLines(scenarioBugTitle(bug), bug.hints, HINT_LEVEL_LABELS)),
    ...learn.plantedBugs.flatMap((bug) =>
      bugHintLines(`Planted bug in answer ${bug.messageId} block ${bug.blockIndex}`, bug.hints, PLANTED_HINT_LEVEL_LABELS),
    ),
  ];
  return lines.length === 0 ? 'none' : lines.join('\n');
}

/**
 * Every workspace file the candidate opened (`file_open`), in first-open order, with its current content.
 * Only paths that exist in the workspace listing are sent, so a logged path can never reach outside it.
 * Contents total at most OPEN_FILES_MAX_CHARS: the file that crosses the cap is cut, and the rest are left out.
 */
export function openFilesSection(events: readonly SessionEvent[], workspaceFiles: Record<string, string>): string {
  const order: string[] = [];
  for (const event of sortEvents(events)) {
    if (event.type !== 'file_open' || order.includes(event.path)) continue;
    if (Object.hasOwn(workspaceFiles, event.path)) order.push(event.path);
  }
  if (order.length === 0) return 'none';

  let room = OPEN_FILES_MAX_CHARS;
  const blocks: string[] = [];
  for (const [i, path] of order.entries()) {
    const content = stripTrailingNewlines(workspaceFiles[path] ?? '');
    if (content.length <= room) {
      blocks.push(`<file path="${path}">\n${content}\n</file>`);
      room -= content.length;
      continue;
    }
    const left = order.length - i - 1;
    const note = `[truncated: opened files are capped at ${OPEN_FILES_MAX_CHARS} characters${
      left > 0 ? `; ${left} more opened file${left === 1 ? '' : 's'} left out` : ''
    }]`;
    blocks.push(`<file path="${path}" truncated="true">\n${content.slice(0, room)}\n…${note}\n</file>`);
    break;
  }
  return blocks.join('\n\n');
}

/**
 * The in-session coach request (Learn and Practice modes, while the session is active). The task and stage go
 * in `systemContext` exactly as the junior gets them, so `system` caching reuses them across questions; the
 * live material changes with every question, so it goes in the last message, before the question.
 * Sections: mode, playbook (Learn only), hints_opened, log, changed_files, open_files.
 */
export function buildLiveCoachRequest(input: LiveCoachRequestInput): CompletionRequest {
  const diff = makeUnifiedDiff(input.starterFiles, input.workspaceFiles);
  const content = [
    section('mode', MODE_LABELS[input.mode]),
    ...(input.mode === 'learn' ? [section('playbook', playbookLines(input.learn))] : []),
    section('hints_opened', hintsOpened(input.learn)),
    section('log', renderEventLog(input.events)),
    section('changed_files', diff.trim() === '' ? 'no changes' : diff.trimEnd()),
    section('open_files', openFilesSection(input.events, input.workspaceFiles)),
    input.question,
  ].join('\n\n');

  return {
    purpose: 'coach',
    model: input.model,
    system: loadCoachLiveSystemPrompt(),
    systemContext: buildTaskContext(input.taskText, input.stage),
    messages: [...input.history, { role: 'user', content }],
    cache: 'system',
    maxTokens: MAX_TOKENS,
  };
}
