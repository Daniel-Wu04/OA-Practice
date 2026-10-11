import type {
  CompletionRequest,
  ComputedMetrics,
  ExplainBlock,
  FlawOutcomeRecord,
  InjectedFlaw,
  OutcomeScore,
  ProfileId,
  SessionEvent,
} from '@lp/shared';
import { makeUnifiedDiff } from './diff';
import { renderEventLog } from './eventLog';
import { loadGraderSystemPrompt, loadRubric } from './prompts';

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
