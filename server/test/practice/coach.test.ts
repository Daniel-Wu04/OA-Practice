import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  CompletionRequest,
  JuniorMessageView,
  SendCoachMessageResponse,
  SendJuniorMessageResponse,
  TestRunResult,
} from '@lp/shared';
import { loadCoachSystemPrompt } from '../../src/coach/prompts';
import { explainFlaw } from '../../src/practice/flawExplain';
import { FakeProvider, ProviderError } from '../../src/providers';
import { assertToyInstalled, createSession, makeApp, rawEvents, REPLY, removeTmpDirs, toyFile, type TestApp } from './helpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

const COACH_MODEL = 'coach-model-from-config';
const ACTIVE_ERROR = { error: 'The coach is available once the session has ended' };

/** The final run is stubbed: these tests are about the coach, not Jest. */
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

const SECTIONS = [
  'task',
  'answer_key',
  'reference_diff',
  'final_diff',
  'outcome',
  'metrics',
  'planted_bugs',
  'log',
  'explain_check',
  'grader_report',
];

type Script = (req: CompletionRequest, coachIndex: number) => string;

/** Junior calls get REPLY; coach calls get `coach(req, n)` with n counting coach calls from 1. */
async function coachApp(coach: Script = (_req, n) => `Coach answer ${n}`, latencyMs = 0): Promise<TestApp> {
  let coachCalls = 0;
  const provider = new FakeProvider(
    (req) => {
      if (req.purpose !== 'coach') return REPLY;
      coachCalls += 1;
      return coach(req, coachCalls);
    },
    { latencyMs },
  );
  const test = await makeApp(provider);
  test.services.runTests = async () => FINAL_RUN;
  test.services.coachModel = COACH_MODEL;
  return test;
}

const coachCalls = (test: TestApp) => test.provider.calls.filter((c) => c.purpose === 'coach');
const coachFile = (test: TestApp, id: string) => path.join(test.services.store.dir(id), 'coach.jsonl');
const ask = (test: TestApp, id: string, text: unknown) => request(test.app).post(`/api/coach/${id}/messages`).send({ text });

