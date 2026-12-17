import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import type { CardMark } from '@lp/shared';
import { makeApp, removeTmpDirs, type TestApp } from '../practice/helpers';

afterAll(removeTmpDirs);

const NOW = '2026-12-01T10:00:00.000Z';

async function cardsApp(): Promise<TestApp> {
  const test = await makeApp();
  test.services.now = () => new Date(NOW);
  return test;
}

const progressFile = (test: TestApp) => path.join(test.dataDir, 'cards', 'progress.json');
const exists = (p: string) =>
  fs.stat(p).then(
    () => true,
    () => false,
  );

describe('GET /api/cards/progress', () => {
  it('answers 200 {} on a fresh app', async () => {
    const test = await cardsApp();
    const res = await request(test.app).get('/api/cards/progress');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({});
  });

  it('answers 500 with a message naming the file when it is unreadable', async () => {
    const test = await cardsApp();
    await fs.mkdir(path.dirname(progressFile(test)), { recursive: true });
    await fs.writeFile(progressFile(test), 'not json');
    const res = await request(test.app).get('/api/cards/progress');
    expect(res.status).toBe(500);
    expect((res.body as { error: string }).error).toContain('progress.json');
  });
});

describe('PUT /api/cards/progress/:cardId', () => {
  it('saves the mark with the server clock, and GET then shows it', async () => {
    const test = await cardsApp();
    const put = await request(test.app).put('/api/cards/progress/sort-quick').send({ mode: 'quiz', correct: false });
    expect(put.status).toBe(200);
    expect(put.body).toEqual({ correct: false, mode: 'quiz', at: NOW } satisfies CardMark);

    const got = await request(test.app).get('/api/cards/progress');
    expect(got.status).toBe(200);
    expect(got.body).toEqual({ 'sort-quick': { correct: false, mode: 'quiz', at: NOW } });
  });

  it('replaces the mark on a second answer and keeps the other cards', async () => {
    const test = await cardsApp();
    await request(test.app).put('/api/cards/progress/sort-quick').send({ mode: 'study', correct: false });
    await request(test.app).put('/api/cards/progress/sort-merge').send({ mode: 'study', correct: true });
    test.services.now = () => new Date('2026-12-02T09:00:00.000Z');
    await request(test.app).put('/api/cards/progress/sort-quick').send({ mode: 'quiz', correct: true });
    const got = await request(test.app).get('/api/cards/progress');
    expect(got.body).toEqual({
      'sort-quick': { correct: true, mode: 'quiz', at: '2026-12-02T09:00:00.000Z' },
      'sort-merge': { correct: true, mode: 'study', at: NOW },
    });
  });

  it('writes the file at <dataDir>/cards/progress.json', async () => {
    const test = await cardsApp();
    expect(test.services.cardsDir).toBe(path.join(test.dataDir, 'cards'));
    await request(test.app).put('/api/cards/progress/arr-two-pointers').send({ mode: 'study', correct: true });
    const onDisk: unknown = JSON.parse(await fs.readFile(progressFile(test), 'utf8'));
    expect(onDisk).toEqual({ v: 1, marks: { 'arr-two-pointers': { correct: true, mode: 'study', at: NOW } } });
  });

  it('ignores extra body fields', async () => {
    const test = await cardsApp();
    const res = await request(test.app)
      .put('/api/cards/progress/sort-quick')
      .send({ mode: 'study', correct: true, at: '1999-01-01T00:00:00.000Z', extra: 'x' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ correct: true, mode: 'study', at: NOW });
  });

  it('keeps every answer when several arrive together', async () => {
    const test = await cardsApp();
    const ids = Array.from({ length: 10 }, (_, i) => `sort-card${i}`);
    const results = await Promise.all(
      ids.map((id) => request(test.app).put(`/api/cards/progress/${id}`).send({ mode: 'study', correct: true })),
    );
    expect(results.map((r) => r.status)).toEqual(ids.map(() => 200));
    const got = await request(test.app).get('/api/cards/progress');
    expect(Object.keys(got.body as object).sort()).toEqual([...ids].sort());
  });

  it('answers 500 and leaves the file alone when it is unreadable', async () => {
    const test = await cardsApp();
    await fs.mkdir(path.dirname(progressFile(test)), { recursive: true });
    await fs.writeFile(progressFile(test), 'not json');
    const res = await request(test.app).put('/api/cards/progress/sort-quick').send({ mode: 'study', correct: true });
    expect(res.status).toBe(500);
    expect(await fs.readFile(progressFile(test), 'utf8')).toBe('not json');
  });
});

