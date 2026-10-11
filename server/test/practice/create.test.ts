import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SessionView } from '@lp/shared';
import { assertToyInstalled, createSession, eventsOf, makeApp, removeTmpDirs, type TestApp } from './helpers';
import { addLearningToy } from './learnHelpers';

beforeAll(assertToyInstalled);
afterAll(removeTmpDirs);

async function learnApp(): Promise<TestApp> {
  const test = await makeApp();
  await addLearningToy(test.dataDir);
  return test;
}

const create = (test: TestApp, body: object) => request(test.app).post('/api/sessions').send(body);

describe('session mode at creation', () => {
  it('runs a learning scenario in Learn mode: unreliable forced on at 0.5, no deadline', async () => {
    const test = await learnApp();
    for (const settings of [undefined, { mode: 'learn' }, { mode: 'learn', unreliable: false, flawRate: 0.1, juniorModel: 'my-model' }]) {
      const session = await createSession(test.app, { scenarioId: 'toy-learn', ...(settings ? { settings } : {}) });
      const { summary } = session;
      expect(summary.settings, JSON.stringify(settings)).toEqual({
        juniorModel: settings?.juniorModel ?? 'fake-junior',
        unreliable: true,
        flawRate: 0.5,
        mode: 'learn',
      });
      expect(summary).not.toHaveProperty('deadlineAt');
      expect(await test.services.store.readSummary(summary.sessionId)).toEqual(summary);
      const [start] = await eventsOf(test, summary.sessionId);
      expect(start).toMatchObject({ type: 'session_start', settings: summary.settings });
    }
  });

  it('refuses any other mode for a learning scenario', async () => {
    const test = await learnApp();
    for (const mode of ['test', 'practice']) {
      const res = await create(test, { scenarioId: 'toy-learn', settings: { mode } });
      expect(res.status, mode).toBe(400);
      expect(res.body).toEqual({ error: 'Learning scenarios run in Learn mode.' });
    }
  });

  it('runs a practice scenario in Test mode, with a deadline and the client settings', async () => {
    const test = await learnApp();
    for (const settings of [undefined, { mode: 'test' }]) {
      const session = await createSession(test.app, { scenarioId: 'toy', settings: { ...settings, unreliable: true, flawRate: 0.3 } });
      expect(session.summary.settings).toEqual({ juniorModel: 'fake-junior', unreliable: true, flawRate: 0.3, mode: 'test' });
      expect(Date.parse(session.summary.deadlineAt ?? '') - Date.parse(session.summary.startedAt)).toBe(60 * 60_000);
    }
  });

  it('refuses Learn mode for a practice scenario, and runs it in Practice mode when asked', async () => {
    const test = await learnApp();
    const learn = await create(test, { scenarioId: 'toy', settings: { mode: 'learn' } });
    expect(learn.status).toBe(400);
    expect(learn.body).toEqual({ error: 'Learn mode needs a learning scenario.' });
    const practice = await create(test, { scenarioId: 'toy', settings: { mode: 'practice' } });
    expect(practice.status, JSON.stringify(practice.body)).toBe(201);
    expect((practice.body as { session: SessionView }).session.summary.settings).toEqual({
      juniorModel: 'fake-junior',
      unreliable: false,
      flawRate: 0.25,
      mode: 'practice',
    });
  });

  it('rejects an unknown mode with 400', async () => {
    const test = await learnApp();
    for (const mode of ['exam', '', 7, null, ['learn']]) {
      const res = await create(test, { scenarioId: 'toy', settings: { mode } });
      expect(res.status, JSON.stringify(mode)).toBe(400);
      expect(res.body).toEqual({ error: 'settings.mode must be one of learn, practice, test' });
    }
    expect(await test.services.store.list()).toEqual([]);
  });

  it('keeps sessions stored before modes (no settings.mode) working as Test sessions', async () => {
    const test = await learnApp();
    const id = (await createSession(test.app, { scenarioId: 'toy', settings: { unreliable: true } })).summary.sessionId;
    const summary = await test.services.store.readSummary(id);
    const { mode: _mode, ...oldSettings } = summary.settings;
    await test.services.store.writeSummary({ ...summary, settings: oldSettings });

    const view = await request(test.app).get(`/api/sessions/${id}`);
    expect(view.status).toBe(200);
    expect((view.body as SessionView).summary.settings).toEqual({ juniorModel: 'fake-junior', unreliable: true, flawRate: 0.25 });
    const sent = await request(test.app).post(`/api/junior/${id}/messages`).send({ text: 'Help with the 201?', contextFiles: [] });
    expect(sent.status).toBe(200);
    expect(sent.body.response).not.toHaveProperty('planted');
    // Test-mode rules: no in-session coach, no Learn state.
    expect((await request(test.app).get(`/api/coach/${id}/messages`)).status).toBe(409);
    expect((await request(test.app).get(`/api/learn/${id}`)).status).toBe(409);
    expect((await request(test.app).get('/api/sessions')).status).toBe(200);
  });
});
