import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EndSessionResponse, SessionEvent } from '@lp/shared';
import { addToy, assertToyInstalled, createSession, eventsOf, fixedApp, makeApp, removeTmpDirs, RUN_TIMEOUT } from './helpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

const POST_201 = 'tests/tasks.test.js > tasks API POST /tasks creates a task and returns 201';
const GET_BY_ID = 'tests/tasks.test.js > tasks API GET /tasks/:id returns the task';

const stageEvents = (events: SessionEvent[]) =>
  events
    .filter((e) => e.type === 'stage_start' || e.type === 'stage_complete')
    .map((e) => `${e.type}:${'stageId' in e ? e.stageId : ''}`);

describe('Meta stage gating', () => {
  it(
    'clears a stage when its gate tests pass and starts the next one',
    async () => {
      const test = await makeApp();
      const { app, dataDir } = test;
      await addToy(dataDir, 'toy-meta', (m) => {
        m.profile = 'meta';
        m.stages = [
          { id: 'one', title: 'Create', description: 'Make POST answer 201.', aiAllowed: true, gateTests: [POST_201] },
          { id: 'two', title: 'Read', description: 'Make GET by id work.', aiAllowed: true, gateTests: [GET_BY_ID] },
        ];
      });
      const created = await createSession(app, { scenarioId: 'toy-meta' });
      const id = created.summary.sessionId;
      expect(created.currentStageId).toBe('one');
      const run = () => request(app).post(`/api/sessions/${id}/tests`);

      // The starter fails the stage-one gate: nothing changes.
      expect((await run()).status).toBe(200);
      expect(stageEvents(await eventsOf(test, id))).toEqual(['stage_start:one']);

      // The 201 fix passes it: stage one completes and stage two starts.
      await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: await fixedApp() });
      const passing = await run();
      expect(passing.body.tests.find((t: { id: string }) => t.id === POST_201)?.status).toBe('passed');
      const events = await eventsOf(test, id);
      expect(stageEvents(events)).toEqual(['stage_start:one', 'stage_complete:one', 'stage_start:two']);
      expect(events.at(-3)).toMatchObject({ type: 'test_run', runId: 'r2' });
      expect((await request(app).get(`/api/sessions/${id}`)).body.currentStageId).toBe('two');

      // Stage two's gate still fails: no further stage events.
      expect((await run()).status).toBe(200);
      expect(stageEvents(await eventsOf(test, id))).toEqual(['stage_start:one', 'stage_complete:one', 'stage_start:two']);

      const ended = await request(app).post(`/api/sessions/${id}/end`).send({ reason: 'submitted' });
      expect(ended.status).toBe(200);
      expect((ended.body as EndSessionResponse).summary.outcome).toEqual({ kind: 'stages', cleared: 1, total: 2 });
    },
    RUN_TIMEOUT,
  );
});

describe('the junior is told the current stage', () => {
  const ask = (app: Express, id: string) =>
    request(app).post(`/api/junior/${id}/messages`).send({ text: 'What now?', contextFiles: [] });
  const lastContext = (provider: { calls: { systemContext?: string }[] }) => provider.calls.at(-1)?.systemContext ?? '';
  const lastContent = (provider: { calls: { messages: { content: string }[] }[] }) =>
    provider.calls.at(-1)?.messages.at(-1)?.content ?? '';
  const STAGE_1 = '</task>\n\n<stage number="1" of="2" title="Create">\nMake POST answer 201.\n</stage>';
  const STAGE_2 = '</task>\n\n<stage number="2" of="2" title="Read">\nMake GET by id work.\n</stage>';

  it(
    'sends the stage-1 block, then the stage-2 block after the gate passes',
    async () => {
      const { app, dataDir, provider } = await makeApp();
      await addToy(dataDir, 'toy-meta', (m) => {
        m.profile = 'meta';
        m.stages = [
          { id: 'one', title: 'Create', description: 'Make POST answer 201.', aiAllowed: true, gateTests: [POST_201] },
          { id: 'two', title: 'Read', description: 'Make GET by id work.', aiAllowed: true, gateTests: [GET_BY_ID] },
        ];
      });
      const id = (await createSession(app, { scenarioId: 'toy-meta' })).summary.sessionId;

      expect((await ask(app, id)).status).toBe(200);
      expect(lastContext(provider)).toContain(STAGE_1);
      expect(lastContent(provider)).not.toContain('<stage');

      await request(app).put(`/api/sessions/${id}/file`).send({ path: 'src/app.js', content: await fixedApp() });
      expect((await request(app).post(`/api/sessions/${id}/tests`)).status).toBe(200);
      expect((await request(app).get(`/api/sessions/${id}`)).body.currentStageId).toBe('two');

      expect((await ask(app, id)).status).toBe(200);
      expect(provider.calls).toHaveLength(2);
      expect(lastContext(provider)).toContain(STAGE_2);
      expect(lastContext(provider)).not.toContain('<stage number="1"');
      expect(lastContent(provider)).not.toContain('<stage');
    },
    RUN_TIMEOUT,
  );

  it('sends no stage block for a single-stage (Amazon) scenario', async () => {
    const { app, provider } = await makeApp();
    const id = (await createSession(app)).summary.sessionId;
    expect((await ask(app, id)).status).toBe(200);
    expect(provider.calls).toHaveLength(1);
    expect(lastContext(provider)).toContain('<task>');
    expect(lastContext(provider)).not.toContain('<stage');
    expect(lastContent(provider)).not.toContain('<task>');
  });
});
