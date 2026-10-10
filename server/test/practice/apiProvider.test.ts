import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  RUBRIC_DIMENSIONS,
  type CompletionRequest,
  type CompletionResult,
  type EndSessionResponse,
  type GradeResponse,
  type JuniorMessageView,
  type LLMProvider,
  type ReportResponse,
  type SendJuniorMessageResponse,
  type TestRunResult,
  type TokenUsage,
} from '@lp/shared';
import { createApp } from '../../src/app';
import { loadConfig, type Config } from '../../src/config';
import { createServices, type PracticeServices } from '../../src/practice';
import { FakeProvider, ProviderError } from '../../src/providers';
import { addToy, assertToyInstalled, createSession, fixedApp, REPLY, toyFile } from './helpers';

const JUNIOR_MODEL = 'junior-model-from-config';
const GRADER_MODEL = 'grader-model-from-config';
const JUNIOR_USAGE: TokenUsage = { inputTokens: 1200, outputTokens: 150, cacheReadTokens: 900, cacheWriteTokens: 0 };
const GRADER_USAGE: TokenUsage = { inputTokens: 9000, outputTokens: 2100, cacheWriteTokens: 8000 };

/** The final run is stubbed: these tests are about grading, not Jest. */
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

type Complete = (req: CompletionRequest, signal?: AbortSignal) => Promise<CompletionResult>;

function result(text: string, model: string, usage: TokenUsage): CompletionResult {
  return { text, model, usage, stopReason: 'end_turn', latencyMs: 7 };
}

/** Junior calls get REPLY (one js block); grader calls get `grader()`. */
function stubComplete(grader: () => Promise<CompletionResult> = async () => result(graderReply(), GRADER_MODEL, GRADER_USAGE)) {
  return vi.fn<Complete>(async (req) => (req.purpose === 'junior' ? result(REPLY, JUNIOR_MODEL, JUNIOR_USAGE) : grader()));
}

const tmpDirs: string[] = [];

interface StubApp {
  app: Express;
  services: PracticeServices;
}

async function makeStubApp(provider: LLMProvider): Promise<StubApp> {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-api-provider-test-'));
  tmpDirs.push(dataDir);
  await addToy(dataDir);
  const config: Config = { ...loadConfig({}), port: 0, dataDir, juniorModel: JUNIOR_MODEL, graderModel: GRADER_MODEL };
  const services = createServices(config, { provider, runTests: async () => FINAL_RUN, rng: () => 0 });
  return { app: createApp({ config, services }), services };
}

const apiProvider = (complete: Complete): LLMProvider => ({ name: 'anthropic-api', complete });

async function endSession(app: Express, id: string): Promise<EndSessionResponse> {
  const res = await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as EndSessionResponse;
}

/** Asks the junior, applies its block over the POST handler, then ends: one explain block, `a1:0`. */
async function endedSessionWithAppliedBlock(app: Express): Promise<string> {
  const id = (await createSession(app)).summary.sessionId;
  const sent = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'How do I set 201?', contextFiles: ['src/app.js'] });
  expect(sent.status, JSON.stringify(sent.body)).toBe(200);
  const block = (sent.body as SendJuniorMessageResponse).response.codeBlocks?.[0]?.code ?? '';
  const fixed = await fixedApp();
  const postHandler = fixed.slice(fixed.indexOf("app.post('/tasks'"), fixed.indexOf('module.exports')).trimEnd();
  const applied = fixed.replace(postHandler, block);
  expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: applied })).status).toBe(200);
  const at = new Date().toISOString();
  const apply = { type: 'apply', responseId: 'a1', blockIndex: 0, path: 'src/app.js', line: 18, column: 1, text: block, at };
  expect((await request(app).post(`/api/sessions/${id}/events`).send({ events: [apply] })).status).toBe(200);
  const ended = await endSession(app, id);
  expect(ended.explainBlocks.map((b) => b.blockId)).toEqual(['a1:0']);
  return id;
}

const graderCalls = (complete: ReturnType<typeof stubComplete>) => complete.mock.calls.filter(([req]) => req.purpose === 'grader');

