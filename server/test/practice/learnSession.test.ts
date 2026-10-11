import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  EndSessionResponse,
  JuniorMessageView,
  LearnStateResponse,
  LLMProvider,
  ReportResponse,
  SendJuniorMessageResponse,
  TestRunResult,
} from '@lp/shared';
import { createApp } from '../../src/app';
import { loadConfig, type Config } from '../../src/config';
import { createServices } from '../../src/practice';
import { FakeProvider } from '../../src/providers';
import { addToy, assertToyInstalled, createSession, eventsOf, makeApp, rawEvents, REPLY, removeTmpDirs, type TestApp } from './helpers';
import { addLearningToy, AUTHORED_IDS, GET_BY_ID, LEARN_HINTS, NO_TITLE, openHintOk, POST_201, runResult } from './learnHelpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

const FINAL_RUN: TestRunResult = runResult([POST_201], [GET_BY_ID, NO_TITLE]);

/** A toy app plus its learning copy; the final run is stubbed and counted. */
async function learnApp(): Promise<TestApp & { finalRuns: () => number }> {
  const test = await makeApp();
  await addLearningToy(test.dataDir);
  let runs = 0;
  test.services.runTests = async () => {
    runs += 1;
    return FINAL_RUN;
  };
  return { ...test, finalRuns: () => runs };
}

interface HasApp {
  app: Express;
}

const learnSession = async (test: HasApp) => (await createSession(test.app, { scenarioId: 'toy-learn' })).summary.sessionId;

async function ask(test: HasApp, id: string): Promise<SendJuniorMessageResponse> {
  const res = await request(test.app).post(`/api/junior/${id}/messages`).send({ text: 'How do I answer 201?', contextFiles: [] });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as SendJuniorMessageResponse;
}

async function end(test: HasApp, id: string, reason: string): Promise<EndSessionResponse> {
  const res = await request(test.app).post(`/api/sessions/${id}/end`).send({ reason });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as EndSessionResponse;
}

describe('junior: the planted-bug marker', () => {
  it('marks the flawed block in a Learn session, in the POST response and in the list', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    const { response } = await ask(test, id);
    const [flaw] = await test.services.store.readFlaws(id);
    if (!flaw) throw new Error('expected a flaw (rng 0 < rate 0.5)');
    expect(response.planted).toEqual({ flawId: flaw.id, blockIndex: flaw.blockIndex });
    // Nothing else about the flaw.
    const json = JSON.stringify(response);
    for (const leak of ['originalLine', 'mutatedLine', 'operator', flaw.originalLine.trim(), flaw.description]) {
      expect(json).not.toContain(leak);
    }

    const listed = (await request(test.app).get(`/api/junior/${id}/messages`)).body as JuniorMessageView[];
    expect(listed.map((m) => m.planted)).toEqual([undefined, { flawId: flaw.id, blockIndex: flaw.blockIndex }]);
    expect(listed[1]).toEqual(response);
    expect(await rawEvents(test, id)).not.toContain('planted');
  });

  it('marks nothing on an answer without a flaw', async () => {
    const test = await makeApp(new FakeProvider(['No code in this answer.']));
    await addLearningToy(test.dataDir);
    const id = await learnSession(test);
    const { response } = await ask(test, id);
    expect(response).not.toHaveProperty('planted');
  });

  it('never marks a flaw in a Test session', async () => {
    const test = await learnApp();
    const id = (await createSession(test.app, { scenarioId: 'toy', settings: { unreliable: true, flawRate: 1 } })).summary.sessionId;
    const { response } = await ask(test, id);
    expect(await test.services.store.readFlaws(id)).toHaveLength(1);
    expect(response).not.toHaveProperty('planted');
    const listed = (await request(test.app).get(`/api/junior/${id}/messages`)).body as JuniorMessageView[];
    expect(listed.every((m) => !('planted' in m))).toBe(true);
  });
});

describe('Leave session (abandoned)', () => {
  it('skips the final run: no test_run final, no outcome; still session_end, metrics, flaw outcomes and status ended', async () => {
    const test = await learnApp();
    const id = (await createSession(test.app, { scenarioId: 'toy', settings: { unreliable: true, flawRate: 1 } })).summary.sessionId;
    await ask(test, id);
    const ended = await end(test, id, 'abandoned');
    expect(test.finalRuns()).toBe(0);
    expect(ended.summary).toMatchObject({ status: 'ended', endReason: 'abandoned' });
    expect(ended.summary).not.toHaveProperty('outcome');
    expect(ended.summary.metrics).toMatchObject({ promptCount: 1, testRunCount: 0 });
    expect(ended.summary.flawOutcomes).toEqual([{ flawId: 'f-1', outcome: 'avoided' }]);
    const events = await eventsOf(test, id);
    expect(events.some((e) => e.type === 'test_run')).toBe(false);
    expect(events.at(-1)).toMatchObject({ type: 'session_end', reason: 'abandoned' });
    expect(await test.services.store.readSummary(id)).toEqual(ended.summary);
  });

  it('still runs the final tests for the other reasons', async () => {
    const test = await learnApp();
    const id = (await createSession(test.app)).summary.sessionId;
    const ended = await end(test, id, 'timeout');
    expect(test.finalRuns()).toBe(1);
    expect(ended.summary.outcome).toEqual({ kind: 'tests', passed: 1, total: 3 });
  });
});

