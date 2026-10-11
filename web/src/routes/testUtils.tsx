// Test-only helpers: a fetch mock, a fake Workspace and small data builders. Never imported by app code.
import { useImperativeHandle } from 'react';
import { vi } from 'vitest';
import type {
  ClientEvent,
  ScenarioManifest,
  SessionSummary,
  SessionView,
  TestRunResult,
} from '@lp/shared';
import type { WorkspaceProps } from '../contracts';

// ---------------------------------------------------------------- fetch

export interface FetchCall {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

export interface Reply {
  status?: number;
  statusText?: string;
  body?: unknown;
}

export type Handler = Reply | ((call: FetchCall) => Reply | Promise<Reply>);

/** One ordered log for fetch calls ("POST /api/…") and fake-workspace flushes ("workspace.flush"). */
export const callLog: string[] = [];

/** Stubs global fetch. Keys are "METHOD /path" (no query); `routes` stays mutable for later replies. */
export function mockFetch(routes: Record<string, Handler>) {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const call: FetchCall = { method, path: url.pathname, search: url.searchParams, body };
    calls.push(call);
    callLog.push(`${method} ${url.pathname}`);
    const handler = routes[`${method} ${url.pathname}`];
    const reply: Reply =
      handler === undefined
        ? { status: 404, body: { error: `No mock for ${method} ${url.pathname}` } }
        : typeof handler === 'function'
          ? await handler(call)
          : handler;
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      statusText: reply.statusText ?? '',
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  const callsTo = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path);
  return { calls, callsTo, fetchMock, routes };
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// ---------------------------------------------------------------- fake Workspace

/**
 * Stand-in for the real Workspace (Monaco cannot run in jsdom). Records its latest props; its
 * handle's `flush` logs "workspace.flush" and releases `pendingEvents` through `onEvents`, the way
 * the real one emits pending typing on flush.
 */
export const fakeWorkspace = {
  props: null as WorkspaceProps | null,
  pendingEvents: [] as ClientEvent[],
  flush: vi.fn(async (): Promise<void> => {
    callLog.push('workspace.flush');
    const events = fakeWorkspace.pendingEvents.splice(0);
    if (events.length > 0) fakeWorkspace.props?.onEvents(events);
  }),
  reset() {
    this.props = null;
    this.pendingEvents = [];
    this.flush.mockClear();
  },
};

const defaultFlush = fakeWorkspace.flush.getMockImplementation();

/** Restore the default flush after a test replaced it. */
export function resetFakeWorkspace() {
  fakeWorkspace.reset();
  if (defaultFlush) fakeWorkspace.flush.mockImplementation(defaultFlush);
}

export function FakeWorkspace(props: WorkspaceProps) {
  fakeWorkspace.props = props;
  useImperativeHandle(props.handleRef, () => ({ flush: () => fakeWorkspace.flush(), activePath: () => null }), []);
  return <div data-testid="workspace">{props.files.length} files</div>;
}

// ---------------------------------------------------------------- data

export const SESSION_ID = 's-20261010-090000-abcd';

export function makeManifest(overrides: Partial<ScenarioManifest> = {}): ScenarioManifest {
  return {
    schemaVersion: 1,
    id: 'toy',
    title: 'Toy: tasks API',
    profile: 'amazon-oa',
    summary: 'Fix two bugs in a small tasks API.',
    timeLimitMinutes: 60,
    language: 'javascript',
    testRunner: 'jest',
    taskFile: 'README.md',
    readOnlyPaths: ['test/'],
    visibleTestPaths: ['test/'],
    stages: [{ id: 'main', title: 'Fix the API', description: 'Make the tests pass.', aiAllowed: true }],
    createdAt: '2026-10-10',
    author: 'lead',
    kind: 'practice',
    topics: [],
    ...overrides,
  };
}

export function makeSummary(overrides: Partial<SessionSummary> = {}): SessionSummary {
  const now = Date.now();
  return {
    v: 1,
    sessionId: SESSION_ID,
    scenarioId: 'toy',
    scenarioTitle: 'Toy: tasks API',
    profile: 'amazon-oa',
    settings: { juniorModel: 'fake-junior', unreliable: false, flawRate: 0.25 },
    status: 'active',
    startedAt: new Date(now - 60_000).toISOString(),
    deadlineAt: new Date(now + 3_600_000).toISOString(),
    ...overrides,
  };
}

export function makeView(overrides: Partial<SessionView> = {}): SessionView {
  return {
    summary: makeSummary(),
    manifest: makeManifest(),
    taskText: '# Tasks API\n\nFix the bugs.',
    files: [
      { path: 'README.md', readOnly: false, isTest: false },
      { path: 'src/app.js', readOnly: false, isTest: false },
      { path: 'test/app.test.js', readOnly: true, isTest: true },
    ],
    currentStageId: 'main',
    notes: [],
    ...overrides,
  };
}

export function makeTestResult(overrides: Partial<TestRunResult> = {}): TestRunResult {
  return {
    completed: true,
    timedOut: false,
    passed: 3,
    failed: 1,
    skipped: 0,
    total: 4,
    durationMs: 1200,
    tests: [
      { id: 'test/app.test.js > lists tasks', file: 'test/app.test.js', name: 'lists tasks', status: 'passed' },
      {
        id: 'test/app.test.js > finds a task',
        file: 'test/app.test.js',
        name: 'finds a task',
        status: 'failed',
        failureMessage: 'expected 200, got 404',
      },
    ],
    suiteErrors: [],
    output: 'jest output',
    ...overrides,
  };
}

export function noteEvent(text: string, at = '2026-10-10T09:01:00.000Z'): ClientEvent {
  return { type: 'note', text, at };
}

/** Navigate the jsdom window back to a clean URL between tests. */
export function resetLocation() {
  window.history.replaceState(null, '', '/');
}
