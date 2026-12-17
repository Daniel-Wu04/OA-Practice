import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TestRunResult } from '@lp/shared';
import { FakeProvider } from '../../src/providers';
import { addToy, assertToyInstalled, createSession, eventsOf, makeApp, REPLY, removeTmpDirs, RUN_TIMEOUT } from './helpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

const statuses = (responses: { status: number }[]) => responses.map((r) => r.status).sort();

/** The final run is stubbed in the tests below: they are about ordering and guards, not Jest. */
const FINAL_RUN: TestRunResult = {
  completed: true,
  timedOut: false,
  passed: 5,
  failed: 2,
  skipped: 0,
  total: 7,
  durationMs: 12,
  tests: [],
  suiteErrors: [],
  output: '',
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('one at a time per session', () => {
  it(
    'answers a second concurrent test run with 409',
    async () => {
      const test = await makeApp();
      const { app } = test;
      const id = (await createSession(app)).summary.sessionId;
      const runs = await Promise.all([
        request(app).post(`/api/sessions/${id}/tests`),
        request(app).post(`/api/sessions/${id}/tests`),
      ]);
      expect(statuses(runs)).toEqual([200, 409]);
      expect(runs.find((r) => r.status === 409)?.body).toEqual({ error: 'Tests already running' });
      expect((await eventsOf(test, id)).filter((e) => e.type === 'test_run')).toHaveLength(1);
      // Once the first run is done, the next one is accepted.
      expect((await request(app).post(`/api/sessions/${id}/tests`)).status).toBe(200);
    },
    RUN_TIMEOUT,
  );

  it('answers a second concurrent junior message with 409', async () => {
    const test = await makeApp(new FakeProvider([REPLY], { latencyMs: 300 }));
    const { app, provider } = test;
    const id = (await createSession(app)).summary.sessionId;
    const send = () => request(app).post(`/api/junior/${id}/messages`).send({ text: 'Hello?', contextFiles: [] });
    const replies = await Promise.all([send(), send()]);
    expect(statuses(replies)).toEqual([200, 409]);
    expect(provider.calls).toHaveLength(1);
    expect((await eventsOf(test, id)).filter((e) => e.type === 'ai_prompt')).toHaveLength(1);
  });
});

describe('junior guards', () => {
  it('stops at 60 prompts per session with 429', async () => {
    const test = await makeApp(new FakeProvider(['No code in this answer.']));
    const { app, provider } = test;
    const id = (await createSession(app)).summary.sessionId;
    for (let i = 1; i <= 60; i += 1) {
      const res = await request(app).post(`/api/junior/${id}/messages`).send({ text: `Question ${i}`, contextFiles: [] });
      expect(res.status, `message ${i}`).toBe(200);
      expect(res.body.prompt.messageId).toBe(`u${i}`);
    }
    // History carries every earlier answered pair, in order.
    expect(provider.calls.at(-1)?.messages).toHaveLength(2 * 59 + 1);
    expect(provider.calls.at(-1)?.messages[0]).toEqual({ role: 'user', content: 'Question 1' });
    expect(provider.calls.at(-1)?.messages[1]).toEqual({ role: 'assistant', content: 'No code in this answer.' });

    const limited = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'Question 61', contextFiles: [] });
    expect(limited.status).toBe(429);
    expect(typeof limited.body.error).toBe('string');
    expect((await eventsOf(test, id)).filter((e) => e.type === 'ai_prompt')).toHaveLength(60);
    expect(provider.calls).toHaveLength(60);
  });

  it('refuses messages with 409 in a stage with aiAllowed: false', async () => {
    const test = await makeApp();
    const { app, provider, dataDir } = test;
    await addToy(dataDir, 'toy-quiet', (m) => {
      m.stages[0]!.aiAllowed = false;
    });
    const id = (await createSession(app, { scenarioId: 'toy-quiet' })).summary.sessionId;
    const res = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'Help?', contextFiles: [] });
    expect(res.status).toBe(409);
    expect(provider.calls).toHaveLength(0);
    expect((await eventsOf(test, id)).some((e) => e.type === 'ai_prompt')).toBe(false);
  });

  it('validates the message body', async () => {
    const { app } = await makeApp();
    const id = (await createSession(app)).summary.sessionId;
    const send = (body: object) => request(app).post(`/api/junior/${id}/messages`).send(body);
    expect((await send({ text: '   ', contextFiles: [] })).status).toBe(400);
    expect((await send({ text: 'x'.repeat(8_001), contextFiles: [] })).status).toBe(400);
    expect((await send({ text: 'hi' })).status).toBe(400);
    expect((await send({ text: 'hi', contextFiles: [1] })).status).toBe(400);
    expect((await send({ text: 'hi', contextFiles: Array(11).fill('src/app.js') })).status).toBe(400);
    expect((await send({ text: 'x'.repeat(8_000), contextFiles: Array(10).fill('src/app.js') })).status).toBe(200);
  });

  it('answers a provider failure with 502, a fixed message, and keeps the prompt logged', async () => {
    const upstream = new Error('upstream down: secret detail');
    const failing = new FakeProvider(() => {
      throw upstream;
    });
    const test = await makeApp(failing);
    const { app } = test;
    const id = (await createSession(app)).summary.sessionId;
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'Hi', contextFiles: [] });
      expect(res.status).toBe(502);
      expect(res.body).toEqual({ error: 'The assistant could not answer' });
      // The original error is kept server-side only.
      expect(logged.mock.calls.flat()).toContain(upstream);
    } finally {
      logged.mockRestore();
    }
    const events = await eventsOf(test, id);
    expect(events.filter((e) => e.type === 'ai_prompt')).toHaveLength(1);
    expect(events.some((e) => e.type === 'ai_response')).toBe(false);
    expect((await request(app).get(`/api/junior/${id}/messages`)).body).toHaveLength(1);
  });
});