describe('grading and the report', () => {
  const apiProvider: LLMProvider = { name: 'anthropic-api', complete: vi.fn() };

  /** An app whose provider looks real, so only the mode / end reason can turn grading off. */
  async function realProviderApp(): Promise<HasApp & { dataDir: string }> {
    const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-learn-grade-'));
    await addToy(dataDir);
    await addLearningToy(dataDir);
    const config: Config = { ...loadConfig({}), port: 0, dataDir };
    const services = createServices(config, { provider: apiProvider, runTests: async () => FINAL_RUN, rng: () => 0 });
    return { app: createApp({ config, services }), dataDir };
  }

  it("answers 409 to grading a Learn session or a session that was left; the report says grading isn't available", async () => {
    const test = await realProviderApp();
    try {
      const learnId = await learnSession(test);
      const activeLearn = await request(test.app).post(`/api/grader/${learnId}/grade`);
      expect(activeLearn.status).toBe(409);
      expect(activeLearn.body).toEqual({ error: "Learn sessions aren't graded." });
      await end(test, learnId, 'submitted');
      const learnGrade = await request(test.app).post(`/api/grader/${learnId}/grade`);
      expect(learnGrade.status).toBe(409);
      expect(learnGrade.body).toEqual({ error: "Learn sessions aren't graded." });
      expect(((await request(test.app).get(`/api/grader/${learnId}/report`)).body as ReportResponse).gradingAvailable).toBe(false);

      const leftId = (await createSession(test.app)).summary.sessionId;
      await end(test, leftId, 'abandoned');
      const leftGrade = await request(test.app).post(`/api/grader/${leftId}/grade`);
      expect(leftGrade.status).toBe(409);
      expect(leftGrade.body).toEqual({ error: "Sessions you left aren't graded." });
      const leftReport = (await request(test.app).get(`/api/grader/${leftId}/report`)).body as ReportResponse;
      expect(leftReport.gradingAvailable).toBe(false);
      expect(leftReport).not.toHaveProperty('learn');

      // A submitted Test session is still gradable.
      const testId = (await createSession(test.app)).summary.sessionId;
      await end(test, testId, 'submitted');
      expect(((await request(test.app).get(`/api/grader/${testId}/report`)).body as ReportResponse).gradingAvailable).toBe(true);
      expect(apiProvider.complete).not.toHaveBeenCalled();
    } finally {
      await fs.rm(test.dataDir, { recursive: true, force: true });
    }
  });

  it('adds the Learn debrief to the report, judged by the final run', async () => {
    const test = await learnApp();
    const id = await learnSession(test);
    await openHintOk(test.app, id, 'scenario', 'bug-2');
    await end(test, id, 'submitted');
    const report = (await request(test.app).get(`/api/grader/${id}/report`)).body as ReportResponse;
    const learn = report.learn as LearnStateResponse;
    // FINAL_RUN: POST_201 passes; GET_BY_ID and the hidden NO_TITLE fail.
    expect(learn.scenarioBugs.map((b) => [b.bugId, b.status])).toEqual([
      ['bug-1', 'fixed'],
      ['bug-2', 'open'],
      ['bug-3', 'open'],
    ]);
    expect(learn.scenarioBugs[1]?.hints).toEqual([{ level: 1, text: LEARN_HINTS.bugs[1]?.hints[0] }]);
    expect(learn.playbook.find((s) => s.id === 'submit')).toMatchObject({ done: true });
    expect(report.summary.outcome).toEqual({ kind: 'tests', passed: 1, total: 3 });
    expect(report.gradingAvailable).toBe(false);
  });

  it('has no learn field for a Test session', async () => {
    const test = await learnApp();
    const id = (await createSession(test.app)).summary.sessionId;
    await end(test, id, 'submitted');
    expect((await request(test.app).get(`/api/grader/${id}/report`)).body).not.toHaveProperty('learn');
  });
});