beforeAll(assertToyInstalled);
afterAll(async () => {
  await Promise.all(tmpDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
});

describe('session creation with a real provider', () => {
  it('defaults juniorModel to config.juniorModel', async () => {
    const { app } = await makeStubApp(apiProvider(stubComplete()));
    expect((await createSession(app)).summary.settings.juniorModel).toBe(JUNIOR_MODEL);
  });

  it('keeps a juniorModel the request sets', async () => {
    const { app } = await makeStubApp(apiProvider(stubComplete()));
    const view = await createSession(app, { scenarioId: 'toy', settings: { juniorModel: 'claude-sonnet-5-5' } });
    expect(view.summary.settings.juniorModel).toBe('claude-sonnet-5-5');
  });

  it('keeps fake-junior with the fake provider', async () => {
    const { app } = await makeStubApp(new FakeProvider([REPLY]));
    expect((await createSession(app)).summary.settings.juniorModel).toBe('fake-junior');
  });
});

describe('junior messages carry usage', () => {
  it('returns usage on the assistant view when sending and listing', async () => {
    const complete = stubComplete();
    const { app } = await makeStubApp(apiProvider(complete));
    const id = (await createSession(app)).summary.sessionId;
    const sent = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'Hi', contextFiles: [] });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const { prompt, response } = sent.body as SendJuniorMessageResponse;
    expect(response).toMatchObject({ role: 'assistant', model: JUNIOR_MODEL, usage: JUNIOR_USAGE });
    expect(prompt.usage).toBeUndefined();
    expect(complete.mock.calls[0]?.[0].model).toBe(JUNIOR_MODEL);

    const listed = (await request(app).get(`/api/junior/${id}/messages`)).body as JuniorMessageView[];
    expect(listed).toEqual([prompt, response]);
    expect(listed[1]?.usage).toEqual(JUNIOR_USAGE);
  });

  it("answers with a provider error's own status (e.g. 503 when rate limited)", async () => {
    const complete = vi.fn<Complete>(async () => {
      throw new ProviderError(503, 'Rate limited by the API — try again shortly');
    });
    const { app } = await makeStubApp(apiProvider(complete));
    const id = (await createSession(app)).summary.sessionId;
    const res = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'Hi', contextFiles: [] });
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('Rate limited by the API');
  });
});

