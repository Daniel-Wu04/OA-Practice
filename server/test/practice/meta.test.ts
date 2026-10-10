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
  type ExplainBlock,
  type GradeResponse,
  type LLMProvider,
  type ReportResponse,
  type SendJuniorMessageResponse,
  type TestRunResult,
} from '@lp/shared';
import { createApp } from '../../src/app';
import { loadConfig, type Config } from '../../src/config';
import { createServices, type PracticeServices } from '../../src/practice';
import { addToy, assertToyInstalled, createSession, fixedApp, REPLY } from './helpers';

const POST_201 = 'tests/tasks.test.js > tasks API POST /tasks creates a task and returns 201';
const GET_BY_ID = 'tests/tasks.test.js > tasks API GET /tasks/:id returns the task';

/** The final run is stubbed: these tests are about the Meta profile's junior context and probes, not Jest. */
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

const COMPLEXITY_PROBE: ExplainBlock = {
  blockId: 'probe:complexity',
  responseId: '',
  blockIndex: -1,
  path: '',
  startLine: 0,
  endLine: 0,
  code: '',
  question: 'What are the time and space complexity of your stage-2 solution, and what dominates them?',
};

const SCALE_PROBE: ExplainBlock = {
  blockId: 'probe:scale',
  responseId: '',
  blockIndex: -1,
  path: '',
  startLine: 0,
  endLine: 0,
  code: '',
  question: 'What did you change, or what would you change, to handle the stage-3 input sizes, and why does it help?',
};

type Complete = (req: CompletionRequest, signal?: AbortSignal) => Promise<CompletionResult>;

const result = (text: string): CompletionResult => ({
  text,
  model: 'stub-model',
  usage: { inputTokens: 10, outputTokens: 5 },
  stopReason: 'end_turn',
  latencyMs: 7,
});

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

const tmpDirs: string[] = [];

interface MetaApp {
  app: Express;
  services: PracticeServices;
  dataDir: string;
  complete: ReturnType<typeof vi.fn<Complete>>;
}

/** A temp data dir with the amazon-oa `toy` scenario, and an app on a stubbed API provider (no Jest, no network). */
async function makeMetaApp(): Promise<MetaApp> {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-meta-test-'));
  tmpDirs.push(dataDir);
  await addToy(dataDir);
  const complete = vi.fn<Complete>(async (req) => result(req.purpose === 'junior' ? REPLY : graderReply()));
  const provider: LLMProvider = { name: 'anthropic-api', complete };
  const config: Config = { ...loadConfig({}), port: 0, dataDir };
  const services = createServices(config, { provider, runTests: async () => FINAL_RUN, rng: () => 0 });
  return { app: createApp({ config, services }), services, dataDir, complete };
}

/** A copy of the toy scenario as a two-stage Meta scenario. Returns its directory. */
function addMeta(dataDir: string, id = 'toy-meta'): Promise<string> {
  return addToy(dataDir, id, (m) => {
    m.profile = 'meta';
    m.stages = [
      { id: 'one', title: 'Create', description: 'Make POST answer 201.', aiAllowed: true, gateTests: [POST_201] },
      { id: 'two', title: 'Read', description: 'Make GET by id work.', aiAllowed: true, gateTests: [GET_BY_ID] },
    ];
  });
}

async function sendMessage(app: Express, id: string, contextFiles: string[]): Promise<SendJuniorMessageResponse> {
  const res = await request(app).post(`/api/junior/${id}/messages`).send({ text: 'What does this do?', contextFiles });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as SendJuniorMessageResponse;
}

const juniorCalls = (complete: MetaApp['complete']) => complete.mock.calls.filter(([req]) => req.purpose === 'junior').map(([req]) => req);

/** The paths of the <file> blocks in a junior request, in order. */
const filesSent = (req: CompletionRequest | undefined): string[] =>
  [...(req?.messages.at(-1)?.content ?? '').matchAll(/^<file path="([^"]+)">$/gm)].map((m) => m[1] ?? '');

async function promptContextFiles(services: PracticeServices, id: string): Promise<string[][]> {
  const events = await services.store.readEvents(id);
  return events.flatMap((e) => (e.type === 'ai_prompt' ? [e.contextFiles] : []));
}

