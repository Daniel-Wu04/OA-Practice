import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config';
import { createServices } from '../../src/practice';
import { createSessionStore, type SessionStore } from '../../src/sessions';
import { sessionsRouter } from '../../src/sessions/router';
import { createOne, noteAt } from './helpers';

let root = '';
let store: SessionStore;
let app: express.Express;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'lp-sessions-router-'));
  store = createSessionStore(path.join(root, 'sessions'));
  app = express();
  app.use(express.json());
  const config = { ...loadConfig({}), port: 0, dataDir: root };
  app.use('/api/sessions', sessionsRouter({ config, services: createServices(config, { store }) }));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('GET /api/sessions', () => {
  it('lists sessions newest first, and [] when there are none', async () => {
    expect((await request(app).get('/api/sessions')).body).toEqual([]);
    const older = await createOne(store, new Date('2026-10-09T09:00:00.000Z'));
    const newer = await createOne(store, new Date('2026-10-10T09:00:00.000Z'));
    const res = await request(app).get('/api/sessions');
    expect(res.status).toBe(200);
    expect(res.body.map((s: { sessionId: string }) => s.sessionId)).toEqual([newer.sessionId, older.sessionId]);
  });
});

describe('POST /api/sessions/:id/events', () => {
  it('stores the batch and returns accepted and lastSeq', async () => {
    const { sessionId } = await createOne(store);
    const res = await request(app)
      .post(`/api/sessions/${sessionId}/events`)
      .send({ events: [noteAt('a'), noteAt('b')] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accepted: 2, lastSeq: 4 });
    expect((await store.readEvents(sessionId)).map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });

  it('answers an empty batch with the current last seq', async () => {
    const { sessionId } = await createOne(store);
    await request(app).post(`/api/sessions/${sessionId}/events`).send({ events: [noteAt('a')] });
    const res = await request(app).post(`/api/sessions/${sessionId}/events`).send({ events: [] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accepted: 0, lastSeq: 3 });
  });

  it('returns 400 for an invalid batch and stores nothing', async () => {
    const { sessionId } = await createOne(store);
    const res = await request(app)
      .post(`/api/sessions/${sessionId}/events`)
      .send({ events: [noteAt('ok'), { type: 'note', at: '2026-10-10T12:00:05.000Z' }] });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/events\[1\]\.text/);
    expect(await store.readEvents(sessionId)).toHaveLength(2);
  });

  it('returns 400 when the body has no events array', async () => {
    const { sessionId } = await createOne(store);
    for (const body of [{}, { events: 'nope' }, { events: {} }]) {
      const res = await request(app).post(`/api/sessions/${sessionId}/events`).send(body);
      expect(res.status).toBe(400);
      expect(typeof res.body.error).toBe('string');
    }
    expect((await request(app).post(`/api/sessions/${sessionId}/events`)).status).toBe(400);
  });

  it('returns 404 for unknown and malformed session ids', async () => {
    for (const id of ['s-20261010-120000-abcd', 's-1', '..%2Fx']) {
      const res = await request(app).post(`/api/sessions/${id}/events`).send({ events: [] });
      expect(res.status).toBe(404);
      expect(typeof res.body.error).toBe('string');
    }
  });

  it('returns 409 once the session has ended', async () => {
    const summary = await createOne(store);
    await store.writeSummary({ ...summary, status: 'ended' });
    const res = await request(app).post(`/api/sessions/${summary.sessionId}/events`).send({ events: [noteAt('late')] });
    expect(res.status).toBe(409);
    expect(typeof res.body.error).toBe('string');
  });
});