describe('PUT /api/cards/progress/:cardId rejects bad input with 400 and writes nothing', () => {
  const good = { mode: 'study', correct: true };
  const hostileIds = [
    '__proto__',
    'constructor',
    'a',
    'Sort-Quick',
    'sort_quick',
    'sort-quick-',
    '-sort',
    `${'a'.repeat(31)}-${'b'.repeat(33)}`,
    '..%2F..%2Fx',
  ];

  it('builds the 65-character id so that only its length is wrong', () => {
    const long = hostileIds[7]!;
    expect(long).toHaveLength(65);
    expect(long).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)+$/);
  });

  it.each(hostileIds)('card id %s', async (id) => {
    const test = await cardsApp();
    const res = await request(test.app).put(`/api/cards/progress/${id}`).send(good);
    expect(res.status).toBe(400);
    expect((res.body as { error: string }).error).toEqual(expect.any(String));
    expect(await exists(path.join(test.dataDir, 'cards'))).toBe(false);
    expect(Object.prototype).not.toHaveProperty('correct');
  });

  it('accepts a 64-character id', async () => {
    const test = await cardsApp();
    const id = `${'a'.repeat(31)}-${'b'.repeat(32)}`;
    expect(id).toHaveLength(64);
    const res = await request(test.app).put(`/api/cards/progress/${id}`).send(good);
    expect(res.status).toBe(200);
  });

  const badBodies: [string, unknown][] = [
    ['an unknown mode', { mode: 'flip', correct: true }],
    ['a missing mode', { correct: true }],
    ['a mode that is not a string', { mode: 1, correct: true }],
    ['a missing correct', { mode: 'study' }],
    ['correct as a string', { mode: 'study', correct: 'true' }],
    ['correct as a number', { mode: 'quiz', correct: 1 }],
    ['correct as null', { mode: 'quiz', correct: null }],
    ['an empty object', {}],
    ['an array body', []],
    ['a null body', null],
  ];

  it.each(badBodies)('body with %s', async (_name, body) => {
    const test = await cardsApp();
    const res = await request(test.app).put('/api/cards/progress/sort-quick').send(body as object);
    expect(res.status).toBe(400);
    expect((res.body as { error: string }).error).toEqual(expect.any(String));
    expect(await exists(path.join(test.dataDir, 'cards'))).toBe(false);
  });

  it('a request with no body', async () => {
    const test = await cardsApp();
    const res = await request(test.app).put('/api/cards/progress/sort-quick');
    expect(res.status).toBe(400);
    expect(await exists(path.join(test.dataDir, 'cards'))).toBe(false);
  });

  it('malformed JSON', async () => {
    const test = await cardsApp();
    const res = await request(test.app)
      .put('/api/cards/progress/sort-quick')
      .set('Content-Type', 'application/json')
      .send('{ nope');
    expect(res.status).toBe(400);
    expect(await exists(path.join(test.dataDir, 'cards'))).toBe(false);
  });
});

describe('/api/cards stays under the /api 404 catch-all', () => {
  it('answers 404 for an unknown cards route', async () => {
    const test = await cardsApp();
    const res = await request(test.app).get('/api/cards/nope');
    expect(res.status).toBe(404);
  });
});
