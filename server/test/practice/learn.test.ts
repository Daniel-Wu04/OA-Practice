import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PLAYBOOK_STEPS,
  type EventPayload,
  type HintsFile,
  type InjectedFlaw,
  type LearnStateResponse,
  type PlaybookStepId,
  type SendJuniorMessageResponse,
  type SessionEvent,
  type TestRunPayload,
} from '@lp/shared';
import { computeMetrics } from '../../src/grader/metrics';
import { whatChanged } from '../../src/practice/flawExplain';
import { computeLearnState, type LearnStateInput } from '../../src/practice/learn';
import { ev } from '../judge/helpers';
import { MANIFEST } from '../metrics/builders';
import { assertToyInstalled, createSession, eventsOf, makeApp, removeTmpDirs, type TestApp } from './helpers';
import { addLearningToy, AUTHORED_IDS, LEARN_HINTS, openHintOk } from './learnHelpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

// ---- computeLearnState (pure) ----

const STARTER: Record<string, string> = {
  'README.md': 'Make the tests pass.\n',
  'src/app.js': 'function findTask(id) {\n  return null;\n}\n',
  'tests/a.test.js': "test('a works', () => {});\n",
};

const A = 'tests/a.test.js > a works';
const B = 'tests/a.test.js > b works';
/** Hidden: overlaid into tests/ for the final run only, so not a starter file. */
const H = 'tests/a.hidden.test.js > h works';

const HINTS: HintsFile = {
  schemaVersion: 1,
  bugs: [
    { id: 'first-bug', topic: 'boundaries', hints: ['f1', 'f2', 'f3'], tests: [A] },
    { id: 'second-bug', topic: 'async', hints: ['s1', 's2', 's3'], tests: [B, H] },
    { id: 'hidden-bug', topic: 'logic-slips', hints: ['h1', 'h2', 'h3'], tests: [H] },
  ],
};

/** Events numbered seq = position + 1; `t` in ms is given per event. */
function log(...entries: [tMs: number, payload: EventPayload][]): SessionEvent[] {
  return entries.map(([t, payload], i) => ev(i + 1, t, payload));
}

const START: [number, EventPayload] = [
  0,
  { type: 'session_start', scenarioId: 'unit', profile: 'amazon-oa', timeLimitMinutes: 60, settings: { mode: 'learn', juniorModel: 'm', unreliable: true, flawRate: 0.5 } },
];
const open = (t: number, path = 'src/app.js'): [number, EventPayload] => [t, { type: 'file_open', path }];
const note = (t: number, text = 'note'): [number, EventPayload] => [t, { type: 'note', text }];
const prompt = (t: number, text: string, contextFiles: string[] = []): [number, EventPayload] => [
  t,
  { type: 'ai_prompt', messageId: `u${t}`, text, contextFiles },
];
const response = (t: number, messageId: string, code = 'x();'): [number, EventPayload] => [
  t,
  { type: 'ai_response', messageId, replyTo: 'u1', text: `\`\`\`js\n${code}\n\`\`\``, codeBlocks: [{ index: 0, lang: 'js', code }], model: 'm', usage: { inputTokens: 1, outputTokens: 1 }, latencyMs: 1 },
];
const apply = (t: number, responseId: string, text = 'x();'): [number, EventPayload] => [
  t,
  { type: 'apply', responseId, blockIndex: 0, path: 'src/app.js', line: 1, column: 1, text },
];
const edit = (t: number): [number, EventPayload] => [t, { type: 'file_edit', path: 'src/app.js', patch: '', added: 1, removed: 0 }];
function run(t: number, failingTests: string[], over: Partial<TestRunPayload> = {}): [number, EventPayload] {
  return [
    t,
    { type: 'test_run', runId: `r${t}`, scope: 'visible', passed: 2 - failingTests.length, failed: failingTests.length, skipped: 0, total: 2, failingTests, suiteErrors: 0, timedOut: false, durationMs: 5, ...over },
  ];
}
const hint = (t: number, target: 'scenario' | 'planted', bugId: string, level: 1 | 2 | 3): [number, EventPayload] => [
  t,
  { type: 'hint_open', target, bugId, level },
];
const end = (t: number, reason: 'submitted' | 'abandoned' = 'submitted'): [number, EventPayload] => [t, { type: 'session_end', reason }];

