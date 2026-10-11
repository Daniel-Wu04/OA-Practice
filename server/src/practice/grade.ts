import type { GradeResponse, GraderReport, SessionSummary } from '@lp/shared';
import { gradeSession, GraderOutputError, type GraderInput } from '../grader/judge';
import { ProviderError } from '../providers';
import { conflict, PracticeError } from './errors';
import { explainBlocksFor } from './explain';
import { exclusive, gradeKey } from './inflight';
import { buildMetricsInput } from './metricsInput';
import { loadScenarioById, readNotes } from './scenario';
import type { PracticeServices } from './services';
import { sessionMode } from './session';

const GRADE_TIMEOUT_MS = 240_000;

/** Everything the grader sees, read fresh from the ended session, its scenario and the stored answers. */
async function buildGraderInput(services: PracticeServices, summary: SessionSummary): Promise<GraderInput> {
  const { outcome, metrics } = summary;
  if (outcome === undefined || metrics === undefined) throw conflict('The session has no outcome to grade');
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const [input, plantedBugs, answers] = await Promise.all([
    buildMetricsInput(services, summary.sessionId, scenario),
    readNotes(scenario),
    services.store.readExplainAnswers(summary.sessionId),
  ]);
  return {
    model: services.graderModel,
    profile: summary.profile,
    taskText: input.taskText,
    plantedBugs,
    outcome,
    metrics,
    flaws: input.flaws,
    flawOutcomes: summary.flawOutcomes ?? [],
    events: input.events,
    starterFiles: input.starterFiles,
    finalFiles: input.finalFiles,
    referenceFiles: input.referenceFiles,
    // Unanswered blocks are left out.
    explain: explainBlocksFor(summary.profile, input).flatMap((block) => {
      const answer = answers?.[block.blockId];
      return answer === undefined ? [] : [{ block, answer }];
    }),
  };
}

/**
 * One grading call for an ended session; the report is saved and the session marked graded.
 * 409 for Learn sessions (D36) and sessions left with Leave session (D37), while active, once graded, or while
 * another grading runs; 501 on the fake provider.
 */
export function gradeEndedSession(services: PracticeServices, sessionId: string): Promise<GradeResponse> {
  return exclusive(services, gradeKey(sessionId), 'Grading is already in progress', async () => {
    const summary = await services.store.readSummary(sessionId);
    if (sessionMode(summary) === 'learn') throw conflict("Learn sessions aren't graded.");
    if (summary.status === 'active') throw conflict('Grading is available once the session has ended');
    if (summary.endReason === 'abandoned') throw conflict("Sessions you left aren't graded.");
    if (services.provider.name === 'fake') {
      throw new PracticeError(501, 'Grading needs the API provider — set PRACTICE_PROVIDER=anthropic');
    }
    if (summary.report) throw conflict('Already graded');

    const input = await buildGraderInput(services, summary);
    let report: GraderReport;
    try {
      report = await gradeSession(services.provider, input, {
        now: services.now,
        signal: AbortSignal.timeout(GRADE_TIMEOUT_MS),
      });
    } catch (err) {
      if (err instanceof ProviderError) throw new PracticeError(err.status, err.message);
      if (err instanceof GraderOutputError) {
        throw new PracticeError(502, `The grader returned an invalid report: ${err.message}`);
      }
      throw err;
    }

    const graded: SessionSummary = { ...summary, status: 'graded', report };
    await services.store.writeSummary(graded);
    return { summary: graded };
  });
}
