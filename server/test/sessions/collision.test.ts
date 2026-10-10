import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const bytes = vi.hoisted(() => ({ queue: [] as string[] }));

// Only the 4-hex id suffix uses randomBytes, so queued values control id collisions.
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return {
    ...actual,
    randomBytes: (size: number) => {
      const next = bytes.queue.shift();
      return next === undefined ? actual.randomBytes(size) : Buffer.from(next, 'hex');
    },
  };
});

const { createOne } = await import('./helpers');
const { createSessionStore } = await import('../../src/sessions');

let root = '';
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('id collisions', () => {
  it('retries with a new suffix when the id is already taken', async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'lp-sessions-collision-'));
    const store = createSessionStore(path.join(root, 'sessions'));
    bytes.queue.push('abcd', 'abcd', 'abcd', '1234');
    const first = await createOne(store);
    const second = await createOne(store);
    expect(first.sessionId).toBe('s-20261010-120000-abcd');
    expect(second.sessionId).toBe('s-20261010-120000-1234');
    expect((await readdir(path.join(root, 'sessions'))).sort()).toEqual([first.sessionId, second.sessionId].sort());
  });
});