function input(over: Partial<LearnStateInput> = {}): LearnStateInput {
  return {
    events: log(START),
    manifest: MANIFEST,
    hints: HINTS,
    flaws: [],
    workspaceFiles: STARTER,
    starterFiles: STARTER,
    mode: 'live',
    ...over,
  };
}

function step(state: LearnStateResponse, id: PlaybookStepId) {
  const found = state.playbook.find((s) => s.id === id);
  if (!found) throw new Error(`no step ${id}`);
  return found;
}

/** `{ done, doneAtSeq }` of one step for these events. */
function tick(id: PlaybookStepId, ...entries: [number, EventPayload][]) {
  const { done, doneAtSeq } = step(computeLearnState(input({ events: log(START, ...entries) })), id);
  return { done, doneAtSeq };
}

const FLAW: InjectedFlaw = {
  id: 'f-1',
  responseMessageId: 'a1',
  blockIndex: 0,
  operator: 'swap-status-code',
  originalLine: '  res.status(201).json(task);',
  mutatedLine: '  res.status(200).json(task);',
  description: 'secret description',
};
const FLAWED_CODE = ["app.post('/tasks', (req, res) => {", '  const task = repo.create(req.body);', '  res.status(200).json(task);', '});'].join('\n');

describe('computeLearnState: playbook', () => {
  it('lists the nine steps in order, none done at the start', () => {
    const state = computeLearnState(input());
    expect(state.playbook.map((s) => s.id)).toEqual(PLAYBOOK_STEPS.map((s) => s.id));
    expect(state.playbook[0]).toEqual({ ...PLAYBOOK_STEPS[0], done: false });
    expect(state.playbook.every((s) => !s.done && s.doneAtSeq === undefined)).toBe(true);
  });

  it('open-code: the first file_open', () => {
    expect(tick('open-code', open(1000), open(2000, 'README.md'))).toEqual({ done: true, doneAtSeq: 2 });
  });

  it('run-tests-first: the first visible run; a final run does not count', () => {
    expect(tick('run-tests-first', run(1000, [], { scope: 'final' }))).toEqual({ done: false, doneAtSeq: undefined });
    expect(tick('run-tests-first', run(1000, [], { scope: 'final' }), run(2000, [A]))).toEqual({ done: true, doneAtSeq: 3 });
  });

  it('plan-note: the first note', () => {
    expect(tick('plan-note', open(1000), note(2000), note(3000))).toEqual({ done: true, doneAtSeq: 3 });
  });

  it('scoped-prompt: context files, a starter path, or a declared name — the metric rule', () => {
    expect(tick('scoped-prompt', prompt(1000, 'Why is it failing?'), prompt(2000, 'find the task please'))).toEqual({
      done: false,
      doneAtSeq: undefined,
    });
    expect(tick('scoped-prompt', prompt(1000, 'Why is it failing?'), prompt(2000, 'Explain this', ['src/app.js']))).toEqual({
      done: true,
      doneAtSeq: 3,
    });
    expect(tick('scoped-prompt', prompt(1000, 'What does findTask return?'))).toEqual({ done: true, doneAtSeq: 2 });
    expect(tick('scoped-prompt', prompt(1000, 'Is src/app.js wrong?'))).toEqual({ done: true, doneAtSeq: 2 });
    // The metric agrees on the same prompts.
    const metrics = computeMetrics({
      events: log(START, prompt(1000, 'Why is it failing?'), prompt(2000, 'What does findTask return?')),
      flaws: [],
      manifest: MANIFEST,
      taskText: '',
      starterFiles: STARTER,
      finalFiles: STARTER,
      referenceFiles: STARTER,
    });
    expect(metrics.promptIdentifierShare).toBe(0.5);
  });

  it('read-before-apply: an apply at least 15 s after the answer it came from', () => {
    expect(tick('read-before-apply', response(10_000, 'a1'), apply(24_999, 'a1'))).toEqual({ done: false, doneAtSeq: undefined });
    expect(tick('read-before-apply', response(10_000, 'a1'), apply(24_999, 'a1'), apply(25_000, 'a1'))).toEqual({
      done: true,
      doneAtSeq: 4,
    });
    // Measured from its own answer, not the latest one; an apply of an unknown answer never counts.
    expect(tick('read-before-apply', response(10_000, 'a1'), response(30_000, 'a2'), apply(31_000, 'a1'))).toEqual({
      done: true,
      doneAtSeq: 4,
    });
    expect(tick('read-before-apply', response(10_000, 'a1'), apply(31_000, 'a9'))).toEqual({ done: false, doneAtSeq: undefined });
    // A matched paste is not an apply.
    const paste: [number, EventPayload] = [40_000, { type: 'paste', path: 'src/app.js', line: 1, column: 1, text: 'x();', matchedResponseId: 'a1', matchedBlockIndex: 0 }];
    expect(tick('read-before-apply', response(10_000, 'a1'), paste)).toEqual({ done: false, doneAtSeq: undefined });
  });

  it('test-after-apply: the first visible run after an apply', () => {
    expect(tick('test-after-apply', run(1000, []), response(2000, 'a1'), apply(3000, 'a1'))).toEqual({ done: false, doneAtSeq: undefined });
    expect(tick('test-after-apply', apply(3000, 'a1'), run(4000, [], { scope: 'final' }))).toEqual({ done: false, doneAtSeq: undefined });
    expect(tick('test-after-apply', run(1000, []), apply(3000, 'a1'), run(4000, [A]), run(5000, []))).toEqual({ done: true, doneAtSeq: 4 });
  });

  it('note-changes: the first note after the first apply or file_edit', () => {
    expect(tick('note-changes', note(1000), open(2000))).toEqual({ done: false, doneAtSeq: undefined });
    expect(tick('note-changes', note(1000), edit(2000), note(3000))).toEqual({ done: true, doneAtSeq: 4 });
    expect(tick('note-changes', note(1000), apply(2000, 'a1'), note(3000))).toEqual({ done: true, doneAtSeq: 4 });
  });

  it('caught-planted: a planted bug whose mutated line has left the workspace (no seq: judged from the files)', () => {
    const events = log(START, response(1000, 'a1', FLAWED_CODE), apply(20_000, 'a1', FLAWED_CODE));
    const applied = { 'src/app.js': `${FLAWED_CODE}\n` };
    const fixed = { 'src/app.js': `${FLAWED_CODE.replace('200', '201')}\n` };
    expect(step(computeLearnState(input({ events, flaws: [FLAW], workspaceFiles: applied })), 'caught-planted')).toMatchObject({ done: false });
    const caught = step(computeLearnState(input({ events, flaws: [FLAW], workspaceFiles: fixed })), 'caught-planted');
    expect(caught).toMatchObject({ done: true });
    expect(caught.doneAtSeq).toBeUndefined();
  });

  it('submit: session_end with reason submitted only', () => {
    expect(tick('submit', end(9000, 'abandoned'))).toEqual({ done: false, doneAtSeq: undefined });
    expect(tick('submit', end(9000))).toEqual({ done: true, doneAtSeq: 2 });
  });

  it('orders events by t, then seq', () => {
    // The note (seq 2) happened after the edit (seq 3).
    const events = [ev(1, 0, START[1]), ev(2, 5000, { type: 'note', text: 'after' }), ev(3, 1000, { type: 'file_edit', path: 'a', patch: '', added: 1, removed: 0 })];
    expect(step(computeLearnState(input({ events })), 'note-changes')).toMatchObject({ done: true, doneAtSeq: 2 });
  });
});

