import path from 'node:path';
import {
  SESSION_LAYOUT,
  type EventType,
  type ScenarioManifest,
  type SessionEvent,
  type SessionEventOf,
  type SessionMode,
  type SessionSummary,
  type TestRunPayload,
  type TestRunResult,
} from '@lp/shared';
import { conflict } from './errors';
import { endKey, isRunning } from './inflight';
import type { PracticeServices } from './services';

export function workspaceDir(services: PracticeServices, sessionId: string): string {
  return path.join(services.store.dir(sessionId), SESSION_LAYOUT.workspace);
}

/** The session's mode (PLAN.md D30). Summaries written before Learn mode carry none: they are `test`. */
export function sessionMode(summary: Pick<SessionSummary, 'settings'>): SessionMode {
  return summary.settings.mode ?? 'test';
}

/** 404 for an unknown session; 409 unless it is active and not in the middle of ending. */
export async function requireActive(services: PracticeServices, sessionId: string): Promise<SessionSummary> {
  const summary = await services.store.readSummary(sessionId);
  if (summary.status !== 'active') throw conflict(`Session ${sessionId} is ${summary.status}`);
  if (isRunning(services, endKey(sessionId))) throw conflict(`Session ${sessionId} is ending`);
  return summary;
}

export function eventsOf<T extends EventType>(events: readonly SessionEvent[], type: T): SessionEventOf<T>[] {
  return events.filter((event) => event.type === type) as SessionEventOf<T>[];
}

/** The last `stage_start`'s stage. */
export function currentStageId(events: readonly SessionEvent[], manifest: ScenarioManifest): string {
  return eventsOf(events, 'stage_start').at(-1)?.stageId ?? manifest.stages[0]?.id ?? '';
}

/** `r<n>`: n = test runs already logged + 1. */
export function nextRunId(events: readonly SessionEvent[]): string {
  return `r${eventsOf(events, 'test_run').length + 1}`;
}

export function testRunPayload(result: TestRunResult, runId: string, scope: TestRunPayload['scope']): TestRunPayload {
  return {
    type: 'test_run',
    runId,
    scope,
    passed: result.passed,
    failed: result.failed,
    skipped: result.skipped,
    total: result.total,
    failingTests: result.tests.filter((t) => t.status === 'failed').map((t) => t.id),
    suiteErrors: result.suiteErrors.length,
    timedOut: result.timedOut,
    durationMs: result.durationMs,
  };
}
