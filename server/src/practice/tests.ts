import type { ScenarioManifest, SessionEvent, TestRunResult } from '@lp/shared';
import { exclusive, testsKey } from './inflight';
import { loadScenarioById } from './scenario';
import type { PracticeServices } from './services';
import { currentStageId, eventsOf, nextRunId, requireActive, testRunPayload, workspaceDir } from './session';

const VISIBLE_TIMEOUT_MS = 60_000;

/** Runs the visible tests, logs a visible test_run and applies stage gating. One run per session at a time. */
export function runSessionTests(services: PracticeServices, sessionId: string): Promise<TestRunResult> {
  return exclusive(services, testsKey(sessionId), 'Tests already running', async () => {
    const summary = await requireActive(services, sessionId);
    const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
    // Logged at the start: the run tests the code as it was when the candidate clicked.
    const startedAt = services.now();
    const result = await services.runTests({
      cwd: workspaceDir(services, sessionId),
      testRunner: 'jest',
      timeoutMs: VISIBLE_TIMEOUT_MS,
    });
    const events = await services.store.readEvents(sessionId);
    await services.store.appendServer(sessionId, testRunPayload(result, nextRunId(events), 'visible'), startedAt);
    await advanceStage(services, sessionId, scenario.manifest, events, result);
    return result;
  });
}

/** Clears the current stage when it has gateTests and every one passed in `result`; starts the next stage, if any. */
async function advanceStage(
  services: PracticeServices,
  sessionId: string,
  manifest: ScenarioManifest,
  events: SessionEvent[],
  result: TestRunResult,
): Promise<void> {
  const stageId = currentStageId(events, manifest);
  const index = manifest.stages.findIndex((stage) => stage.id === stageId);
  const gate = manifest.stages[index]?.gateTests ?? [];
  if (gate.length === 0) return;
  if (eventsOf(events, 'stage_complete').some((event) => event.stageId === stageId)) return;
  const passed = new Set(result.tests.filter((t) => t.status === 'passed').map((t) => t.id));
  if (!gate.every((id) => passed.has(id))) return;

  const at = services.now();
  await services.store.appendServer(sessionId, { type: 'stage_complete', stageId }, at);
  const next = manifest.stages[index + 1];
  if (next) await services.store.appendServer(sessionId, { type: 'stage_start', stageId: next.id }, at);
}