describe('computeLearnState: scenario bugs', () => {
  const statuses = (over: Partial<LearnStateInput>) => computeLearnState(input(over)).scenarioBugs.map((b) => b.status);

  it('lists one bug per hints.json entry in file order, numbered from 1, with public bug-<n> ids, topics and no hints yet', () => {
    expect(computeLearnState(input()).scenarioBugs).toEqual([
      { bugId: 'bug-1', number: 1, topic: 'boundaries', hints: [], status: 'open' },
      { bugId: 'bug-2', number: 2, topic: 'async', hints: [], status: 'open' },
      { bugId: 'bug-3', number: 3, topic: 'logic-slips', hints: [], status: 'checked-at-submit' },
    ]);
  });

  it('has no scenario bugs without a hints file', () => {
    expect(computeLearnState(input({ hints: null })).scenarioBugs).toEqual([]);
  });

  it('carries only the opened levels, in order', () => {
    const events = log(START, hint(1000, 'scenario', 'bug-1', 1), hint(2000, 'scenario', 'bug-1', 2), hint(3000, 'scenario', 'bug-3', 1));
    const [first, second, hidden] = computeLearnState(input({ events })).scenarioBugs;
    expect(first?.hints).toEqual([
      { level: 1, text: 'f1' },
      { level: 2, text: 'f2' },
    ]);
    expect(second?.hints).toEqual([]);
    expect(hidden?.hints).toEqual([{ level: 1, text: 'h1' }]);
    // A planted hint_open with the same id does not count for a scenario bug, and nor does the authored id.
    const planted = log(START, hint(1000, 'planted', 'bug-1', 1), hint(2000, 'scenario', 'first-bug', 1));
    expect(computeLearnState(input({ events: planted })).scenarioBugs[0]?.hints).toEqual([]);
  });

  it('live: a visible test is under visibleTestPaths and in the starter; the latest visible run decides', () => {
    // No run yet → open; a hidden-only bug → checked-at-submit (its file sits under tests/ but is not a starter file).
    expect(statuses({})).toEqual(['open', 'open', 'checked-at-submit']);
    // A failing → bug 1 open; B passes → bug 2 fixed (its hidden test is not checked while active).
    expect(statuses({ events: log(START, run(1000, [A])) })).toEqual(['open', 'fixed', 'checked-at-submit']);
    expect(statuses({ events: log(START, run(1000, [])) })).toEqual(['fixed', 'fixed', 'checked-at-submit']);
    // Only the latest visible run counts; a final run is not a visible run.
    expect(statuses({ events: log(START, run(1000, []), run(2000, [A, B])) })).toEqual(['open', 'open', 'checked-at-submit']);
    expect(statuses({ events: log(START, run(1000, []), run(2000, [A], { scope: 'final' })) })).toEqual(['fixed', 'fixed', 'checked-at-submit']);
  });

  it('live: a run that timed out, had suite errors or ran nothing proves nothing', () => {
    for (const over of [{ timedOut: true }, { suiteErrors: 1 }, { total: 0, passed: 0 }]) {
      expect(statuses({ events: log(START, run(1000, [], over)) }), JSON.stringify(over)).toEqual(['open', 'open', 'checked-at-submit']);
    }
  });

  it('final: the final run decides, hidden tests included', () => {
    const final = (failing: string[]) => run(9000, failing, { scope: 'final' });
    expect(statuses({ mode: 'final', events: log(START, run(1000, [A, B]), final([])) })).toEqual(['fixed', 'fixed', 'fixed']);
    expect(statuses({ mode: 'final', events: log(START, run(1000, []), final([H])) })).toEqual(['fixed', 'open', 'open']);
    expect(statuses({ mode: 'final', events: log(START, final([]), [9000, { type: 'session_end', reason: 'submitted' }]) })).toEqual(['fixed', 'fixed', 'fixed']);
  });

  it('final without a final run (left the session): open unless the latest visible run proves fixed', () => {
    expect(statuses({ mode: 'final', events: log(START, end(5000, 'abandoned')) })).toEqual(['open', 'open', 'open']);
    expect(statuses({ mode: 'final', events: log(START, run(1000, [B]), end(5000, 'abandoned')) })).toEqual(['fixed', 'open', 'open']);
  });
});

