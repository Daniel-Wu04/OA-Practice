import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RUBRIC_DIMENSIONS,
  type CompletionRequest,
  type EventPayload,
  type EventType,
  type JuniorMessageView,
  type LearnStateResponse,
  type ReportResponse,
  type SendJuniorMessageResponse,
  type SessionEvent,
  type SessionEventOf,
  type TestRunResult,
} from '@lp/shared';
import { computeMetrics } from '../../src/grader/metrics';
import { computeLearnState } from '../../src/practice/learn';
import { FakeProvider } from '../../src/providers';
import { ev } from '../judge/helpers';
import { MANIFEST } from '../metrics/builders';
import { assertToyInstalled, createSession, eventsOf, makeApp, REPLY, removeTmpDirs, toyFile, type TestApp } from './helpers';
import {
  addLearningToy,
  addPracticeToy,
  AUTHORED_IDS,
  GET_BY_ID,
  LEARN_HINTS,
  LEARN_TOPICS,
  NO_TITLE,
  openHintOk,
  POST_201,
  runResult,
} from './learnHelpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

const PLANTED_ERROR = { error: 'Planted bugs have no hints in Practice.' };
const TEST_MODE_ERROR = { error: 'Hints are only available in Learn and Practice sessions.' };
const START = Date.parse('2026-10-11T09:00:00.000Z');

/** A reply that passes parseGraderReport: seq 1 (session_start) exists in every session log. */
function graderReply(): string {
  return JSON.stringify({
    dimensions: RUBRIC_DIMENSIONS.map((dimension) => ({
      dimension,
      score: 3,
      evidence: [{ seq: 1, note: 'started the session' }],
      comment: `comment for ${dimension}`,
    })),
    hardFlags: [],
    moments: [{ seq: 1, kind: 'strength', text: 'Read the task first.' }],
    summary: 'A steady session.',
  });
}

/**
 * The default toy (no hints.json) plus a practice toy with LEARN_HINTS, on a FakeProvider: junior calls get REPLY,
 * coach calls `Coach answer <n>`, grader calls a valid report. The final run is stubbed with `final`.
 */
async function practiceApp(final: TestRunResult = runResult([POST_201], [GET_BY_ID, NO_TITLE])): Promise<TestApp> {
  let coachCalls = 0;
  const provider = new FakeProvider((req) => {
    if (req.purpose === 'coach') return `Coach answer ${(coachCalls += 1)}`;
    return req.purpose === 'grader' ? graderReply() : REPLY;
  });
  const test = await makeApp(provider);
  await addPracticeToy(test.dataDir);
  test.services.runTests = async () => final;
  return test;
}

/** Fixes the app's clock at START; the returned function moves it to START + ms. */
function fixClock(test: TestApp): (ms: number) => void {
  let now = START;
  test.services.now = () => new Date(now);
  return (ms) => {
    now = START + ms;
  };
}

async function practiceSession(test: TestApp, scenarioId = 'toy-practice', settings: object = {}): Promise<string> {
  return (await createSession(test.app, { scenarioId, settings: { mode: 'practice', ...settings } })).summary.sessionId;
}

const coachCalls = (test: TestApp) => test.provider.calls.filter((c) => c.purpose === 'coach');
const lastMessage = (call: CompletionRequest | undefined) => call?.messages.at(-1)?.content ?? '';
const ask = (test: TestApp, id: string, text: string) => request(test.app).post(`/api/coach/${id}/messages`).send({ text });
const postHint = (test: TestApp, id: string, target: string, bugId: string) =>
  request(test.app).post(`/api/learn/${id}/hints`).send({ target, bugId });
const typed = <T extends EventType>(events: SessionEvent[], type: T) => events.filter((e) => e.type === type) as SessionEventOf<T>[];