describe('authored bug ids stay on the server', () => {
  it('never sends a descriptive hints.json id (e.g. missing-title-validation) in any response, event or model request', async () => {
    const test = await learnApp();
    const { app } = test;
    expect(AUTHORED_IDS).toContain('missing-title-validation');
    const bodies: unknown[] = [];
    const keep = async (req: request.Test, status = 200) => {
      const res = await req;
      expect(res.status, JSON.stringify(res.body)).toBe(status);
      bodies.push(res.body);
      return res.body;
    };

    await keep(request(app).get('/api/scenarios'));
    const created = await keep(request(app).post('/api/sessions').send({ scenarioId: 'toy-learn' }), 201);
    const id = created.session.summary.sessionId as string;
    await keep(request(app).get(`/api/learn/${id}`));
    for (const bugId of ['bug-1', 'bug-2', 'bug-3']) {
      for (let level = 1; level <= 3; level += 1) await keep(request(app).post(`/api/learn/${id}/hints`).send({ target: 'scenario', bugId }));
    }
    await keep(request(app).post(`/api/junior/${id}/messages`).send({ text: 'How do I answer 201?', contextFiles: ['src/app.js'] }));
    await keep(request(app).get(`/api/junior/${id}/messages`));
    await keep(request(app).post(`/api/learn/${id}/hints`).send({ target: 'planted', bugId: 'f-1' }));
    await keep(request(app).post(`/api/coach/${id}/messages`).send({ text: 'Which bug should I start with?' }));
    await keep(request(app).get(`/api/sessions/${id}`));
    await keep(request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' }));
    await keep(request(app).get(`/api/learn/${id}`));
    await keep(request(app).get(`/api/grader/${id}/report`));
    await keep(request(app).post(`/api/coach/${id}/messages`).send({ text: 'What did I miss?' }));
    await keep(request(app).get(`/api/coach/${id}/messages`));
    await keep(request(app).get('/api/sessions'));

    const hintEvents = (await eventsOf(test, id)).filter((e) => e.type === 'hint_open');
    expect(hintEvents.map((e) => (e.type === 'hint_open' ? e.bugId : ''))).toEqual([
      ...['bug-1', 'bug-1', 'bug-1', 'bug-2', 'bug-2', 'bug-2', 'bug-3', 'bug-3', 'bug-3'],
      'f-1',
    ]);
    const everything = [JSON.stringify(bodies), await rawEvents(test, id), JSON.stringify(test.provider.calls)];
    expect(test.provider.calls.filter((c) => c.purpose === 'coach')).toHaveLength(2);
    for (const authored of AUTHORED_IDS) {
      for (const text of everything) expect(text, authored).not.toContain(authored);
    }
  });
});

describe('a Learn session end to end (fake provider, rng forcing a flaw)', () => {
  it('create → state → hints 1 and 2 for bug 1 → junior answer with a planted bug → planted hint 1 → leave → report', async () => {
    const test = await learnApp();
    const created = await createSession(test.app, { scenarioId: 'toy-learn', settings: { mode: 'learn' } });
    const id = created.summary.sessionId;
    expect(created.summary.settings).toEqual({ juniorModel: 'fake-junior', unreliable: true, flawRate: 0.5, mode: 'learn' });
    expect(created.summary).not.toHaveProperty('deadlineAt');

    const initial = (await request(test.app).get(`/api/learn/${id}`)).body as LearnStateResponse;
    expect(initial.scenarioBugs.map((b) => b.status)).toEqual(['open', 'open', 'checked-at-submit']);

    const bug1 = LEARN_HINTS.bugs[0]?.hints ?? [];
    expect((await openHintOk(test.app, id, 'scenario', 'bug-1')).hint).toEqual({ level: 1, text: bug1[0] });
    const second = await openHintOk(test.app, id, 'scenario', 'bug-1');
    expect(second.hint).toEqual({ level: 2, text: bug1[1] });
    expect(JSON.stringify(second)).not.toContain(bug1[2]);

    const { response } = await ask(test, id);
    expect(response.planted).toEqual({ flawId: 'f-1', blockIndex: 0 });

    const planted = await openHintOk(test.app, id, 'planted', 'f-1');
    expect(planted.hint.level).toBe(1);
    expect(planted.state.plantedBugs).toEqual([{ flawId: 'f-1', messageId: 'a1', blockIndex: 0, hints: [planted.hint], status: 'pending' }]);

    const left = await end(test, id, 'abandoned');
    expect(test.finalRuns()).toBe(0);
    expect(left.summary).not.toHaveProperty('outcome');

    const report = (await request(test.app).get(`/api/grader/${id}/report`)).body as ReportResponse;
    expect(report.gradingAvailable).toBe(false);
    expect(report.summary).toMatchObject({ status: 'ended', endReason: 'abandoned' });
    expect(report.summary).not.toHaveProperty('outcome');
    expect(report.learn?.scenarioBugs.map((b) => [b.bugId, b.hints.length, b.status])).toEqual([
      ['bug-1', 2, 'open'],
      ['bug-2', 0, 'open'],
      ['bug-3', 0, 'open'],
    ]);
    expect(report.learn?.plantedBugs).toEqual(planted.state.plantedBugs);
    expect(report.learn?.playbook.find((s) => s.id === 'submit')?.done).toBe(false);
    expect((await eventsOf(test, id)).map((e) => e.type)).toEqual([
      'session_start',
      'stage_start',
      'hint_open',
      'hint_open',
      'ai_prompt',
      'ai_response',
      'hint_open',
      'session_end',
    ]);
  });
});
