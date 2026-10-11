import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SESSION_SETTINGS, type ClientEvent, type InjectedFlaw, type SessionSummary } from '@lp/shared';
import { SessionClosedError, SessionNotFoundError } from '../../src/sessions';
import { START, createOne, noteAt, useStore } from './helpers';

const { dir, store } = useStore();

async function lines(sessionId: string): Promise<string[]> {
  const raw = await readFile(path.join(dir(), sessionId, 'events.jsonl'), 'utf8');
  return raw.split('\n').filter((l) => l !== '');
}

describe('create', () => {
  it('writes the session dir, summary and the first two events', async () => {
    const summary = await createOne(store());
    expect(summary.sessionId).toMatch(/^s-20261010-120000-[0-9a-f]{4}$/);
    expect(summary).toMatchObject({
      v: 1,
      scenarioId: 'toy',
      scenarioTitle: 'Toy scenario',
      profile: 'amazon-oa',
      status: 'active',
      startedAt: '2026-10-10T12:00:00.000Z',
      deadlineAt: '2026-10-10T13:00:00.000Z',
    });
    expect(store().dir(summary.sessionId)).toBe(path.join(dir(), summary.sessionId));
    expect(await store().readSummary(summary.sessionId)).toEqual(summary);

    const events = await store().readEvents(summary.sessionId);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({
      v: 1,
      seq: 1,
      t: 0,
      at: '2026-10-10T12:00:00.000Z',
      type: 'session_start',
      scenarioId: 'toy',
      profile: 'amazon-oa',
      timeLimitMinutes: 60,
      settings: DEFAULT_SESSION_SETTINGS,
    });
    expect(events[1]).toEqual({
      v: 1,
      seq: 2,
      t: 0,
      at: '2026-10-10T12:00:00.000Z',
      type: 'stage_start',
      stageId: 'main',
    });
  });

  it('omits deadlineAt for an untimed (Learn) session, and still logs the time limit', async () => {
    const summary = await store().create({
      scenarioId: 'toy',
      scenarioTitle: 'Toy scenario',
      profile: 'amazon-oa',
      timeLimitMinutes: 60,
      firstStageId: 'main',
      settings: { ...DEFAULT_SESSION_SETTINGS, mode: 'learn', unreliable: true, flawRate: 0.5 },
      now: START,
      timed: false,
    });
    expect(summary).not.toHaveProperty('deadlineAt');
    expect(await store().readSummary(summary.sessionId)).toEqual(summary);
    const [start] = await store().readEvents(summary.sessionId);
    expect(start).toMatchObject({ type: 'session_start', timeLimitMinutes: 60 });
  });

  it('writes event fields in the order v, seq, t, at, type, payload', async () => {
    const { sessionId } = await createOne(store());
    const [first] = await lines(sessionId);
    expect(Object.keys(JSON.parse(first as string))).toEqual([
      'v', 'seq', 't', 'at', 'type', 'scenarioId', 'profile', 'timeLimitMinutes', 'settings',
    ]);
  });
});