describe('ending a session', () => {
  it('waits for a junior reply that is already being generated', async () => {
    const test = await makeApp(new FakeProvider([REPLY], { latencyMs: 400 }));
    const { app, provider, services } = test;
    services.runTests = async () => FINAL_RUN;
    const id = (await createSession(app)).summary.sessionId;

    const reply = request(app)
      .post(`/api/junior/${id}/messages`)
      .send({ text: 'Hello?', contextFiles: [] })
      .then((res) => res);
    while (provider.calls.length === 0) await sleep(5); // the prompt is logged and the model call is under way
    const end = await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' });
    const answered = await reply;

    expect(end.status, JSON.stringify(end.body)).toBe(200);
    expect(answered.status, JSON.stringify(answered.body)).toBe(200);
    const types = (await eventsOf(test, id)).map((e) => e.type);
    expect(types.indexOf('ai_response')).toBeGreaterThan(-1);
    expect(types.indexOf('ai_response')).toBeLessThan(types.indexOf('session_end'));
  });

  it('refuses client events with 409 during the final run, and does not count them', async () => {
    const test = await makeApp();
    const { app, services } = test;
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = () => {};
    const finalRunStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    services.runTests = async () => {
      started();
      await gate;
      return FINAL_RUN;
    };
    const id = (await createSession(app)).summary.sessionId;

    const end = request(app)
      .post(`/api/sessions/${id}/end`)
      .send({ reason: 'submitted' })
      .then((res) => res);
    await finalRunStarted;
    const note = { type: 'note', text: 'too late', at: new Date().toISOString() };
    const refused = await request(app).post(`/api/sessions/${id}/events`).send({ events: [note] });
    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatch(/is ending/);

    release();
    const ended = await end;
    expect(ended.status, JSON.stringify(ended.body)).toBe(200);
    expect(ended.body.summary.metrics.noteCount).toBe(0);
    expect((await eventsOf(test, id)).some((e) => e.type === 'note')).toBe(false);
  });
});

