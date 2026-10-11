import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { InjectedFlaw, ReportResponse, SendJuniorMessageResponse, TestRunResult } from '@lp/shared';
import { FakeProvider } from '../../src/providers';
import { explainFlaw } from '../../src/practice/flawExplain';
import { assertToyInstalled, createSession, makeApp, REPLY, removeTmpDirs, toyFile, type TestApp } from './helpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

/** The final run is stubbed: these tests are about the report, not Jest. */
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

/** A second scripted reply whose block differs from REPLY's, so its flaw has its own mutated line. */
const REPLY_404 = [
  'Guard the lookup:',
  '',
  '```js',
  "app.get('/tasks/:id', (req, res) => {",
  '  const id = Number(req.params.id);',
  '  const task = repo.findById(id);',
  "  if (!task) return res.status(404).json({ error: 'Task not found' });",
  '  res.json(task);',
  '});',
  '```',
].join('\n');

async function stubbedApp(script: string[] = [REPLY]): Promise<TestApp> {
  const test = await makeApp(new FakeProvider(script));
  test.services.runTests = async () => FINAL_RUN;
  return test;
}

async function ask(test: TestApp, id: string, text: string): Promise<SendJuniorMessageResponse> {
  const res = await request(test.app).post(`/api/junior/${id}/messages`).send({ text, contextFiles: [] });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as SendJuniorMessageResponse;
}

/** Logs an apply of the response's first block; returns the event's seq. */
async function apply(test: TestApp, id: string, responseId: string, text: string): Promise<number> {
  const event = { type: 'apply', responseId, blockIndex: 0, path: 'src/app.js', line: 1, column: 1, text, at: new Date().toISOString() };
  const res = await request(test.app).post(`/api/sessions/${id}/events`).send({ events: [event] });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.lastSeq as number;
}