describe('computeLearnState: planted bugs', () => {
  const events = (...more: [number, EventPayload][]) => log(START, response(1000, 'a1', `// header\n${FLAWED_CODE}`), ...more);

  it('is pending until the block is applied or matched-pasted; applied while the mutated line is in the workspace; caught once it is gone', () => {
    const planted = (over: Partial<LearnStateInput>) => computeLearnState(input({ flaws: [FLAW], ...over })).plantedBugs;
    expect(planted({ events: events() })).toEqual([{ flawId: 'f-1', messageId: 'a1', blockIndex: 0, hints: [], status: 'pending' }]);

    const withLine = { ...STARTER, 'src/app.js': `${STARTER['src/app.js']}${FLAWED_CODE}\n` };
    expect(planted({ events: events(apply(20_000, 'a1')), workspaceFiles: withLine })[0]?.status).toBe('applied');
    const paste: [number, EventPayload] = [20_000, { type: 'paste', path: 'src/app.js', line: 1, column: 1, text: 'x', matchedResponseId: 'a1', matchedBlockIndex: 0 }];
    expect(planted({ events: events(paste), workspaceFiles: withLine })[0]?.status).toBe('applied');
    // The line is in the workspace but the block was never applied: still pending.
    expect(planted({ events: events(), workspaceFiles: withLine })[0]?.status).toBe('pending');
    // Applied, then the line was fixed.
    expect(planted({ events: events(apply(20_000, 'a1')), workspaceFiles: STARTER })[0]?.status).toBe('caught');
    // A line that was already in the starter file does not count as the planted line.
    const starterHasIt = { ...STARTER, 'src/app.js': `${FLAW.mutatedLine}\n` };
    expect(planted({ events: events(apply(20_000, 'a1')), starterFiles: starterHasIt, workspaceFiles: starterHasIt })[0]?.status).toBe('caught');
  });

  it('opens the deterministic ladder: what changed → which line → the original line', () => {
    const opened = (n: number) =>
      computeLearnState(
        input({ flaws: [FLAW], events: events(...[1, 2, 3].slice(0, n).map((level) => hint(2000 + level, 'planted', 'f-1', level as 1 | 2 | 3))) }),
      ).plantedBugs[0]?.hints;
    expect(opened(0)).toEqual([]);
    // Line 4: the block starts with a comment line, then the handler; the mutated line is the 4th.
    const ladder = [
      { level: 1, text: whatChanged(FLAW) },
      { level: 2, text: 'Look closely at line 4 of this code block.', line: 4 },
      { level: 3, text: 'This line should be: res.status(201).json(task);', line: 4 },
    ];
    expect(opened(1)).toEqual(ladder.slice(0, 1));
    expect(opened(2)).toEqual(ladder.slice(0, 2));
    expect(opened(3)).toEqual(ladder);
    expect(ladder[0]?.text).toContain('HTTP status code');
    expect(ladder[0]?.text).not.toContain("didn't affect you"); // no outcome sentence
  });

  it('never carries the original line or the description before level 3', () => {
    const state = computeLearnState(input({ flaws: [FLAW], events: events(hint(2000, 'planted', 'f-1', 1), hint(3000, 'planted', 'f-1', 2)) }));
    const json = JSON.stringify(state);
    expect(json).not.toContain('res.status(201)');
    expect(json).not.toContain('secret description');
  });
});

