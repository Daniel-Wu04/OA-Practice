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
