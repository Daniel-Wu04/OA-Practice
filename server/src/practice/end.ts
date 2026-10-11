import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  EndSessionResponse,
  OutcomeScore,
  SessionEndReason,
  SessionEvent,
  SessionSummary,
  TestRunResult,
} from '@lp/shared';
import { computeFlawOutcomes, computeMetrics } from '../grader/metrics';
import { prepareFinalRun, type LoadedScenario } from '../scenarios';
import { badRequest, isRecord } from './errors';
import { explainBlocksFor } from './explain';
import { endKey, juniorKey, once, settled, testsKey } from './inflight';
import { buildMetricsInput } from './metricsInput';
import { loadScenarioById } from './scenario';
import type { PracticeServices } from './services';
import { eventsOf, nextRunId, testRunPayload, workspaceDir } from './session';

const FINAL_TIMEOUT_MS = 90_000;
const END_REASONS: readonly SessionEndReason[] = ['submitted', 'timeout', 'abandoned'];

function parseReason(body: unknown): SessionEndReason {
  const reason = isRecord(body) ? body.reason : undefined;
  const known = END_REASONS.find((r) => r === reason);
  if (known === undefined) throw badRequest(`reason must be one of ${END_REASONS.join(', ')}`);
  return known;
}

/** Visible + hidden tests on a temp copy of the workspace; the copy is removed afterwards. */
async function finalRun(
  services: PracticeServices,
  workspace: string,
  scenario: LoadedScenario,
): Promise<TestRunResult> {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-final-'));
  try {
    const cwd = path.join(tmp, 'run');
    await prepareFinalRun(workspace, scenario, cwd);
    return await services.runTests({ cwd, testRunner: 'jest', timeoutMs: FINAL_TIMEOUT_MS });
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

function outcomeFor(scenario: LoadedScenario, final: TestRunResult, events: SessionEvent[]): OutcomeScore {
  if (scenario.manifest.profile === 'meta') {
    const cleared = new Set(eventsOf(events, 'stage_complete').map((e) => e.stageId)).size;
    return { kind: 'stages', cleared, total: scenario.manifest.stages.length };
  }
  return { kind: 'tests', passed: final.passed, total: final.total };
}

/**
 * Final run, outcome, session_end, metrics and flaw outcomes, then the summary is marked ended.
 * Leaving (`abandoned`, D37) skips the final run, so there is no outcome; metrics and flaw outcomes still
 * come from the workspace as it was left.
 * Idempotent: an ended session returns its stored summary; concurrent calls share one run.
 */
export function endSession(services: PracticeServices, sessionId: string, body: unknown): Promise<EndSessionResponse> {
  const reason = parseReason(body);
  return once(services, endKey(sessionId), async () => {
    const { store } = services;
    const summary = await store.readSummary(sessionId);
    const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
    if (summary.status !== 'active') {
      const input = await buildMetricsInput(services, sessionId, scenario);
      return { summary, explainBlocks: explainBlocksFor(scenario.manifest.profile, input) };
    }

    await settled(services, testsKey(sessionId)); // let a visible run that already started log first
    await settled(services, juniorKey(sessionId)); // and an answer already being generated
    let outcome: OutcomeScore | undefined;
    if (reason !== 'abandoned') {
      const finalStartedAt = services.now();
      const final = await finalRun(services, workspaceDir(services, sessionId), scenario);
      const before = await store.readEvents(sessionId);
      await store.appendServer(sessionId, testRunPayload(final, nextRunId(before), 'final'), finalStartedAt);
      outcome = outcomeFor(scenario, final, before);
    }

    const endedAt = services.now();
    await store.appendServer(sessionId, { type: 'session_end', reason }, endedAt);

    const input = await buildMetricsInput(services, sessionId, scenario);
    const ended: SessionSummary = {
      ...summary,
      status: 'ended',
      endedAt: endedAt.toISOString(),
      endReason: reason,
      ...(outcome === undefined ? {} : { outcome }),
      metrics: computeMetrics(input),
      flawOutcomes: computeFlawOutcomes(input),
    };
    await store.writeSummary(ended);
    return { summary: ended, explainBlocks: explainBlocksFor(scenario.manifest.profile, input) };
  });
}