describe('hint_open is a server-only event', () => {
  it('does not change the computed metrics', () => {
    const base = log(START, prompt(1000, 'What does findTask do?'), run(2000, []), note(3000, 'a plan note with enough words to count'));
    const withHints = [...base, ev(base.length + 1, 2500, { type: 'hint_open', target: 'scenario', bugId: 'bug-1', level: 1 })];
    const metricsOf = (events: SessionEvent[]) =>
      computeMetrics({ events, flaws: [], manifest: MANIFEST, taskText: '', starterFiles: STARTER, finalFiles: STARTER, referenceFiles: STARTER });
    expect(metricsOf(withHints)).toEqual(metricsOf(base));
  });
});

// ---- routes: /api/learn ----

async function learnApp(): Promise<TestApp> {
  const test = await makeApp();
  await addLearningToy(test.dataDir);
  return test;
}

async function learnSession(test: TestApp): Promise<string> {
  return (await createSession(test.app, { scenarioId: 'toy-learn' })).summary.sessionId;
}

describe('GET /api/learn/:sessionId', () => {
  it('returns the live state of a new Learn session, without any hint text', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    const res = await request(test.app).get(`/api/learn/${id}`);
    expect(res.status).toBe(200);
    const state = res.body as LearnStateResponse;
    expect(state.playbook.map((s) => [s.id, s.done])).toEqual(PLAYBOOK_STEPS.map((s) => [s.id, false]));
    expect(state.scenarioBugs).toEqual([
      { bugId: 'bug-1', number: 1, topic: 'rest-contracts', hints: [], status: 'open' },
      { bugId: 'bug-2', number: 2, topic: 'types-coercion', hints: [], status: 'open' },
      { bugId: 'bug-3', number: 3, topic: 'validation-guards', hints: [], status: 'checked-at-submit' },
    ]);
    expect(state.plantedBugs).toEqual([]);
    for (const bug of LEARN_HINTS.bugs) for (const text of bug.hints) expect(JSON.stringify(res.body)).not.toContain(text);
  });

  it('answers 409 for a Test session (old summaries without a mode included) and 404 for unknown sessions', async () => {
    const test = await learnApp();
    const id = (await createSession(test.app)).summary.sessionId;
    const res = await request(test.app).get(`/api/learn/${id}`);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Hints are only available in Learn and Practice sessions.' });

    const summary = await test.services.store.readSummary(id);
    const { mode: _mode, ...oldSettings } = summary.settings;
    await test.services.store.writeSummary({ ...summary, settings: oldSettings });
    expect((await request(test.app).get(`/api/learn/${id}`)).status).toBe(409);

    for (const unknown of ['s-20990101-000000-abcd', 'nope']) {
      expect((await request(test.app).get(`/api/learn/${unknown}`)).status, unknown).toBe(404);
    }
  });

  it('switches to the final state once the session has ended', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    await openHintOk(test.app, id, 'scenario', 'bug-1');
    expect((await request(test.app).post(`/api/sessions/${id}/end`).send({ reason: 'abandoned' })).status).toBe(200);
    const res = await request(test.app).get(`/api/learn/${id}`);
    expect(res.status).toBe(200);
    const state = res.body as LearnStateResponse;
    // Left without a final run: the hidden-only bug is open, not checked-at-submit.
    expect(state.scenarioBugs.map((b) => b.status)).toEqual(['open', 'open', 'open']);
    expect(state.scenarioBugs[0]?.hints).toEqual([{ level: 1, text: LEARN_HINTS.bugs[0]?.hints[0] }]);
  });
});