describe('appending', () => {
  it('assigns unique, gap-free seqs to 50 concurrent appendClient calls', async () => {
    const { sessionId } = await createOne(store());
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) => store().appendClient(sessionId, [noteAt(`n${i}`)])),
    );
    const seqs = results.map((r) => (r[0] as { seq: number }).seq);
    expect(new Set(seqs).size).toBe(50);
    expect([...seqs].sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i + 3));

    const raw = await lines(sessionId);
    expect(raw).toHaveLength(52);
    const parsed = raw.map((l) => JSON.parse(l) as { seq: number });
    expect(parsed.map((e) => e.seq)).toEqual(Array.from({ length: 52 }, (_, i) => i + 1));
  });

  it('keeps seq order equal to file order for mixed server and client appends', async () => {
    const { sessionId } = await createOne(store());
    const jobs: Promise<unknown>[] = [];
    for (let i = 0; i < 20; i += 1) {
      jobs.push(store().appendClient(sessionId, [noteAt(`c${i}`), noteAt(`d${i}`)]));
      jobs.push(
        store().appendServer(
          sessionId,
          { type: 'stage_complete', stageId: `s${i}` },
          new Date(START.getTime() + i * 1000),
        ),
      );
    }
    await Promise.all(jobs);
    const events = await store().readEvents(sessionId);
    expect(events).toHaveLength(2 + 60);
    expect(events.map((e) => e.seq)).toEqual(Array.from({ length: 62 }, (_, i) => i + 1));
  });

  it('continues seq from an existing file after a restart', async () => {
    const { sessionId } = await createOne(store());
    await store().appendClient(sessionId, [noteAt('a')]);
    const { createSessionStore } = await import('../../src/sessions');
    const fresh = createSessionStore(dir());
    const [event] = await fresh.appendClient(sessionId, [noteAt('b')]);
    expect(event?.seq).toBe(4);
  });

  it('computes t from at, flooring at 0', async () => {
    const { sessionId } = await createOne(store());
    const [late, early] = await store().appendClient(sessionId, [
      noteAt('late', '2026-10-10T12:01:30.250Z'),
      noteAt('early', '2026-10-10T11:59:00.000Z'),
    ]);
    expect(late).toMatchObject({ t: 90_250, at: '2026-10-10T12:01:30.250Z' });
    expect(early).toMatchObject({ t: 0 });
    const server = await store().appendServer(
      sessionId,
      { type: 'stage_complete', stageId: 'main' },
      new Date('2026-10-10T12:00:02.000Z'),
    );
    expect(server).toMatchObject({ t: 2000, at: '2026-10-10T12:00:02.000Z', seq: 5 });
  });

  it('returns the stored events from appendClient and writes nothing for an empty batch', async () => {
    const { sessionId } = await createOne(store());
    expect(await store().appendClient(sessionId, [])).toEqual([]);
    expect(await lines(sessionId)).toHaveLength(2);
    const [event] = await store().appendClient(sessionId, [{ type: 'file_open', path: 'a.js', at: START.toISOString() }]);
    expect(event).toEqual({ v: 1, seq: 3, t: 0, at: START.toISOString(), type: 'file_open', path: 'a.js' });
  });

  it('still allows a failed batch to be followed by a good one with no seq gap', async () => {
    const { sessionId } = await createOne(store());
    await expect(
      store().appendClient(sessionId, [{ type: 'bogus', at: START.toISOString() } as unknown as ClientEvent]),
    ).rejects.toThrow();
    const [event] = await store().appendClient(sessionId, [noteAt('ok')]);
    expect(event?.seq).toBe(3);
  });
});

describe('closed and unknown sessions', () => {
  it('rejects appendClient once the summary is no longer active', async () => {
    const summary = await createOne(store());
    await store().writeSummary({ ...summary, status: 'ended', endedAt: START.toISOString(), endReason: 'submitted' });
    await expect(store().appendClient(summary.sessionId, [noteAt('x')])).rejects.toBeInstanceOf(SessionClosedError);
    await expect(
      store().appendServer(summary.sessionId, { type: 'session_end', reason: 'submitted' }),
    ).rejects.toBeInstanceOf(SessionClosedError);
    expect(await lines(summary.sessionId)).toHaveLength(2);
  });

  it('lets appendServer write session_end and a final test_run while active', async () => {
    const { sessionId } = await createOne(store());
    const run = await store().appendServer(sessionId, {
      type: 'test_run',
      runId: 'r1',
      scope: 'final',
      passed: 7,
      failed: 0,
      skipped: 0,
      total: 7,
      failingTests: [],
      suiteErrors: 0,
      timedOut: false,
      durationMs: 1200,
    });
    const end = await store().appendServer(sessionId, { type: 'session_end', reason: 'submitted' });
    expect([run.seq, run.type, end.seq, end.type]).toEqual([3, 'test_run', 4, 'session_end']);
  });

  it('treats unknown and malformed ids as not found', async () => {
    for (const id of ['../x', 's-1', 's-20261010-120000-ABCD', '']) {
      await expect(store().appendClient(id, [])).rejects.toBeInstanceOf(SessionNotFoundError);
      await expect(store().appendServer(id, { type: 'session_end', reason: 'abandoned' })).rejects.toBeInstanceOf(SessionNotFoundError);
      await expect(store().readEvents(id)).rejects.toBeInstanceOf(SessionNotFoundError);
      await expect(store().readSummary(id)).rejects.toBeInstanceOf(SessionNotFoundError);
      await expect(store().appendFlaw(id, flaw('f-1'))).rejects.toBeInstanceOf(SessionNotFoundError);
      expect(() => store().dir(id)).toThrow(SessionNotFoundError);
    }
    const missing = 's-20261010-120000-abcd';
    await expect(store().appendClient(missing, [])).rejects.toBeInstanceOf(SessionNotFoundError);
    await expect(store().readSummary(missing)).rejects.toBeInstanceOf(SessionNotFoundError);
  });
});

