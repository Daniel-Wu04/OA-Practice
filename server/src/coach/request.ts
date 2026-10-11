import type {
  AnswerKey,
  ChatMessage,
  CompletionRequest,
  ComputedMetrics,
  ExplainBlock,
  GraderReport,
  OutcomeScore,
  RevealedFlaw,
  SessionEvent,
} from '@lp/shared';
import { explainLines, renderEventLog } from '../grader/judge';
import { loadCoachSystemPrompt } from './prompts';

/** Everything the coach sees about one ended session, plus the conversation so far. */
export interface CoachRequestInput {
  model: string;
  taskText: string;
  /** Every stage of the scenario; sent only when there is more than one. */
  stages: { title: string; description: string }[];
  /** notes.md and the starter → reference diff. */
  answerKey: AnswerKey;
  /** Unified diff from the starter to the candidate's final files. */
  finalDiff: string;
  outcome?: OutcomeScore;
  metrics?: ComputedMetrics;
  revealedFlaws: RevealedFlaw[];
  events: SessionEvent[];
  /** Answered explain-check blocks; empty when the check was not submitted. */
  explain: { block: ExplainBlock; answer: string }[];
  report?: GraderReport;
  /** Earlier answered coach turns, in order: question, answer, question, answer… */
  history: ChatMessage[];
  question: string;
}

const MAX_TOKENS = 4096;

function section(tag: string, body: string): string {
  return `<${tag}>\n${body}\n</${tag}>`;
}

const orNoChanges = (diff: string) => (diff.trim() === '' ? 'no changes' : diff.trimEnd());

function stageLines(stages: CoachRequestInput['stages']): string {
  return stages.map((stage, i) => `Stage ${i + 1}: ${stage.title}\n${stage.description}`).join('\n\n');
}

function flawLines(flaws: RevealedFlaw[]): string {
  if (flaws.length === 0) return 'none';
  return flaws
    .map((flaw) =>
      [
        `${flaw.flawId} ${flaw.operator} (${flaw.outcome}${flaw.appliedAtSeq === undefined ? '' : `, applied at #${flaw.appliedAtSeq}`}): ${flaw.explanation}`,
        `  should be: ${flaw.originalLine.trim()}`,
        `  AI wrote:  ${flaw.mutatedLine.trim()}`,
      ].join('\n'),
    )
    .join('\n');
}

function reportLines(report: GraderReport | undefined): string {
  if (report === undefined) return 'not graded';
  return [
    `Summary: ${report.summary}`,
    ...report.dimensions.map((d) => `${d.dimension}: ${d.score}/4 — ${d.comment}`),
  ].join('\n');
}

/**
 * The exact coach request. The session material is stable across questions, so it all goes in `system`
 * (after coach.md) where prompt caching can reuse it; `messages` holds only the conversation.
 */
export function buildCoachRequest(input: CoachRequestInput): CompletionRequest {
  const sections = [
    section('task', input.taskText.trimEnd()),
    ...(input.stages.length > 1 ? [section('stages', stageLines(input.stages))] : []),
    section('answer_key', input.answerKey.notes.trimEnd()),
    section('reference_diff', orNoChanges(input.answerKey.referenceDiff)),
    section('final_diff', orNoChanges(input.finalDiff)),
    section('outcome', input.outcome === undefined ? 'not recorded' : JSON.stringify(input.outcome)),
    section('metrics', input.metrics === undefined ? 'not recorded' : JSON.stringify(input.metrics, null, 2)),
    section('planted_bugs', flawLines(input.revealedFlaws)),
    section('log', renderEventLog(input.events)),
    section('explain_check', explainLines(input)),
    section('grader_report', reportLines(input.report)),
  ];

  return {
    purpose: 'coach',
    model: input.model,
    system: [loadCoachSystemPrompt(), ...sections].join('\n\n'),
    messages: [...input.history, { role: 'user', content: input.question }],
    cache: 'conversation',
    maxTokens: MAX_TOKENS,
  };
}
