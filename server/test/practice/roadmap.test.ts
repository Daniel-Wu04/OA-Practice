import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOPICS, type RoadmapResponse, type SessionEndReason, type SessionMode } from '@lp/shared';
import { assertToyInstalled, createSession, makeApp, removeTmpDirs, type TestApp } from './helpers';
import { addLearningToy, addPracticeToy, LEARN_TOPICS, runResult } from './learnHelpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

const LEARN_TITLE = 'Toy learning scenario';
const PRACTICE_TITLE = 'Hidden practice title';

/** An app holding the learning toy and the practice toy, each with its own title; the final run is stubbed. */
async function roadmapApp(): Promise<TestApp> {
  const test = await makeApp();
  test.services.runTests = async () => runResult([], []);
  await retitle(await addLearningToy(test.dataDir), LEARN_TITLE);
  await retitle(await addPracticeToy(test.dataDir), PRACTICE_TITLE);
  return test;
}

async function retitle(dir: string, title: string): Promise<void> {
  const file = path.join(dir, 'scenario.json');
  const manifest = JSON.parse(await fs.readFile(file, 'utf8')) as Record<string, unknown>;
  manifest.title = title;
  await fs.writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

async function roadmap(test: TestApp): Promise<RoadmapResponse> {
  const res = await request(test.app).get('/api/roadmap');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as RoadmapResponse;
}

async function start(test: TestApp, scenarioId: string, mode: SessionMode): Promise<string> {
  return (await createSession(test.app, { scenarioId, settings: { mode } })).summary.sessionId;
}

async function end(test: TestApp, id: string, reason: SessionEndReason): Promise<void> {
  const res = await request(test.app).post(`/api/sessions/${id}/end`).send({ reason });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

const NONE = { learned: false, practised: false, tested: false };

/** The topics that have the given mark lit, in roadmap order. */
const lit = (body: RoadmapResponse, mark: keyof RoadmapResponse[number]['marks']) =>
  body.filter((t) => t.marks[mark]).map((t) => t.id);

/** The topics of the toy copies, in roadmap order. */
const TOY_TOPICS = TOPICS.map((t) => t.id).filter((id) => LEARN_TOPICS.includes(id));

describe('GET /api/roadmap', () => {
  it('lists every topic in roadmap order with its learning scenarios and no marks', async () => {
    const test = await roadmapApp();
    const body = await roadmap(test);

    expect(body.map(({ id, title, blurb, step }) => ({ id, title, blurb, step }))).toEqual(
      TOPICS.map(({ id, title, blurb, step }) => ({ id, title, blurb, step })),
    );
    for (const topic of body) {
      expect(topic.marks).toEqual(NONE);
      expect(Object.keys(topic).sort()).toEqual(['blurb', 'id', 'learningScenarios', 'marks', 'step', 'title']);
      expect(topic.learningScenarios).toEqual(LEARN_TOPICS.includes(topic.id) ? [{ scenarioId: 'toy-learn', title: LEARN_TITLE }] : []);
    }
  });

  it('answers with the RoadmapResponse shape', async () => {
    const test = await roadmapApp();
    const res = await request(test.app).get('/api/roadmap');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(Array.isArray(res.body)).toBe(true);
    for (const topic of res.body as RoadmapResponse) {
      expect(typeof topic.id).toBe('string');
      expect(typeof topic.title).toBe('string');
      expect(typeof topic.blurb).toBe('string');
      expect(typeof topic.step).toBe('number');
      expect(Array.isArray(topic.learningScenarios)).toBe(true);
      for (const s of topic.learningScenarios) expect(Object.keys(s).sort()).toEqual(['scenarioId', 'title']);
      expect(Object.keys(topic.marks).sort()).toEqual(['learned', 'practised', 'tested']);
      for (const flag of Object.values(topic.marks)) expect(typeof flag).toBe('boolean');
    }
  });

  it('lists learning scenarios in the same order as GET /api/scenarios', async () => {
    const test = await roadmapApp();
    await retitle(await addLearningToy(test.dataDir, 'toy-learn-a'), 'A first learning scenario');
    const listed = (await request(test.app).get('/api/scenarios')).body as { id: string; title: string; kind: string }[];
    const expected = listed.filter((s) => s.kind === 'learning').map((s) => ({ scenarioId: s.id, title: s.title }));
    expect(expected.map((s) => s.scenarioId)).toEqual(['toy-learn-a', 'toy-learn']);

    for (const topic of (await roadmap(test)).filter((t) => LEARN_TOPICS.includes(t.id))) {
      expect(topic.learningScenarios).toEqual(expected);
    }
  });

  it('skips a scenario whose manifest is invalid', async () => {
    const test = await roadmapApp();
    await fs.writeFile(path.join(test.dataDir, 'scenarios', 'toy-learn', 'scenario.json'), '{ not json');
    const body = await roadmap(test);
    for (const topic of body) expect(topic.learningScenarios).toEqual([]);
  });

  it('lights learned for exactly the learning scenario topics after a submitted Learn session', async () => {
    const test = await roadmapApp();
    await end(test, await start(test, 'toy-learn', 'learn'), 'submitted');

    const body = await roadmap(test);
    expect(lit(body, 'learned')).toEqual(TOY_TOPICS);
    expect(lit(body, 'practised')).toEqual([]);
    expect(lit(body, 'tested')).toEqual([]);
  });

  it('lights practised after a submitted Practice session and tested after a submitted Test session', async () => {
    const test = await roadmapApp();
    await end(test, await start(test, 'toy-practice', 'practice'), 'submitted');
    let body = await roadmap(test);
    expect(lit(body, 'practised')).toEqual(TOY_TOPICS);
    expect(lit(body, 'learned')).toEqual([]);
    expect(lit(body, 'tested')).toEqual([]);

    await end(test, await start(test, 'toy-practice', 'test'), 'submitted');
    body = await roadmap(test);
    expect(lit(body, 'practised')).toEqual(TOY_TOPICS);
    expect(lit(body, 'tested')).toEqual(TOY_TOPICS);
    expect(lit(body, 'learned')).toEqual([]);
  });

  it('counts only submitted sessions: abandoned, timed-out and active sessions light nothing', async () => {
    const test = await roadmapApp();
    for (const [scenarioId, mode] of [
      ['toy-learn', 'learn'],
      ['toy-practice', 'practice'],
      ['toy-practice', 'test'],
    ] as const) {
      await end(test, await start(test, scenarioId, mode), 'abandoned');
      await end(test, await start(test, scenarioId, mode), 'timeout');
      await start(test, scenarioId, mode); // left active
    }
    expect((await request(test.app).get('/api/sessions')).body).toHaveLength(9);

    for (const topic of await roadmap(test)) expect(topic.marks).toEqual(NONE);
  });

  it('counts a summary without settings.mode (stored before modes) as a Test session', async () => {
    const test = await roadmapApp();
    const id = await start(test, 'toy-practice', 'test');
    await end(test, id, 'submitted');
    const summary = await test.services.store.readSummary(id);
    const { mode: _mode, ...oldSettings } = summary.settings;
    expect(summary.settings.mode).toBe('test');
    await test.services.store.writeSummary({ ...summary, settings: oldSettings });
    expect((await test.services.store.readSummary(id)).settings).not.toHaveProperty('mode');

    const body = await roadmap(test);
    expect(lit(body, 'tested')).toEqual(TOY_TOPICS);
    expect(lit(body, 'practised')).toEqual([]);
    expect(lit(body, 'learned')).toEqual([]);
  });

  it('ignores a submitted session whose scenario folder was deleted', async () => {
    const test = await roadmapApp();
    await end(test, await start(test, 'toy-learn', 'learn'), 'submitted');
    await end(test, await start(test, 'toy-practice', 'practice'), 'submitted');
    expect(lit(await roadmap(test), 'learned')).toEqual(TOY_TOPICS);

    await fs.rm(path.join(test.dataDir, 'scenarios', 'toy-learn'), { recursive: true, force: true });
    await fs.rm(path.join(test.dataDir, 'scenarios', 'toy-practice'), { recursive: true, force: true });
    const body = await roadmap(test);
    for (const topic of body) {
      expect(topic.marks).toEqual(NONE);
      expect(topic.learningScenarios).toEqual([]);
    }
  });

  it("never contains a practice scenario's id or title, before or after a submitted practice session", async () => {
    const test = await roadmapApp();
    const check = async () => {
      const text = JSON.stringify(await roadmap(test));
      expect(text).not.toContain('toy-practice');
      expect(text).not.toContain(PRACTICE_TITLE);
      expect(text).toContain('toy-learn'); // the check can see ids at all
    };
    await check();
    await end(test, await start(test, 'toy-practice', 'practice'), 'submitted');
    await end(test, await start(test, 'toy-practice', 'test'), 'submitted');
    await check();
    expect(lit(await roadmap(test), 'practised')).toEqual(TOY_TOPICS);
  });
});