describe('summary and list', () => {
  it('round-trips writeSummary and leaves no temp files', async () => {
    const summary = await createOne(store());
    const updated: SessionSummary = { ...summary, status: 'ended', endedAt: '2026-10-10T12:30:00.000Z', endReason: 'timeout' };
    await Promise.all([store().writeSummary(updated), store().writeSummary(updated)]);
    expect(await store().readSummary(summary.sessionId)).toEqual(updated);
    const files = await readdir(path.join(dir(), summary.sessionId));
    expect(files.filter((f) => f.endsWith('.tmp'))).toEqual([]);
    expect(files.sort()).toEqual(['events.jsonl', 'summary.json']);
  });

  it('lists newest first and skips unreadable summaries', async () => {
    expect(await store().list()).toEqual([]);
    const a = await createOne(store(), new Date('2026-10-10T10:00:00.000Z'));
    const c = await createOne(store(), new Date('2026-10-10T12:00:00.000Z'));
    const b = await createOne(store(), new Date('2026-10-10T11:00:00.000Z'));
    await mkdir(path.join(dir(), 's-20261010-130000-dead'));
    await writeFile(path.join(dir(), 's-20261010-130000-dead', 'summary.json'), '{not json');
    await mkdir(path.join(dir(), 's-20261010-140000-beef'));
    await mkdir(path.join(dir(), 'stray-dir'));
    await writeFile(path.join(dir(), 'stray-file.txt'), 'x');
    expect((await store().list()).map((s) => s.sessionId)).toEqual([c.sessionId, b.sessionId, a.sessionId]);
  });
});

function flaw(id: string): InjectedFlaw {
  return {
    id,
    responseMessageId: 'a1',
    blockIndex: 0,
    operator: 'flip-comparison',
    originalLine: '  if (a < b) {',
    mutatedLine: '  if (a <= b) {',
    description: 'flipped < to <=',
  };
}

describe('flaws and explain answers', () => {
  it('round-trips flaws and explain answers, with defaults when absent', async () => {
    const { sessionId } = await createOne(store());
    expect(await store().readFlaws(sessionId)).toEqual([]);
    expect(await store().readExplainAnswers(sessionId)).toBeNull();

    await store().appendFlaw(sessionId, flaw('f-1'));
    expect(await store().readFlaws(sessionId)).toEqual([flaw('f-1')]);

    await store().writeExplainAnswers(sessionId, { b1: 'because', b2: 'since' });
    expect(await store().readExplainAnswers(sessionId)).toEqual({ b1: 'because', b2: 'since' });
    const files = await readdir(path.join(dir(), sessionId));
    expect(files.filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('keeps every flaw from concurrent appendFlaw calls', async () => {
    const { sessionId } = await createOne(store());
    await Promise.all(Array.from({ length: 25 }, (_, i) => store().appendFlaw(sessionId, flaw(`f-${i}`))));
    const flaws = await store().readFlaws(sessionId);
    expect(flaws).toHaveLength(25);
    expect(new Set(flaws.map((f) => f.id)).size).toBe(25);
  });
});