async function endedSession(test: TestApp, settings: object = {}): Promise<string> {
  const id = (await createSession(test.app, { scenarioId: 'toy', settings })).summary.sessionId;
  const ended = await request(test.app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' });
  expect(ended.status, JSON.stringify(ended.body)).toBe(200);
  return id;
}

describe('while the session is active', () => {
  it('answers GET and POST with 409 and writes nothing', async () => {
    const test = await coachApp();
    const id = (await createSession(test.app)).summary.sessionId;
    const listed = await request(test.app).get(`/api/coach/${id}/messages`);
    expect(listed.status).toBe(409);
    expect(listed.body).toEqual(ACTIVE_ERROR);
    const sent = await ask(test, id, 'What were the bugs?');
    expect(sent.status).toBe(409);
    expect(sent.body).toEqual(ACTIVE_ERROR);
    expect(coachCalls(test)).toHaveLength(0);
    await expect(fs.stat(coachFile(test, id))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('answers 404 for unknown and malformed sessions', async () => {
    const test = await coachApp();
    for (const id of ['s-20990101-000000-abcd', 'nope']) {
      expect((await request(test.app).get(`/api/coach/${id}/messages`)).status, id).toBe(404);
      expect((await ask(test, id, 'Hi?')).status, id).toBe(404);
    }
  });
});

describe('after the session has ended', () => {
  it('sends the session in system and the conversation in messages, and keeps the chat out of events.jsonl', async () => {
    const test = await coachApp();
    const { app, services } = test;
    const id = (await createSession(app, { scenarioId: 'toy', settings: { unreliable: true } })).summary.sessionId;
    const sent = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'How do I answer 201?', contextFiles: [] });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const block = (sent.body as SendJuniorMessageResponse).response.codeBlocks?.[0]?.code ?? '';
    const starter = await toyFile('starter/src/app.js');
    const content = `${starter}\n${block}\n`;
    expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content })).status).toBe(200);
    const apply = { type: 'apply', responseId: 'a1', blockIndex: 0, path: 'src/app.js', line: 1, column: 1, text: block, at: new Date().toISOString() };
    expect((await request(app).post(`/api/sessions/${id}/events`).send({ events: [apply] })).status).toBe(200);
    expect((await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' })).status).toBe(200);
    const answer = 'It creates the task and answers with its status.';
    expect((await request(app).post(`/api/grader/${id}/explain`).send({ answers: [{ blockId: 'a1:0', answer }] })).status).toBe(200);
    const [flaw] = await services.store.readFlaws(id);
    if (!flaw) throw new Error('expected a flaw');
    const eventsBefore = await rawEvents(test, id);

    // ---- first question
    const first = await ask(test, id, 'Why did the hidden tests fail?');
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    const one = first.body as SendCoachMessageResponse;
    expect(one.prompt).toEqual({ messageId: 'c1', role: 'user', text: 'Why did the hidden tests fail?', at: expect.any(String) });
    expect(one.response).toMatchObject({ messageId: 'k1', role: 'assistant', text: 'Coach answer 1', model: COACH_MODEL });
    expect(one.response.usage?.inputTokens).toBeGreaterThan(0);
    expect(one.response.usage?.outputTokens).toBeGreaterThan(0);

    const [call] = coachCalls(test);
    if (!call) throw new Error('expected a coach call');
    expect(call).toMatchObject({ purpose: 'coach', model: COACH_MODEL, maxTokens: 4096 });
    expect(call.messages).toEqual([{ role: 'user', content: 'Why did the hidden tests fail?' }]);
    expect(call.system.startsWith(`${loadCoachSystemPrompt()}\n\n<task>\n`)).toBe(true);
    const positions = SECTIONS.map((tag) => call.system.indexOf(`\n<${tag}>\n`));
    expect(positions.every((p) => p > 0), JSON.stringify(positions)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(call.system).not.toContain('<stages>'); // the toy has one stage
    expect(call.system).toContain(`<answer_key>\n${(await toyFile('notes.md')).trimEnd()}\n</answer_key>`);
    expect(call.system).toMatch(/<reference_diff>\n[\s\S]*title is required[\s\S]*<\/reference_diff>/);
    expect(call.system).toContain(`<final_diff>\n`);
    expect(call.system).toContain(`\n+${flaw.mutatedLine}\n`);
    expect(call.system).toContain('<outcome>\n{"kind":"tests","passed":5,"total":7}\n</outcome>');
    expect(call.system).toMatch(
      new RegExp(`<planted_bugs>\\n${flaw.id} ${flaw.operator} \\(shipped(, applied at #\\d+)?\\): `),
    );
    expect(call.system).toContain(explainFlaw(flaw, 'shipped'));
    expect(call.system).toContain(`  AI wrote:  ${flaw.mutatedLine.trim()}\n`);
    expect(call.system).toMatch(/<log>\n#1 00:00 session_start /);
    expect(call.system).toContain(`Answer: ${answer}`);
    expect(call.system).toContain('<grader_report>\nnot graded\n</grader_report>');

    // ---- second question: the earlier pair comes first, and the session material is unchanged (cacheable)
    const second = await ask(test, id, 'What should I do next time?');
    expect(second.status, JSON.stringify(second.body)).toBe(200);
    const two = second.body as SendCoachMessageResponse;
    expect(two.prompt.messageId).toBe('c2');
    expect(two.response).toMatchObject({ messageId: 'k2', text: 'Coach answer 2', model: COACH_MODEL });
    const secondCall = coachCalls(test)[1];
    expect(secondCall?.messages).toEqual([
      { role: 'user', content: 'Why did the hidden tests fail?' },
      { role: 'assistant', content: 'Coach answer 1' },
      { role: 'user', content: 'What should I do next time?' },
    ]);
    expect(secondCall?.system).toBe(call.system);

    // ---- storage: coach.jsonl holds the conversation; events.jsonl is untouched
    const lines = (await fs.readFile(coachFile(test, id), 'utf8')).trimEnd().split('\n').map((l) => JSON.parse(l) as JuniorMessageView);
    expect(lines).toEqual([one.prompt, one.response, two.prompt, two.response]);
    expect(Object.keys(lines[0] ?? {}).sort()).toEqual(['at', 'messageId', 'role', 'text']);
    expect(Object.keys(lines[1] ?? {}).sort()).toEqual(['at', 'messageId', 'model', 'role', 'text', 'usage']);
    expect(await rawEvents(test, id)).toBe(eventsBefore);

    const listed = await request(app).get(`/api/coach/${id}/messages`);
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual([one.prompt, one.response, two.prompt, two.response]);
  });

  it('lists an empty conversation before the first question', async () => {
    const test = await coachApp();
    const id = await endedSession(test);
    const listed = await request(test.app).get(`/api/coach/${id}/messages`);
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual([]);
  });

  it('says none / not submitted for a session without flaws or answers, and includes a grader report once graded', async () => {
    const test = await coachApp();
    const { services } = test;
    const id = await endedSession(test);
    expect((await ask(test, id, 'Hi?')).status).toBe(200);
    const system = coachCalls(test)[0]?.system ?? '';
    expect(system).toContain('<planted_bugs>\nnone\n</planted_bugs>');
    expect(system).toContain('<explain_check>\nnot submitted\n</explain_check>');
    expect(system).toContain('<final_diff>\nno changes\n</final_diff>');

    const summary = await services.store.readSummary(id);
    await services.store.writeSummary({
      ...summary,
      status: 'graded',
      report: {
        gradedAt: '2026-10-10T10:00:00.000Z',
        model: 'grader',
        dimensions: [
          { dimension: 'approach', score: 3, evidence: [{ seq: 1, note: 'n' }], comment: 'Read the task first.' },
          { dimension: 'verification', score: 2, evidence: [{ seq: 1, note: 'n' }], comment: 'Ran tests late.' },
        ],
        hardFlags: [],
        moments: [],
        summary: 'A steady session.',
      },
    });
    expect((await ask(test, id, 'And now?')).status).toBe(200);
    expect(coachCalls(test)[1]?.system).toContain(
      '<grader_report>\nSummary: A steady session.\napproach: 3/4 — Read the task first.\nverification: 2/4 — Ran tests late.\n</grader_report>',
    );
  });
});

describe('coach guards', () => {
  it('validates the question', async () => {
    const test = await coachApp();
    const id = await endedSession(test);
    expect((await ask(test, id, '   ')).status).toBe(400);
    expect((await ask(test, id, '')).status).toBe(400);
    expect((await ask(test, id, 42)).status).toBe(400);
    expect((await request(test.app).post(`/api/coach/${id}/messages`).send({})).status).toBe(400);
    const long = await ask(test, id, 'x'.repeat(4_001));
    expect(long.status).toBe(400);
    expect(long.body).toEqual({ error: 'text must be at most 4000 characters' });
    expect(coachCalls(test)).toHaveLength(0);
    expect((await ask(test, id, 'x'.repeat(4_000))).status).toBe(200);
  });

  it('stops at 40 questions per session with 429', async () => {
    const test = await coachApp();
    const id = await endedSession(test);
    for (let i = 1; i <= 40; i += 1) {
      const res = await ask(test, id, `Question ${i}`);
      expect(res.status, `question ${i}`).toBe(200);
      expect(res.body.prompt.messageId).toBe(`c${i}`);
    }
    expect(coachCalls(test).at(-1)?.messages).toHaveLength(2 * 39 + 1);
    const limited = await ask(test, id, 'Question 41');
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'Question limit reached (40 per session)' });
    expect(coachCalls(test)).toHaveLength(40);
    expect((await request(test.app).get(`/api/coach/${id}/messages`)).body).toHaveLength(80);
  });

  it('answers a second concurrent question with 409', async () => {
    const test = await coachApp(undefined, 300);
    const id = await endedSession(test);
    const replies = await Promise.all([ask(test, id, 'One?'), ask(test, id, 'Two?')]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(replies.find((r) => r.status === 409)?.body).toEqual({ error: 'A question to the coach is already in flight' });
    expect(coachCalls(test)).toHaveLength(1);
    expect((await request(test.app).get(`/api/coach/${id}/messages`)).body).toHaveLength(2);
  });

  it("answers with a provider error's own status", async () => {
    const test = await coachApp(() => {
      throw new ProviderError(503, 'Rate limited by the API — try again shortly');
    });
    const id = await endedSession(test);
    const res = await ask(test, id, 'Hi?');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'The coach could not answer: Rate limited by the API — try again shortly' });
  });

  it('answers any other failure with 502 and a fixed message; the question stays logged but out of the history', async () => {
    const upstream = new Error('upstream down: secret detail');
    const test = await coachApp((_req, n) => {
      if (n === 1) throw upstream;
      return `Coach answer ${n}`;
    });
    const id = await endedSession(test);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await ask(test, id, 'First?');
      expect(res.status).toBe(502);
      expect(res.body).toEqual({ error: 'The coach could not answer' });
      expect(logged.mock.calls.flat()).toContain(upstream);
    } finally {
      logged.mockRestore();
    }
    const listed = (await request(test.app).get(`/api/coach/${id}/messages`)).body as JuniorMessageView[];
    expect(listed.map((m) => m.messageId)).toEqual(['c1']);

    const next = await ask(test, id, 'Second?');
    expect(next.status).toBe(200);
    expect((next.body as SendCoachMessageResponse).prompt.messageId).toBe('c2');
    expect((next.body as SendCoachMessageResponse).response.messageId).toBe('k2');
    expect(coachCalls(test)[1]?.messages).toEqual([{ role: 'user', content: 'Second?' }]);
  });
});