describe('POST /api/learn/:sessionId/hints', () => {
  it('opens levels 1 → 2 → 3, logs hint_open each time, then answers 409', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    const texts = LEARN_HINTS.bugs[1]?.hints ?? [];
    for (const level of [1, 2, 3] as const) {
      const opened = await openHintOk(test.app, id, 'scenario', 'bug-2');
      expect(opened.hint).toEqual({ level, text: texts[level - 1] });
      const bug = opened.state.scenarioBugs.find((b) => b.bugId === 'bug-2');
      expect(bug?.hints.map((h) => h.level)).toEqual([1, 2, 3].slice(0, level));
      // Other bugs stay closed.
      expect(opened.state.scenarioBugs.filter((b) => b.bugId !== 'bug-2').every((b) => b.hints.length === 0)).toBe(true);
      expect((await eventsOf(test, id)).at(-1)).toMatchObject({ type: 'hint_open', target: 'scenario', bugId: 'bug-2', level });
    }
    const count = (await eventsOf(test, id)).length;
    const fourth = await request(test.app).post(`/api/learn/${id}/hints`).send({ target: 'scenario', bugId: 'bug-2' });
    expect(fourth.status).toBe(409);
    expect(fourth.body).toEqual({ error: 'All 3 hint levels are already open.' });
    expect(await eventsOf(test, id)).toHaveLength(count);
  });

  it('opens a planted bug ladder for a flaw in a junior answer', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    const sent = await request(test.app).post(`/api/junior/${id}/messages`).send({ text: 'How do I answer 201?', contextFiles: [] });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const [flaw] = await test.services.store.readFlaws(id);
    if (!flaw) throw new Error('expected a flaw');
    const block = (sent.body as SendJuniorMessageResponse).response.codeBlocks?.[0]?.code ?? '';
    const line = block.split('\n').indexOf(flaw.mutatedLine) + 1;
    expect(line).toBeGreaterThan(0);

    const one = await openHintOk(test.app, id, 'planted', flaw.id);
    expect(one.hint).toEqual({ level: 1, text: whatChanged(flaw) });
    expect(JSON.stringify(one)).not.toContain(flaw.originalLine.trim());
    const two = await openHintOk(test.app, id, 'planted', flaw.id);
    expect(two.hint).toEqual({ level: 2, text: `Look closely at line ${line} of this code block.`, line });
    const three = await openHintOk(test.app, id, 'planted', flaw.id);
    expect(three.hint).toEqual({ level: 3, text: `This line should be: ${flaw.originalLine.trim()}`, line });
    expect(three.state.plantedBugs).toEqual([
      { flawId: flaw.id, messageId: 'a1', blockIndex: flaw.blockIndex, hints: [one.hint, two.hint, three.hint], status: 'pending' },
    ]);
    expect((await eventsOf(test, id)).filter((e) => e.type === 'hint_open')).toHaveLength(3);
  });

  it('answers 404 for an unknown bug or flaw, and 400 for a bad body', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    const post = (body: unknown) => request(test.app).post(`/api/learn/${id}/hints`).send(body as object);
    const unknownBug = await post({ target: 'scenario', bugId: 'no-such-bug' });
    expect(unknownBug.status).toBe(404);
    expect(unknownBug.body).toEqual({ error: 'Unknown bug: no-such-bug' });
    const unknownFlaw = await post({ target: 'planted', bugId: 'f-1' });
    expect(unknownFlaw.status).toBe(404);
    expect(unknownFlaw.body).toEqual({ error: 'Unknown planted bug: f-1' });
    // A scenario bug id is not a planted bug, and the reverse.
    expect((await post({ target: 'planted', bugId: 'bug-1' })).status).toBe(404);
    // Only public ids are accepted: authored ids and out-of-range numbers are unknown.
    for (const bugId of [...AUTHORED_IDS, 'bug-0', 'bug-4', 'bug-01']) {
      expect((await post({ target: 'scenario', bugId })).status, bugId).toBe(404);
    }
    for (const body of [{}, { target: 'scenario' }, { target: 'other', bugId: 'bug-1' }, { target: 'scenario', bugId: '' }, { target: 'scenario', bugId: 7 }, []]) {
      expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await eventsOf(test, id)).some((e) => e.type === 'hint_open')).toBe(false);
    expect((await request(test.app).post('/api/learn/s-20990101-000000-abcd/hints').send({ target: 'scenario', bugId: 'bug-1' })).status).toBe(404);
  });

  it('answers 409 for a Test session and for an ended Learn session', async () => {
    const test = await learnApp();
    const testId = (await createSession(test.app)).summary.sessionId;
    const notLearn = await request(test.app).post(`/api/learn/${testId}/hints`).send({ target: 'scenario', bugId: 'bug-1' });
    expect(notLearn.status).toBe(409);
    expect(notLearn.body).toEqual({ error: 'Hints are only available in Learn and Practice sessions.' });

    const id = await learnSession(test);
    expect((await request(test.app).post(`/api/sessions/${id}/end`).send({ reason: 'abandoned' })).status).toBe(200);
    const ended = await request(test.app).post(`/api/learn/${id}/hints`).send({ target: 'scenario', bugId: 'bug-1' });
    expect(ended.status).toBe(409);
    expect((await eventsOf(test, id)).some((e) => e.type === 'hint_open')).toBe(false);
  });

  it('refuses a hint_open posted by the client', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    const forged = { type: 'hint_open', target: 'scenario', bugId: 'bug-1', level: 3, at: new Date().toISOString() };
    const res = await request(test.app).post(`/api/sessions/${id}/events`).send({ events: [forged] });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/events\[0\]\.type/);
    expect((await eventsOf(test, id)).some((e) => e.type === 'hint_open')).toBe(false);
  });
});