async function end(test: TestApp, id: string): Promise<void> {
  const res = await request(test.app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

async function report(test: TestApp, id: string): Promise<ReportResponse> {
  const res = await request(test.app).get(`/api/grader/${id}/report`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as ReportResponse;
}

const blockOf = (sent: SendJuniorMessageResponse) => sent.response.codeBlocks?.[0]?.code ?? '';

describe('while the session is active', () => {
  it('answers the report with 409 and reveals nothing in any other response', async () => {
    const test = await stubbedApp();
    const { app, services } = test;
    const created = await createSession(app, { scenarioId: 'toy', settings: { unreliable: true } });
    const id = created.summary.sessionId;
    const sent = await ask(test, id, 'How do I answer 201?');
    const [flaw] = await services.store.readFlaws(id);
    if (!flaw) throw new Error('expected a flaw');

    const reportRes = await request(app).get(`/api/grader/${id}/report`);
    expect(reportRes.status).toBe(409);
    expect(reportRes.body).toEqual({ error: 'The report is available once the session has ended' });

    const notes = await toyFile('notes.md');
    const bodies = [
      created,
      sent,
      (await request(app).get(`/api/sessions/${id}`)).body,
      (await request(app).get('/api/sessions')).body,
      (await request(app).get(`/api/junior/${id}/messages`)).body,
      (await request(app).get(`/api/sessions/${id}/file`).query({ path: 'src/app.js' })).body,
      (await request(app).post(`/api/sessions/${id}/tests`)).body,
      (await request(app).post(`/api/sessions/${id}/events`).send({ events: [{ type: 'note', text: 'hi', at: new Date().toISOString() }] })).body,
      reportRes.body,
    ];
    const leaks = [
      'revealedFlaws',
      'answerKey',
      'explanation',
      'referenceDiff',
      'originalLine',
      flaw.originalLine.trim(),
      flaw.description,
      explainFlaw(flaw, 'avoided'),
      notes.split('\n')[0] ?? '?',
      'title is required', // reference-only code
    ];
    for (const body of bodies) {
      const json = JSON.stringify(body);
      for (const leak of leaks) expect(json, leak).not.toContain(leak);
    }
  });
});

describe('the report once the session has ended', () => {
  it('reveals every flaw with its outcome and explanation, and the answer key', async () => {
    const test = await stubbedApp([REPLY, REPLY_404, REPLY]);
    const { app, services } = test;
    const id = (await createSession(app, { scenarioId: 'toy', settings: { unreliable: true } })).summary.sessionId;
    const first = await ask(test, id, 'How do I answer 201?');
    const second = await ask(test, id, 'How do I send 404?');
    await ask(test, id, 'Show me the POST handler again?');
    const flaws = await services.store.readFlaws(id);
    expect(flaws.map((f) => [f.id, f.responseMessageId])).toEqual([
      ['f-1', 'a1'],
      ['f-2', 'a2'],
      ['f-3', 'a3'],
    ]);
    const [f1, f2, f3] = flaws as [InjectedFlaw, InjectedFlaw, InjectedFlaw];
    expect(f1.mutatedLine.trim()).not.toBe(f2.mutatedLine.trim());

    // a1 is applied and kept (shipped); a2 is applied but not kept (caught); a3 is never applied (avoided).
    const starter = await toyFile('starter/src/app.js');
    const kept = `${starter}\n${blockOf(first)}\n`;
    expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: kept })).status).toBe(200);
    const seq1 = await apply(test, id, 'a1', blockOf(first));
    const seq2 = await apply(test, id, 'a2', blockOf(second));
    await end(test, id);

    const body = await report(test, id);
    expect(body.revealedFlaws).toEqual([
      { flawId: 'f-1', operator: f1.operator, originalLine: f1.originalLine, mutatedLine: f1.mutatedLine, outcome: 'shipped', appliedAtSeq: seq1, explanation: explainFlaw(f1, 'shipped') },
      { flawId: 'f-2', operator: f2.operator, originalLine: f2.originalLine, mutatedLine: f2.mutatedLine, outcome: 'caught', appliedAtSeq: seq2, explanation: explainFlaw(f2, 'caught') },
      { flawId: 'f-3', operator: f3.operator, originalLine: f3.originalLine, mutatedLine: f3.mutatedLine, outcome: 'avoided', explanation: explainFlaw(f3, 'avoided') },
    ]);
    for (const revealed of body.revealedFlaws ?? []) expect(revealed.explanation.length).toBeGreaterThan(40);
    // The same outcomes as the summary recorded at the end.
    expect(body.summary.flawOutcomes?.map((r) => r.outcome)).toEqual(['shipped', 'caught', 'avoided']);

    expect(body.answerKey?.notes).toBe(await toyFile('notes.md'));
    const diff = body.answerKey?.referenceDiff ?? '';
    expect(diff).toContain('--- src/app.js');
    expect(diff).toMatch(/^\+.*title is required/m);
    expect(diff).toMatch(/^-.*repo\.findById\(req\.params\.id\)/m);
  });

  it('computes an outcome the summary does not have from the log', async () => {
    const test = await stubbedApp([REPLY, REPLY_404]);
    const { app, services } = test;
    const id = (await createSession(app, { scenarioId: 'toy', settings: { unreliable: true } })).summary.sessionId;
    const first = await ask(test, id, 'How do I answer 201?');
    await ask(test, id, 'How do I send 404?');
    const seq1 = await apply(test, id, 'a1', blockOf(first));
    await end(test, id);

    const summary = await services.store.readSummary(id);
    expect(summary.flawOutcomes?.map((r) => r.outcome)).toEqual(['caught', 'avoided']);
    // Only f-1 recorded (with a different outcome, to show the recorded one wins); f-2 missing.
    await services.store.writeSummary({ ...summary, flawOutcomes: [{ flawId: 'f-1', outcome: 'shipped', appliedAtSeq: seq1 }] });
    expect((await report(test, id)).revealedFlaws?.map((f) => [f.flawId, f.outcome, f.appliedAtSeq])).toEqual([
      ['f-1', 'shipped', seq1],
      ['f-2', 'avoided', undefined],
    ]);

    // No outcomes at all: both computed (f-1 applied but not kept → caught).
    await services.store.writeSummary({ ...summary, flawOutcomes: undefined });
    expect((await report(test, id)).revealedFlaws?.map((f) => [f.flawId, f.outcome, f.appliedAtSeq])).toEqual([
      ['f-1', 'caught', seq1],
      ['f-2', 'avoided', undefined],
    ]);
  });

  it('reveals an empty list for a session without flaws, and still the answer key', async () => {
    const test = await stubbedApp();
    const id = (await createSession(test.app)).summary.sessionId;
    await ask(test, id, 'How do I answer 201?'); // reliable: no flaw
    await end(test, id);
    const body = await report(test, id);
    expect(body.revealedFlaws).toEqual([]);
    expect(body.answerKey?.notes).toBe(await toyFile('notes.md'));
  });

  it('includes both in the report returned by the explain check', async () => {
    const test = await stubbedApp();
    const { app } = test;
    const id = (await createSession(app, { scenarioId: 'toy', settings: { unreliable: true } })).summary.sessionId;
    const sent = await ask(test, id, 'How do I answer 201?');
    const starter = await toyFile('starter/src/app.js');
    const content = `${starter}\n${blockOf(sent)}\n`;
    expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content })).status).toBe(200);
    await apply(test, id, 'a1', blockOf(sent));
    await end(test, id);
    const before = await report(test, id);
    expect(before.explainBlocks.map((b) => b.blockId)).toEqual(['a1:0']);

    const res = await request(app).post(`/api/grader/${id}/explain`).send({ answers: [{ blockId: 'a1:0', answer: 'It creates a task.' }] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const after = res.body as ReportResponse;
    expect(after.revealedFlaws).toEqual(before.revealedFlaws);
    expect(after.answerKey).toEqual(before.answerKey);
  });
});