async function getState(test: TestApp, id: string): Promise<LearnStateResponse> {
  const res = await request(test.app).get(`/api/learn/${id}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as LearnStateResponse;
}

async function askOk(test: TestApp, id: string, text: string): Promise<void> {
  const res = await ask(test, id, text);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

async function endOk(test: TestApp, id: string, reason: 'submitted' | 'abandoned' = 'submitted'): Promise<void> {
  const res = await request(test.app).post(`/api/sessions/${id}/end`).send({ reason });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

/** Asks the junior once; with unreliable on and rng = () => 0 its code block gets a planted flaw. */
async function askJunior(test: TestApp, id: string): Promise<SendJuniorMessageResponse> {
  const sent = await request(test.app).post(`/api/junior/${id}/messages`).send({ text: 'How do I answer 201?', contextFiles: ['src/app.js'] });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  return sent.body as SendJuniorMessageResponse;
}

describe('Practice mode (D41–D45, D53–D56)', () => {
  it('creates a timed Practice session with the client settings; planted flaws are injected but never marked', async () => {
    const test = await practiceApp();
    const session = await createSession(test.app, {
      scenarioId: 'toy-practice',
      settings: { mode: 'practice', unreliable: true, flawRate: 0.3 },
    });
    const { summary } = session;
    expect(summary.settings).toEqual({ juniorModel: 'fake-junior', unreliable: true, flawRate: 0.3, mode: 'practice' });
    expect(Date.parse(summary.deadlineAt ?? '') - Date.parse(summary.startedAt)).toBe(60 * 60_000);
    const [start] = await eventsOf(test, summary.sessionId);
    expect(start).toMatchObject({ type: 'session_start', settings: summary.settings });

    const sent = await askJunior(test, summary.sessionId);
    expect(await test.services.store.readFlaws(summary.sessionId)).toHaveLength(1);
    expect(sent.response).not.toHaveProperty('planted');
    const listed = (await request(test.app).get(`/api/junior/${summary.sessionId}/messages`)).body as JuniorMessageView[];
    expect(listed).toHaveLength(2);
    expect(listed.some((m) => 'planted' in m)).toBe(false);
  });

  it('shows an active session only scenario bugs: no playbook, no planted bugs, no topic or status, only opened hint texts', async () => {
    const test = await practiceApp();
    const id = await practiceSession(test, 'toy-practice', { unreliable: true });
    await askJunior(test, id); // a planted flaw exists, but Practice never shows it

    const state = await getState(test, id);
    expect(state.playbook).toEqual([]);
    expect(state.plantedBugs).toEqual([]);
    expect(state.scenarioBugs).toStrictEqual([
      { bugId: 'bug-1', number: 1, hints: [] },
      { bugId: 'bug-2', number: 2, hints: [] },
      { bugId: 'bug-3', number: 3, hints: [] },
    ]);

    await openHintOk(test.app, id, 'scenario', 'bug-2');
    const after = await getState(test, id);
    expect(after.scenarioBugs[1]).toStrictEqual({ bugId: 'bug-2', number: 2, hints: [{ level: 1, text: LEARN_HINTS.bugs[1]?.hints[0] }] });
    for (const bug of after.scenarioBugs) expect(Object.keys(bug).sort()).toEqual(['bugId', 'hints', 'number']);
    const json = JSON.stringify(after);
    const unopened = LEARN_HINTS.bugs.flatMap((bug, i) => (i === 1 ? bug.hints.slice(1) : bug.hints));
    for (const text of unopened) expect(json).not.toContain(text);
  });

  it('opens scenario hints and logs hint_open; refuses planted targets with one message before any lookup; refuses after the end', async () => {
    const test = await practiceApp();
    const id = await practiceSession(test, 'toy-practice', { unreliable: true });
    await askJunior(test, id);
    const [flaw] = await test.services.store.readFlaws(id);
    if (!flaw) throw new Error('expected a planted flaw');

    const opened = await openHintOk(test.app, id, 'scenario', 'bug-1');
    expect(opened.hint).toEqual({ level: 1, text: LEARN_HINTS.bugs[0]?.hints[0] });
    expect(opened.state.playbook).toEqual([]);
    expect(opened.state.plantedBugs).toEqual([]);
    expect(opened.state.scenarioBugs[0]).toStrictEqual({ bugId: 'bug-1', number: 1, hints: [opened.hint] });
    expect((await eventsOf(test, id)).at(-1)).toMatchObject({ type: 'hint_open', target: 'scenario', bugId: 'bug-1', level: 1 });

    const count = (await eventsOf(test, id)).length;
    for (const bugId of [flaw.id, 'f-99']) {
      const res = await postHint(test, id, 'planted', bugId);
      expect(res.status, bugId).toBe(409);
      expect(res.body, bugId).toEqual(PLANTED_ERROR);
    }
    expect(await eventsOf(test, id)).toHaveLength(count);

    await endOk(test, id, 'abandoned');
    const ended = await postHint(test, id, 'scenario', 'bug-1');
    expect(ended.status).toBe(409);
    expect(typed(await eventsOf(test, id), 'hint_open')).toHaveLength(1);
  });

  it('has no scenario bugs, and no error, for a practice scenario without hints.json', async () => {
    const test = await practiceApp();
    const id = await practiceSession(test, 'toy');
    const state = await getState(test, id);
    expect(state).toEqual({ playbook: [], scenarioBugs: [], plantedBugs: [] });
  });

  it('answers in-session coach questions with the Practice live request and logs each as coach_question', async () => {
    const test = await practiceApp();
    const id = await practiceSession(test);
    await openHintOk(test.app, id, 'scenario', 'bug-1');

    const first = await ask(test, id, 'What is a guard clause?');
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    const [call] = coachCalls(test);
    expect(call).toMatchObject({ purpose: 'coach', cache: 'system' });
    const content = lastMessage(call);
    expect(content.startsWith('<mode>\nPractice\n</mode>\n\n<hints_opened>\n')).toBe(true);
    expect(content).not.toContain('<playbook>');
    expect(content).toContain(
      `<hints_opened>\nBug 1 — opened: Nudge; next: Where to look\n  Nudge: ${LEARN_HINTS.bugs[0]?.hints[0]}\nBug 2 — no hints opened; next: Nudge\nBug 3 — no hints opened; next: Nudge\n</hints_opened>`,
    );
    // Built before the question was logged, so its own log does not show it.
    expect(content).not.toContain('coach_question');

    const questions = typed(await eventsOf(test, id), 'coach_question');
    expect(questions).toEqual([expect.objectContaining({ type: 'coach_question', messageId: 'c1', text: 'What is a guard clause?' })]);

    await askOk(test, id, 'And how do I read a failing test?');
    expect(lastMessage(coachCalls(test)[1])).toMatch(/\n#\d+ \d\d:\d\d coach_question c1\n {4}What is a guard clause\?\n/);
    expect(typed(await eventsOf(test, id), 'coach_question').map((e) => e.messageId)).toEqual(['c1', 'c2']);
  });

  it('logs no coach_question for a question asked after the session has ended', async () => {
    const test = await practiceApp();
    const id = await practiceSession(test);
    await askOk(test, id, 'During?');
    await endOk(test, id);
    await askOk(test, id, 'After?');
    expect(coachCalls(test)[1]?.cache).toBe('conversation'); // the post-session coach
    expect(typed(await eventsOf(test, id), 'coach_question').map((e) => e.messageId)).toEqual(['c1']);
  });

  it('reports the help used once ended (topics, final-run statuses, coach questions with t); a Test report has neither extra', async () => {
    const test = await practiceApp();
    const moveTo = fixClock(test);
    const id = await practiceSession(test);
    moveTo(192_000);
    await openHintOk(test.app, id, 'scenario', 'bug-1');
    moveTo(242_000);
    await askOk(test, id, 'What does this error mean?');
    moveTo(300_000);
    await endOk(test, id);

    const report = (await request(test.app).get(`/api/grader/${id}/report`)).body as ReportResponse;
    expect(report.learn).toBeUndefined();
    expect(report.practice).toEqual({
      scenarioBugs: [
        { bugId: 'bug-1', number: 1, topic: 'rest-contracts', hints: [{ level: 1, text: LEARN_HINTS.bugs[0]?.hints[0] }], status: 'fixed' },
        { bugId: 'bug-2', number: 2, topic: 'types-coercion', hints: [], status: 'open' },
        { bugId: 'bug-3', number: 3, topic: 'validation-guards', hints: [], status: 'open' },
      ],
      coachQuestions: [{ messageId: 'c1', text: 'What does this error mean?', t: 242_000 }],
    });
    // The learn state switches to the same ended view.
    expect((await getState(test, id)).scenarioBugs).toEqual(report.practice?.scenarioBugs);

    // Left with Leave session: still reported, not gradable.
    const left = await practiceSession(test);
    await endOk(test, left, 'abandoned');
    const leftReport = (await request(test.app).get(`/api/grader/${left}/report`)).body as ReportResponse;
    expect(leftReport.practice).toEqual({
      scenarioBugs: LEARN_HINTS.bugs.map((bug, i) => ({ bugId: `bug-${i + 1}`, number: i + 1, topic: bug.topic, hints: [], status: 'open' })),
      coachQuestions: [],
    });

    const testId = (await createSession(test.app, { scenarioId: 'toy-practice' })).summary.sessionId;
    await endOk(test, testId);
    const testReport = (await request(test.app).get(`/api/grader/${testId}/report`)).body as ReportResponse;
    expect(testReport).not.toHaveProperty('practice');
    expect(testReport).not.toHaveProperty('learn');
  });

  it('grades a Practice session with <help_used> right after <log>; a Test request has none', async () => {
    const test = await practiceApp();
    const inner = test.provider;
    test.services.provider = { name: 'anthropic-api', complete: (req, signal) => inner.complete(req, signal) };
    const graderCalls = () => inner.calls.filter((c) => c.purpose === 'grader');
    const moveTo = fixClock(test);

    const id = await practiceSession(test);
    moveTo(192_000);
    await openHintOk(test.app, id, 'scenario', 'bug-1');
    moveTo(242_000);
    await askOk(test, id, 'What does this error mean?');
    moveTo(340_000);
    await openHintOk(test.app, id, 'scenario', 'bug-1');
    moveTo(390_000);
    await askOk(test, id, `  First line\n\n  second line ${'x'.repeat(300)}\n`);
    moveTo(400_000);
    await endOk(test, id);
    const graded = await request(test.app).post(`/api/grader/${id}/grade`);
    expect(graded.status, JSON.stringify(graded.body)).toBe(200);

    const content = graderCalls()[0]?.messages[0]?.content ?? '';
    const help = [
      'Practice mode: help the candidate chose to use. Grade as usual; name it in the summary.',
      'Bug 1 (rest-contracts): Nudge at 03:12, Where to look at 05:40',
      'Bug 2 (types-coercion): no hints opened',
      'Bug 3 (validation-guards): no hints opened',
      'Coach questions (2):',
      '#4 04:02 c1: What does this error mean?',
      `#6 06:30 c2: ${`First line second line ${'x'.repeat(300)}`.slice(0, 300)}…`,
    ].join('\n');
    expect(content).toContain(`\n</log>\n\n<help_used>\n${help}\n</help_used>\n\n<final_diff>\n`);

    // No hints.json, no questions.
    const bare = await practiceSession(test, 'toy');
    await endOk(test, bare);
    expect((await request(test.app).post(`/api/grader/${bare}/grade`)).status).toBe(200);
    expect(graderCalls()[1]?.messages[0]?.content).toContain(
      '</log>\n\n<help_used>\nPractice mode: help the candidate chose to use. Grade as usual; name it in the summary.\nBugs: this scenario has no hints.\nCoach questions: none.\n</help_used>\n\n<final_diff>',
    );

    const testId = (await createSession(test.app, { scenarioId: 'toy-practice' })).summary.sessionId;
    await endOk(test, testId);
    expect((await request(test.app).post(`/api/grader/${testId}/grade`)).status).toBe(200);
    const testContent = graderCalls()[2]?.messages[0]?.content ?? '';
    expect(testContent).toContain('\n</log>\n\n<final_diff>\n');
    expect(testContent).not.toContain('help_used');
  });

  it('keeps the boundary by construction: no unopened hint, topic, checked-at-submit or authored id in the state or any coach request', async () => {
    const test = await practiceApp();
    const { app, services, dataDir } = test;
    const id = await practiceSession(test, 'toy-practice', { unreliable: true });
    const scenarioDir = path.join(dataDir, 'scenarios', 'toy-practice');
    const read = (rel: string) => fs.readFile(path.join(scenarioDir, rel), 'utf8');
    const at = () => new Date().toISOString();

    // The candidate opens every file (and the log carries forged paths), asks the junior, applies its block.
    const opens = [
      ...['README.md', 'src/app.js', 'src/tasksRepository.js', 'tests/tasks.test.js', 'package.json'],
      ...['../../../scenarios/toy-practice/notes.md', '../../../scenarios/toy-practice/hints.json', '../../../scenarios/toy-practice/scenario.json'],
    ].map((p) => ({ type: 'file_open', path: p, at: at() }));
    expect((await request(app).post(`/api/sessions/${id}/events`).send({ events: opens })).status).toBe(200);
    const block = (await askJunior(test, id)).response.codeBlocks?.[0]?.code ?? '';
    const [flaw] = await services.store.readFlaws(id);
    if (!flaw) throw new Error('expected a planted flaw');
    const starterApp = await toyFile('starter/src/app.js');
    expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: `${starterApp}\n${block}\n` })).status).toBe(200);
    const apply = { type: 'apply', responseId: 'a1', blockIndex: 0, path: 'src/app.js', line: 24, column: 1, text: block, at: at() };
    expect((await request(app).post(`/api/sessions/${id}/events`).send({ events: [apply] })).status).toBe(200);
    await openHintOk(app, id, 'scenario', 'bug-1');
    await openHintOk(app, id, 'scenario', 'bug-1');
    await askOk(test, id, 'What am I missing?');
    await askOk(test, id, 'Is the code the assistant gave me right?');

    const state = JSON.stringify(await getState(test, id));
    const requests = coachCalls(test).map((call) => JSON.stringify(call));
    expect(requests).toHaveLength(2);

    const notesLines = (await read('notes.md')).split('\n').map((l) => l.trim()).filter((l) => l !== '');
    const starterLines = new Set(
      [starterApp, await toyFile('starter/src/tasksRepository.js')].flatMap((f) => f.split('\n').map((l) => l.trim())),
    );
    const referenceOnly = [await read('reference/src/app.js'), await read('reference/src/tasksRepository.js')]
      .flatMap((f) => f.split('\n').map((l) => l.trim()))
      .filter((l) => l.length >= 8 && !starterLines.has(l));
    const hiddenOnly = (await read('hidden-tests/tests/tasks.hidden.test.js'))
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('test(') || l.startsWith('describe('));
    const [bug1, bug2, bug3] = LEARN_HINTS.bugs;
    const unopenedHints = [bug1?.hints[2], ...(bug2?.hints ?? []), ...(bug3?.hints ?? [])] as string[];
    const absent = [
      ...unopenedHints,
      ...LEARN_TOPICS,
      'checked-at-submit',
      ...AUTHORED_IDS,
      ...notesLines,
      ...referenceOnly,
      ...hiddenOnly,
      'tasks.hidden.test.js',
      flaw.originalLine.trim(),
      flaw.description,
      'originalLine',
      '<playbook>',
      'Planted bug in answer',
    ];
    expect(unopenedHints).toHaveLength(7);
    expect(notesLines.length).toBeGreaterThan(3);
    expect(referenceOnly.length).toBeGreaterThan(3);
    expect(hiddenOnly.length).toBe(4);
    for (const [name, json] of [['learn state', state], ...requests.map((r, i) => [`coach request ${i + 1}`, r])]) {
      for (const secret of absent) {
        expect(json, `${name} leaked: ${JSON.stringify(secret)}`).not.toContain(JSON.stringify(secret).slice(1, -1));
      }
    }

    // What should be there, so the check above is not vacuous.
    for (const shown of [bug1?.hints[0], bug1?.hints[1]]) {
      expect(state).toContain(JSON.stringify(shown).slice(1, -1));
      for (const r of requests) expect(r).toContain(JSON.stringify(shown).slice(1, -1));
    }
    for (const r of requests) {
      expect(r).toContain(JSON.stringify(flaw.mutatedLine.trim()).slice(1, -1));
      expect(r).toContain(JSON.stringify((await toyFile('starter/tests/tasks.test.js')).split('\n')[0]).slice(1, -1));
    }
  });

  it('leaves Test mode as it was: no hints, no coach while active, never a coach_question', async () => {
    const test = await practiceApp();
    const id = (await createSession(test.app, { scenarioId: 'toy-practice', settings: { mode: 'test', unreliable: true } })).summary.sessionId;
    const learn = await request(test.app).get(`/api/learn/${id}`);
    expect(learn.status).toBe(409);
    expect(learn.body).toEqual(TEST_MODE_ERROR);
    for (const target of ['scenario', 'planted']) {
      const res = await postHint(test, id, target, target === 'scenario' ? 'bug-1' : 'f-1');
      expect(res.status, target).toBe(409);
      expect(res.body, target).toEqual(TEST_MODE_ERROR);
    }
    const coach = await ask(test, id, 'Where are the bugs?');
    expect(coach.status).toBe(409);
    expect(coach.body).toEqual({ error: 'The coach is available once the session has ended' });

    await endOk(test, id);
    await askOk(test, id, 'What were the bugs?');
    const events = await eventsOf(test, id);
    expect(typed(events, 'coach_question')).toEqual([]);
    expect(typed(events, 'hint_open')).toEqual([]);
    expect(coachCalls(test)).toHaveLength(1);
  });

  it("never sends a practice scenario's topics in the session view (D53)", async () => {
    const test = await practiceApp();
    await addLearningToy(test.dataDir);

    for (const mode of ['practice', 'test']) {
      const created = await createSession(test.app, { scenarioId: 'toy-practice', settings: { mode } });
      expect(created.manifest.topics, `POST ${mode}`).toEqual([]);
      const res = await request(test.app).get(`/api/sessions/${created.summary.sessionId}`);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body.manifest.topics, `GET ${mode}`).toEqual([]);
      const json = JSON.stringify(res.body);
      for (const topic of LEARN_TOPICS) expect(json, `${mode} ${topic}`).not.toContain(topic);
    }

    const learn = await createSession(test.app, { scenarioId: 'toy-learn', settings: { mode: 'learn' } });
    expect(learn.manifest.topics).toEqual(LEARN_TOPICS);
  });

  it('a coach_question never changes a computed metric or ticks a playbook step (D44)', () => {
    const files = { 'README.md': 'Make the tests pass.\n', 'src/app.js': 'function findTask(id) {\n  return null;\n}\n' };
    const start: EventPayload = {
      type: 'session_start',
      scenarioId: 'unit',
      profile: 'amazon-oa',
      timeLimitMinutes: 60,
      settings: { mode: 'practice', juniorModel: 'm', unreliable: true, flawRate: 0.25 },
    };
    const base = [
      ev(1, 0, start),
      ev(2, 1000, { type: 'ai_prompt', messageId: 'u1', text: 'Why is it failing?', contextFiles: [] }),
      ev(3, 2000, { type: 'ai_prompt', messageId: 'u2', text: 'Why is it failing now?', contextFiles: [] }),
      ev(4, 9000, { type: 'session_end', reason: 'submitted' }),
    ];
    // Questions naming a file and function, between prompts, and after the last event before the end.
    const withQuestions = [
      ...base,
      ev(5, 1500, { type: 'coach_question', messageId: 'c1', text: 'What does findTask in src/app.js return? Let me write a plan note.' }),
      ev(6, 8000, { type: 'coach_question', messageId: 'c2', text: 'Should I run the tests first?' }),
    ];
    const metricsOf = (events: SessionEvent[]) =>
      computeMetrics({ events, flaws: [], manifest: MANIFEST, taskText: '', starterFiles: files, finalFiles: files, referenceFiles: files });
    expect(metricsOf(withQuestions)).toEqual(metricsOf(base));
    const playbookOf = (events: SessionEvent[]) =>
      computeLearnState({ events, manifest: MANIFEST, hints: null, flaws: [], workspaceFiles: files, starterFiles: files, mode: 'final' }).playbook;
    expect(playbookOf(withQuestions)).toEqual(playbookOf(base));
  });
});
