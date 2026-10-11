import {
  HINT_LEVEL_LABELS,
  type BugTopicId,
  type CompletionRequest,
  type ComputedMetrics,
  type ExplainBlock,
  type FlawOutcomeRecord,
  type HintView,
  type InjectedFlaw,
  type OutcomeScore,
  type ProfileId,
  type SessionEvent,
} from '@lp/shared';
import { makeUnifiedDiff } from './diff';
import { clock, renderEventLog } from './eventLog';
import { loadGraderSystemPrompt, loadRubric } from './prompts';

/** Practice sessions only (D44, D55): the help the candidate chose to use. `t` is ms since session start. */
export interface HelpUsed {
  /** Every `hints.json` bug in file order, with each opened level and when; null when the scenario has no hints. */
  bugs: { number: number; topic: BugTopicId; opened: { level: HintView['level']; t: number }[] }[] | null;
  /** Every in-session coach question, by time. */
  coachQuestions: { seq: number; t: number; messageId: string; text: string }[];
}

export interface GraderInput {
  model: string;
  profile: ProfileId;
  taskText: string;
  /** The scenario author's notes.md. */
  plantedBugs: string;
  outcome: OutcomeScore;
  metrics: ComputedMetrics;
  flaws: InjectedFlaw[];
  flawOutcomes: FlawOutcomeRecord[];
  events: SessionEvent[];
  starterFiles: Record<string, string>;
  finalFiles: Record<string, string>;
  referenceFiles: Record<string, string>;
  /** Blocks the candidate answered; empty when the explain check was not submitted. */
  explain: { block: ExplainBlock; answer: string }[];
  /** Practice sessions only: adds `<help_used>` after `<log>`. Absent for Test, whose request is unchanged. */
  help?: HelpUsed;
}

// Adaptive thinking draws from the same budget as the JSON report.
const MAX_TOKENS = 16000;

function section(tag: string, body: string): string {
  return `<${tag}>\n${body}\n</${tag}>`;
}

function flawLines(input: GraderInput): string {
  if (input.flaws.length === 0) return 'none';
  return input.flaws
    .map((flaw) => {
      const outcome = input.flawOutcomes.find((record) => record.flawId === flaw.id)?.outcome ?? 'unknown';
      return `${flaw.id} (${flaw.responseMessageId} block ${flaw.blockIndex}, ${flaw.operator}): ${flaw.description} → ${outcome}`;
    })
    .join('\n');
}

/** A fence one backtick longer than any run inside the code, so the code cannot close it early. */
function fence(code: string): string {
  const longestRun = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = '`'.repeat(Math.max(3, longestRun + 1));
  return `${ticks}\n${code}\n${ticks}`;
}

/** The explain-check answers: code blocks with their answer, probes as Question/Answer; `not submitted` when empty. */
export function explainLines(input: Pick<GraderInput, 'explain'>): string {
  if (input.explain.length === 0) return 'not submitted';
  return input.explain
    .map(({ block, answer }) =>
      block.question !== undefined
        ? [block.blockId, `Question: ${block.question}`, `Answer: ${answer}`].join('\n')
        : [`${block.blockId} ${block.path}:${block.startLine}-${block.endLine}`, fence(block.code), `Answer: ${answer}`].join('\n'),
    )
    .join('\n\n');
}

const HELP_INTRO = 'Practice mode: help the candidate chose to use. Grade as usual; name it in the summary.';
/** Characters of one coach question shown in `<help_used>`. */
const QUESTION_MAX = 300;

/** One coach question on one line: newline runs become a single space, cut at QUESTION_MAX with `…`. */
function questionText(text: string): string {
  const flat = text.trim().replace(/\s*[\r\n]+\s*/g, ' ');
  return flat.length > QUESTION_MAX ? `${flat.slice(0, QUESTION_MAX)}…` : flat;
}

/** `<help_used>`: the bugs with the hint levels opened and when, then the coach questions. */
function helpUsedLines(help: HelpUsed): string {
  const bugs =
    help.bugs === null
      ? ['Bugs: this scenario has no hints.']
      : help.bugs.map(({ number, topic, opened }) => {
          const levels = opened.map(({ level, t }) => `${HINT_LEVEL_LABELS[level]} at ${clock(t)}`).join(', ');
          return `Bug ${number} (${topic}): ${levels === '' ? 'no hints opened' : levels}`;
        });
  const questions =
    help.coachQuestions.length === 0
      ? ['Coach questions: none.']
      : [
          `Coach questions (${help.coachQuestions.length}):`,
          ...help.coachQuestions.map((q) => `#${q.seq} ${clock(q.t)} ${q.messageId}: ${questionText(q.text)}`),
        ];
  return [HELP_INTRO, ...bugs, ...questions].join('\n');
}

/** The exact grader request. Section order is fixed; the system prompt defines the JSON the model returns. */
export function buildGraderRequest(input: GraderInput): CompletionRequest {
  const finalDiff = makeUnifiedDiff(input.starterFiles, input.finalFiles);
  const content = [
    section('rubric', loadRubric().trimEnd()),
    section('profile', input.profile),
    section('task', input.taskText.trimEnd()),
    section('planted_bugs', input.plantedBugs.trimEnd()),
    section('outcome', JSON.stringify(input.outcome)),
    section('metrics', JSON.stringify(input.metrics, null, 2)),
    section('flaws', flawLines(input)),
    section('log', renderEventLog(input.events)),
    ...(input.help === undefined ? [] : [section('help_used', helpUsedLines(input.help))]),
    section('final_diff', finalDiff === '' ? 'no changes' : finalDiff.trimEnd()),
    section('reference_diff', makeUnifiedDiff(input.starterFiles, input.referenceFiles).trimEnd()),
    section('explain_check', explainLines(input)),
  ].join('\n\n');

  return {
    purpose: 'grader',
    model: input.model,
    system: loadGraderSystemPrompt(),
    messages: [{ role: 'user', content }],
    cache: 'none', // one call per session: a cache write would only cost the premium
    maxTokens: MAX_TOKENS,
  };
}