describe('POST /api/grader/:sessionId/grade', () => {
  it('grades an ended session once and saves the report with usage', async () => {
    const complete = stubComplete();
    const { app, services } = await makeStubApp(apiProvider(complete));
    const id = await endedSessionWithAppliedBlock(app);
    const answer = 'It creates the task and answers 201 with it.';
    expect((await request(app).post(`/api/grader/${id}/explain`).send({ answers: [{ blockId: 'a1:0', answer }] })).status).toBe(200);

    const before = (await request(app).get(`/api/grader/${id}/report`)).body as ReportResponse;
    expect(before.gradingAvailable).toBe(true);

    const graded = await request(app).post(`/api/grader/${id}/grade`);
    expect(graded.status, JSON.stringify(graded.body)).toBe(200);
    const { summary } = graded.body as GradeResponse;
    expect(summary.status).toBe('graded');
    expect(summary.report).toMatchObject({ model: GRADER_MODEL, summary: 'A steady session.', usage: GRADER_USAGE });
    expect(summary.report?.dimensions.map((d) => d.score)).toEqual([3, 3, 3, 3, 3]);
    expect({ ...summary, status: 'ended', report: undefined }).toEqual({ ...before.summary, report: undefined });
    expect(await services.store.readSummary(id)).toEqual(summary);

    // The one grading call: config.graderModel, 16000 tokens, the notes, the outcome and the stored answer.
    const calls = graderCalls(complete);
    expect(calls).toHaveLength(1);
    const [req, signal] = calls[0] ?? [];
    expect(req).toMatchObject({ purpose: 'grader', model: GRADER_MODEL, maxTokens: 16000 });
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
    const content = req?.messages[0]?.content ?? '';
    expect(content).toContain(`<planted_bugs>\n${(await toyFile('notes.md')).trimEnd()}\n</planted_bugs>`);
    expect(content).toContain('<outcome>\n{"kind":"tests","passed":5,"total":7}\n</outcome>');
    expect(content).toContain(`Answer: ${answer}`);

    const report = (await request(app).get(`/api/grader/${id}/report`)).body as ReportResponse;
    expect(report.summary).toEqual(summary);

    const again = await request(app).post(`/api/grader/${id}/grade`);
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'Already graded' });
    expect(graderCalls(complete)).toHaveLength(1);
  });

  it('leaves unanswered explain blocks out', async () => {
    const complete = stubComplete();
    const { app } = await makeStubApp(apiProvider(complete));
    const id = await endedSessionWithAppliedBlock(app);
    expect((await request(app).post(`/api/grader/${id}/grade`)).status).toBe(200);
    const content = graderCalls(complete)[0]?.[0].messages[0]?.content ?? '';
    expect(content).toContain('<explain_check>\nnot submitted\n</explain_check>');
  });

  it('answers 409 while the session is active', async () => {
    const complete = stubComplete();
    const { app } = await makeStubApp(apiProvider(complete));
    const id = (await createSession(app)).summary.sessionId;
    const res = await request(app).post(`/api/grader/${id}/grade`);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Grading is available once the session has ended' });
    expect(graderCalls(complete)).toHaveLength(0);
  });

  it('answers 404 for an unknown session', async () => {
    const { app } = await makeStubApp(apiProvider(stubComplete()));
    expect((await request(app).post('/api/grader/s-20990101-000000-abcd/grade')).status).toBe(404);
  });

  it('answers 501 on the fake provider, and the report says grading is unavailable', async () => {
    const provider = new FakeProvider([REPLY]);
    const { app } = await makeStubApp(provider);
    const id = (await createSession(app)).summary.sessionId;
    await endSession(app, id);
    const res = await request(app).post(`/api/grader/${id}/grade`);
    expect(res.status).toBe(501);
    expect(res.body).toEqual({ error: 'Grading needs the API provider — set PRACTICE_PROVIDER=anthropic' });
    expect(provider.calls).toHaveLength(0);
    expect(((await request(app).get(`/api/grader/${id}/report`)).body as ReportResponse).gradingAvailable).toBe(false);
  });

  it('answers 502 with the parser reason when the grader returns junk, and saves nothing', async () => {
    const complete = stubComplete(async () => result('Sorry, I cannot grade this.', GRADER_MODEL, GRADER_USAGE));
    const { app, services } = await makeStubApp(apiProvider(complete));
    const id = (await createSession(app)).summary.sessionId;
    await endSession(app, id);
    const res = await request(app).post(`/api/grader/${id}/grade`);
    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/^The grader returned an invalid report: Grader output is not valid JSON: /);
    const stored = await services.store.readSummary(id);
    expect(stored.status).toBe('ended');
    expect(stored.report).toBeUndefined();
  });

  it("answers with the provider error's status and message", async () => {
    const complete = stubComplete(async () => {
      throw new ProviderError(503, 'Rate limited by the API — try again shortly');
    });
    const { app, services } = await makeStubApp(apiProvider(complete));
    const id = (await createSession(app)).summary.sessionId;
    await endSession(app, id);
    const res = await request(app).post(`/api/grader/${id}/grade`);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'Rate limited by the API — try again shortly' });
    expect((await services.store.readSummary(id)).status).toBe('ended');
  });

  it('allows one grading in flight per session', async () => {
    let release: (value: CompletionResult) => void = () => undefined;
    const pending = new Promise<CompletionResult>((resolve) => {
      release = resolve;
    });
    const complete = stubComplete(() => pending);
    const { app } = await makeStubApp(apiProvider(complete));
    const id = (await createSession(app)).summary.sessionId;
    await endSession(app, id);

    const first = request(app).post(`/api/grader/${id}/grade`).then((res) => res);
    await vi.waitFor(() => expect(graderCalls(complete)).toHaveLength(1));
    const second = await request(app).post(`/api/grader/${id}/grade`);
    expect(second.status).toBe(409);
    expect(second.body).toEqual({ error: 'Grading is already in progress' });

    release(result(graderReply(), GRADER_MODEL, GRADER_USAGE));
    expect((await first).status).toBe(200);
    expect(graderCalls(complete)).toHaveLength(1);
  });
});
