import type { EventPayload, InjectedFlaw, MetricsInput, ScenarioManifest, SessionEvent } from '@lp/shared';

export const MANIFEST: ScenarioManifest = {
  schemaVersion: 1,
  id: 'unit',
  title: 'Unit',
  profile: 'amazon-oa',
  summary: 'Inline manifest for unit tests.',
  timeLimitMinutes: 60,
  language: 'javascript',
  testRunner: 'jest',
  taskFile: 'README.md',
  readOnlyPaths: ['README.md', 'tests/'],
  visibleTestPaths: ['tests/'],
  stages: [{ id: 'main', title: 'Main', description: '', aiAllowed: true }],
  createdAt: '2026-10-10',
  author: 'test',
  kind: 'practice',
  topics: [],
};

type Spec = [seconds: number, payload: EventPayload];

/** Events with seq = position + 1 and t = seconds * 1000. */
export function events(...specs: Spec[]): SessionEvent[] {
  return specs.map(([seconds, payload], i) => ({
    v: 1,
    seq: i + 1,
    t: seconds * 1000,
    at: new Date(Date.UTC(2026, 9, 10) + seconds * 1000).toISOString(),
    ...payload,
  })) as SessionEvent[];
}

export function input(overrides: Partial<MetricsInput> = {}): MetricsInput {
  return {
    events: [],
    flaws: [],
    manifest: MANIFEST,
    taskText: '',
    starterFiles: {},
    finalFiles: {},
    referenceFiles: {},
    ...overrides,
  };
}

// ---- payload shorthands ----
export const start = (): Spec => [0, { type: 'session_start', scenarioId: 'unit', profile: 'amazon-oa', timeLimitMinutes: 60, settings: { juniorModel: 'fake', unreliable: true, flawRate: 0.25 } }];
export const end = (seconds: number): Spec => [seconds, { type: 'session_end', reason: 'submitted' }];
export const prompt = (seconds: number, text: string, messageId = `u${seconds}`): Spec => [seconds, { type: 'ai_prompt', messageId, text, contextFiles: [] }];
export const note = (seconds: number, text = 'note'): Spec => [seconds, { type: 'note', text }];
export const edit = (seconds: number, path: string, added: number, removed = 0): Spec => [seconds, { type: 'file_edit', path, patch: '', added, removed }];
export const apply = (seconds: number, responseId: string, blockIndex: number, path: string, text: string): Spec => [seconds, { type: 'apply', responseId, blockIndex, path, line: 1, column: 1, text }];
export const paste = (seconds: number, path: string, text: string, match?: { responseId: string; blockIndex: number }): Spec => [
  seconds,
  { type: 'paste', path, line: 1, column: 1, text, ...(match ? { matchedResponseId: match.responseId, matchedBlockIndex: match.blockIndex } : {}) },
];
export const testRun = (seconds: number, scope: 'visible' | 'final' = 'visible'): Spec => [
  seconds,
  { type: 'test_run', runId: `r${seconds}`, scope, passed: 1, failed: 0, skipped: 0, total: 1, failingTests: [], suiteErrors: 0, timedOut: false, durationMs: 1000 },
];
export const revert = (seconds: number, path: string): Spec => [seconds, { type: 'revert', path }];
export const violation = (seconds: number, path: string): Spec => [seconds, { type: 'readonly_violation', path }];

export function flaw(id: string, responseMessageId: string, blockIndex: number, mutatedLine: string): InjectedFlaw {
  return { id, responseMessageId, blockIndex, operator: 'flip-comparison', originalLine: '', mutatedLine, description: '' };
}

/** n distinct non-blank lines, each long enough to anchor an explain block. */
export function codeLines(n: number, prefix = 'statement'): string[] {
  return Array.from({ length: n }, (_, i) => `  ${prefix}Number${i + 1}();`);
}