/** Asks the junior, applies its block over the POST handler, then ends: one AI explain block, `a1:0`. */
async function endSessionWithAppliedBlock(app: Express, scenarioId: string): Promise<{ id: string; end: EndSessionResponse }> {
  const id = (await createSession(app, { scenarioId })).summary.sessionId;
  const sent = await sendMessage(app, id, ['src/app.js']);
  const block = sent.response.codeBlocks?.[0]?.code ?? '';
  const fixed = await fixedApp();
  const postHandler = fixed.slice(fixed.indexOf("app.post('/tasks'"), fixed.indexOf('module.exports')).trimEnd();
  const applied = fixed.replace(postHandler, block);
  expect((await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: applied })).status).toBe(200);
  const apply = { type: 'apply', responseId: 'a1', blockIndex: 0, path: 'src/app.js', line: 18, column: 1, text: block, at: new Date().toISOString() };
  expect((await request(app).post(`/api/sessions/${id}/events`).send({ events: [apply] })).status).toBe(200);
  const ended = await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' });
  expect(ended.status, JSON.stringify(ended.body)).toBe(200);
  return { id, end: ended.body as EndSessionResponse };
}

const explain = (app: Express, id: string, answers: { blockId: string; answer: string }[]) =>
  request(app).post(`/api/grader/${id}/explain`).send({ answers });

