import type { ClientEvent, ExplainBlock, PracticeHelpView, ReportResponse, SessionSummary } from '@lp/shared';
import { badRequest, conflict, isRecord } from './errors';
import { explainBlocksFor } from './explain';
import {
  coachQuestionEvents,
  computeLearnState,
  computePracticeState,
  readScenarioHints,
  type LearnStateInput,
} from './learn';
import { buildMetricsInput } from './metricsInput';
import { answerKeyFor, revealedFlawsFor } from './reveal';
import { loadScenarioById, readNotes } from './scenario';
import type { PracticeServices } from './services';
import { sessionMode } from './session';

const MAX_ANSWER_CHARS = 4_000;

async function requireEnded(services: PracticeServices, sessionId: string): Promise<SessionSummary> {
  const summary = await services.store.readSummary(sessionId);
  if (summary.status === 'active') throw conflict('The report is available once the session has ended');
  return summary;
}

/** Every scenario bug with topic, final-run status and the levels opened, and every in-session coach question. */
function practiceHelp(ended: LearnStateInput): PracticeHelpView {
  return {
    scenarioBugs: computePracticeState(ended).scenarioBugs,
    coachQuestions: coachQuestionEvents(ended.events).map(({ messageId, text, t }) => ({ messageId, text, t })),
  };
}

async function buildReport(
  services: PracticeServices,
  summary: SessionSummary,
): Promise<{ report: ReportResponse; blocks: Map<string, ExplainBlock> }> {
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const mode = sessionMode(summary);
  const learn = mode === 'learn';
  const [input, notes, hints] = await Promise.all([
    buildMetricsInput(services, summary.sessionId, scenario),
    readNotes(scenario),
    mode === 'test' ? null : readScenarioHints(scenario),
  ]);
  const explainBlocks = explainBlocksFor(summary.profile, input);
  // Learn sessions (D36) and sessions left with Leave session (D37) are never graded.
  const gradable = !learn && summary.endReason !== 'abandoned';
  const report: ReportResponse = {
    summary,
    explainBlocks,
    explainAnswers: await services.store.readExplainAnswers(summary.sessionId),
    events: input.events,
    gradingAvailable: gradable && services.provider.name !== 'fake',
    // Secrets: only reachable through requireEnded.
    revealedFlaws: revealedFlawsFor(summary, input),
    answerKey: answerKeyFor(notes, input),
  };
  // The workspace is as the session left it, and the final run (if any) judges the scenario bugs.
  const ended: LearnStateInput = {
    events: input.events,
    manifest: input.manifest,
    hints,
    flaws: input.flaws,
    workspaceFiles: input.finalFiles,
    starterFiles: input.starterFiles,
    mode: 'final',
  };
  // Learn: the debrief (D36). Practice: the help used (D44).
  if (learn) report.learn = computeLearnState(ended);
  if (mode === 'practice') report.practice = practiceHelp(ended);
  return { report, blocks: new Map(explainBlocks.map((block) => [block.blockId, block])) };
}

export async function getReport(services: PracticeServices, sessionId: string): Promise<ReportResponse> {
  const summary = await requireEnded(services, sessionId);
  return (await buildReport(services, summary)).report;
}

function parseAnswers(body: unknown): { blockId: string; answer: string }[] {
  const answers = isRecord(body) ? body.answers : undefined;
  if (!Array.isArray(answers) || answers.length === 0) throw badRequest('answers must be a non-empty array');
  const seen = new Set<string>();
  return answers.map((raw: unknown, i) => {
    if (!isRecord(raw) || typeof raw.blockId !== 'string' || typeof raw.answer !== 'string') {
      throw badRequest(`answers[${i}] must be { blockId, answer } strings`);
    }
    if (raw.answer.trim() === '') throw badRequest(`answers[${i}].answer must not be empty`);
    if (raw.answer.length > MAX_ANSWER_CHARS) {
      throw badRequest(`answers[${i}].answer must be at most ${MAX_ANSWER_CHARS} characters`);
    }
    if (seen.has(raw.blockId)) throw badRequest(`answers[${i}]: duplicate blockId ${raw.blockId}`);
    seen.add(raw.blockId);
    return { blockId: raw.blockId, answer: raw.answer };
  });
}

/** Stores the explain-check answers (merged over earlier ones) and logs one explain_check per answer. */
export async function submitExplain(
  services: PracticeServices,
  sessionId: string,
  body: unknown,
): Promise<ReportResponse> {
  const summary = await requireEnded(services, sessionId);
  const answers = parseAnswers(body);
  const { report, blocks } = await buildReport(services, summary);
  const at = services.now().toISOString();
  const events: ClientEvent[] = answers.map(({ blockId, answer }) => {
    const block = blocks.get(blockId);
    if (!block) throw badRequest(`Unknown blockId: ${blockId}`);
    const { path, startLine, endLine, code } = block;
    return { type: 'explain_check', blockId, path, startLine, endLine, code, answer, at };
  });

  const merged = { ...report.explainAnswers };
  for (const { blockId, answer } of answers) merged[blockId] = answer;
  await services.store.writeExplainAnswers(sessionId, merged);
  await services.store.appendClient(sessionId, events);
  return (await buildReport(services, summary)).report;
}