describe('report and explain guards', () => {
  it(
    'answers 409 while active and 400 for an unknown or empty answer once ended',
    async () => {
      const { app } = await makeApp();
      const id = (await createSession(app)).summary.sessionId;
      expect((await request(app).get(`/api/grader/${id}/report`)).status).toBe(409);
      const answers = { answers: [{ blockId: 'a1:0', answer: 'because' }] };
      expect((await request(app).post(`/api/grader/${id}/explain`).send(answers)).status).toBe(409);

      expect((await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' })).status).toBe(200);
      expect((await request(app).get(`/api/grader/${id}/report`)).status).toBe(200);
      const explain = (body: object) => request(app).post(`/api/grader/${id}/explain`).send(body);
      expect((await explain(answers)).status).toBe(400);
      expect((await explain({ answers: [] })).status).toBe(400);
      expect((await explain({ answers: [{ blockId: 'a1:0', answer: ' ' }] })).status).toBe(400);
      expect((await explain({})).status).toBe(400);
    },
    RUN_TIMEOUT,
  );

  it('rejects bad end reasons and unknown sessions', async () => {
    const { app } = await makeApp();
    const id = (await createSession(app)).summary.sessionId;
    expect((await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'bored' })).status).toBe(400);
    expect((await request(app).post(`/api/sessions/${id}/end`).send({})).status).toBe(400);
    const unknown = 's-20200101-000000-abcd';
    expect((await request(app).get(`/api/sessions/${unknown}`)).status).toBe(404);
    expect((await request(app).get(`/api/sessions/nope`)).status).toBe(404);
    expect((await request(app).post(`/api/sessions/${unknown}/tests`)).status).toBe(404);
    expect((await request(app).post(`/api/sessions/${unknown}/end`).send({ reason: 'submitted' })).status).toBe(404);
    expect((await request(app).get(`/api/junior/${unknown}/messages`)).status).toBe(404);
    expect((await request(app).get(`/api/grader/${unknown}/report`)).status).toBe(404);
  });
});

describe('POST /api/sessions errors', () => {
  it('maps unknown, malformed, broken and uninstalled scenarios', async () => {
    const { app, dataDir } = await makeApp();
    const create = (body: object) => request(app).post('/api/sessions').send(body);

    expect((await create({ scenarioId: 'nope' })).status).toBe(404);
    for (const scenarioId of ['Toy', '../toy', 'toy_1', '', 42]) {
      expect((await create({ scenarioId })).status, String(scenarioId)).toBe(400);
    }
    expect((await create({})).status).toBe(400);

    await addToy(dataDir, 'toy-broken', (m) => {
      m.timeLimitMinutes = 0;
    });
    const broken = await create({ scenarioId: 'toy-broken' });
    expect(broken.status).toBe(400);
    expect(broken.body.error).toMatch(/timeLimitMinutes/);

    await addToy(dataDir, 'toy-nodeps', undefined, { linkModules: false });
    const noDeps = await create({ scenarioId: 'toy-nodeps' });
    expect(noDeps.status).toBe(409);
    expect(noDeps.body.error).toMatch(/^Dependencies missing: run npm install in .*toy-nodeps[\\/]starter$/);
  });

  it('validates settings', async () => {
    const { app } = await makeApp();
    const create = (settings: unknown) => request(app).post('/api/sessions').send({ scenarioId: 'toy', settings });
    for (const settings of [
      'fast',
      [],
      { flawRate: 2 },
      { flawRate: -0.1 },
      { flawRate: '0.5' },
      { unreliable: 'yes' },
      { juniorModel: '' },
      { juniorModel: 'm'.repeat(101) },
      { juniorModel: 7 },
    ]) {
      const res = await create(settings);
      expect(res.status, JSON.stringify(settings)).toBe(400);
      expect(typeof res.body.error).toBe('string');
    }
    const ok = await create({ juniorModel: 'm'.repeat(100), flawRate: 1 });
    expect(ok.status).toBe(201);
    expect(ok.body.session.summary.settings).toEqual({ juniorModel: 'm'.repeat(100), unreliable: false, flawRate: 1, mode: 'test' });
  });
});

describe('body parsing errors', () => {
  it('answers malformed JSON with 400 and an oversized body with 413', async () => {
    const { app } = await makeApp();
    const bad = await request(app).post('/api/sessions').set('Content-Type', 'application/json').send('{ "scenarioId": ');
    expect(bad.status).toBe(400);
    expect(typeof bad.body.error).toBe('string');

    const huge = await request(app)
      .post('/api/sessions')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ scenarioId: 'toy', pad: 'x'.repeat(6 * 1024 * 1024) }));
    expect(huge.status).toBe(413);
    expect(typeof huge.body.error).toBe('string');
  });
});