beforeAll(assertToyInstalled);
afterAll(async () => {
  await Promise.all(tmpDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
});

describe('the Meta junior sees the whole project', () => {
  it('sends tagged files first, then every other file by path, minus data/ and files over 40 000 characters', async () => {
    const { app, services, dataDir, complete } = await makeMetaApp();
    const starter = path.join(await addMeta(dataDir), 'starter');
    await fs.mkdir(path.join(starter, 'data'));
    await fs.writeFile(path.join(starter, 'data', 'big.txt'), 'BIG-DATA-MARKER\n'.repeat(100));
    await fs.writeFile(path.join(starter, 'src', 'huge.js'), `// HUGE-FILE-MARKER\n${'x'.repeat(40_001)}\n`);
    await fs.writeFile(path.join(starter, 'src', 'limit.js'), 'x'.repeat(40_000));
    await fs.writeFile(path.join(starter, '.secret'), 'DOTFILE-MARKER');
    const id = (await createSession(app, { scenarioId: 'toy-meta' })).summary.sessionId;

    // Untagged: everything but data/, the oversized file, the lockfile, dotfiles and node_modules.
    await sendMessage(app, id, ['tests/tasks.test.js', 'src/app.js']);
    const [first, second] = juniorCalls(complete);
    const withoutHuge = ['tests/tasks.test.js', 'src/app.js', 'README.md', 'package.json', 'src/limit.js', 'src/tasksRepository.js'];
    expect(filesSent(first)).toEqual(withoutHuge);
    const firstText = JSON.stringify(first);
    for (const marker of ['BIG-DATA-MARKER', 'HUGE-FILE-MARKER', 'DOTFILE-MARKER']) expect(firstText).not.toContain(marker);
    expect(second).toBeUndefined();

    // Tagged, the oversized file is sent anyway, and first.
    await sendMessage(app, id, ['src/huge.js']);
    const calls = juniorCalls(complete);
    expect(filesSent(calls[1])).toEqual([
      'src/huge.js',
      'README.md',
      'package.json',
      'src/app.js',
      'src/limit.js',
      'src/tasksRepository.js',
      'tests/tasks.test.js',
    ]);
    expect(calls[1]?.messages.at(-1)?.content).toContain('HUGE-FILE-MARKER');
    expect(JSON.stringify(calls[1])).not.toContain('BIG-DATA-MARKER');

    // The logged prompt records exactly the files sent.
    expect(await promptContextFiles(services, id)).toEqual([withoutHuge, filesSent(calls[1])]);
  });

  it('stops adding untagged files once the total reaches 200 000 characters', async () => {
    const { app, services, dataDir, complete } = await makeMetaApp();
    const starter = path.join(await addMeta(dataDir, 'toy-meta-budget'), 'starter');
    for (let i = 1; i <= 8; i += 1) await fs.writeFile(path.join(starter, 'src', `f${i}.js`), 'y'.repeat(30_000));
    const id = (await createSession(app, { scenarioId: 'toy-meta-budget' })).summary.sessionId;

    await sendMessage(app, id, []);
    // README.md, package.json and src/app.js are small; f1-f6 total under 200 000 with them, f7 takes it over.
    const sent = ['README.md', 'package.json', 'src/app.js', ...[1, 2, 3, 4, 5, 6, 7].map((i) => `src/f${i}.js`)];
    expect(filesSent(juniorCalls(complete)[0])).toEqual(sent);
    expect(await promptContextFiles(services, id)).toEqual([sent]);
  });

  it('keeps sending only the tagged files for an Amazon session', async () => {
    const { app, services, complete } = await makeMetaApp();
    const id = (await createSession(app, { scenarioId: 'toy' })).summary.sessionId;

    await sendMessage(app, id, ['src/app.js']);
    await sendMessage(app, id, []);
    const [first, second] = juniorCalls(complete);
    expect(filesSent(first)).toEqual(['src/app.js']);
    expect(filesSent(second)).toEqual([]);
    expect(await promptContextFiles(services, id)).toEqual([['src/app.js'], []]);
  });
});

describe('Meta interviewer probes', () => {
  it('lists the AI blocks, then the two probes, at the end of a Meta session', async () => {
    const { app, dataDir } = await makeMetaApp();
    await addMeta(dataDir);
    const { id, end } = await endSessionWithAppliedBlock(app, 'toy-meta');
    expect(end.explainBlocks.map((b) => b.blockId)).toEqual(['a1:0', 'probe:complexity', 'probe:scale']);
    expect(end.explainBlocks.slice(1)).toEqual([COMPLEXITY_PROBE, SCALE_PROBE]);

    // Ending again returns the same blocks, and so does the report.
    const again = await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'timeout' });
    expect(again.body).toEqual(end);
    const report = (await request(app).get(`/api/grader/${id}/report`)).body as ReportResponse;
    expect(report.explainBlocks).toEqual(end.explainBlocks);
    expect(report.explainAnswers).toBeNull();
  });

  it('adds no probes to an Amazon session', async () => {
    const { app } = await makeMetaApp();
    const { id, end } = await endSessionWithAppliedBlock(app, 'toy');
    expect(end.explainBlocks.map((b) => b.blockId)).toEqual(['a1:0']);
    expect(end.explainBlocks.some((b) => b.question !== undefined)).toBe(false);
    const report = (await request(app).get(`/api/grader/${id}/report`)).body as ReportResponse;
    expect(report.explainBlocks).toEqual(end.explainBlocks);

    const refused = await explain(app, id, [{ blockId: 'probe:complexity', answer: 'O(n).' }]);
    expect(refused.status).toBe(400);
    expect(refused.body).toEqual({ error: 'Unknown blockId: probe:complexity' });
  });

  it('stores probe answers and logs an explain_check with the probe empty path and code', async () => {
    const { app, services, dataDir } = await makeMetaApp();
    await addMeta(dataDir);
    const { id, end } = await endSessionWithAppliedBlock(app, 'toy-meta');

    const complexity = 'O(n log n) time and O(n) space; the sort dominates.';
    const explained = await explain(app, id, [{ blockId: 'probe:complexity', answer: complexity }]);
    expect(explained.status, JSON.stringify(explained.body)).toBe(200);
    const report = explained.body as ReportResponse;
    expect(report.explainBlocks).toEqual(end.explainBlocks);
    expect(report.explainAnswers).toEqual({ 'probe:complexity': complexity });
    expect(report.events.at(-1)).toMatchObject({
      type: 'explain_check',
      blockId: 'probe:complexity',
      path: '',
      startLine: 0,
      endLine: 0,
      code: '',
      answer: complexity,
    });

    // Later answers merge over earlier ones, for probes and AI blocks alike.
    const scale = 'I would index by id so lookups stay O(1).';
    expect((await explain(app, id, [{ blockId: 'probe:scale', answer: scale }, { blockId: 'a1:0', answer: 'It creates a task.' }])).status).toBe(200);
    const stored = { 'probe:complexity': complexity, 'probe:scale': scale, 'a1:0': 'It creates a task.' };
    expect(await services.store.readExplainAnswers(id)).toEqual(stored);
    expect(((await request(app).get(`/api/grader/${id}/report`)).body as ReportResponse).explainAnswers).toEqual(stored);

    const unknown = await explain(app, id, [{ blockId: 'probe:other', answer: 'x' }]);
    expect(unknown.status).toBe(400);
    expect(unknown.body).toEqual({ error: 'Unknown blockId: probe:other' });
  });

  it('gives the grader answered probes as question and answer, and leaves unanswered ones out', async () => {
    const { app, dataDir, complete } = await makeMetaApp();
    await addMeta(dataDir);
    const { id } = await endSessionWithAppliedBlock(app, 'toy-meta');
    const complexity = 'O(n log n) time and O(n) space; the sort dominates.';
    expect((await explain(app, id, [{ blockId: 'probe:complexity', answer: complexity }])).status).toBe(200);

    const graded = await request(app).post(`/api/grader/${id}/grade`);
    expect(graded.status, JSON.stringify(graded.body)).toBe(200);
    expect((graded.body as GradeResponse).summary.status).toBe('graded');
    const calls = complete.mock.calls.filter(([req]) => req.purpose === 'grader');
    expect(calls).toHaveLength(1);
    const content = calls[0]?.[0].messages[0]?.content ?? '';
    expect(content).toContain(`\nprobe:complexity\nQuestion: ${COMPLEXITY_PROBE.question}\nAnswer: ${complexity}\n`);
    expect(content).not.toContain('Question: What did you change');
    expect(content).not.toContain(SCALE_PROBE.question);
  });
});
