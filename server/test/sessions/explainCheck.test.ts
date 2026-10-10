import { describe, expect, it } from 'vitest';
import type { ClientEvent } from '@lp/shared';
import { SessionClosedError } from '../../src/sessions';
import { createOne, noteAt, useStore } from './helpers';

const { store } = useStore();

const explainAt = (answer: string): ClientEvent => ({
  type: 'explain_check',
  blockId: 'a1:0',
  path: 'src/app.js',
  startLine: 3,
  endLine: 6,
  code: 'const x = 1;',
  answer,
  at: '2026-10-10T13:00:00.000Z',
});

describe('appendClient after the session ends', () => {
  it.each(['ended', 'graded'] as const)('accepts a batch of explain_check events when %s', async (status) => {
    const summary = await createOne(store());
    await store().writeSummary({ ...summary, status });
    const stored = await store().appendClient(summary.sessionId, [explainAt('first'), explainAt('second')]);
    expect(stored.map((e) => e.seq)).toEqual([3, 4]);
    expect(stored[0]).toMatchObject({ type: 'explain_check', blockId: 'a1:0', answer: 'first', t: 3_600_000 });
    expect(await store().readEvents(summary.sessionId)).toHaveLength(4);
  });

  it('still rejects every other event type, and mixed batches, once ended', async () => {
    const summary = await createOne(store());
    await store().writeSummary({ ...summary, status: 'ended' });
    await expect(store().appendClient(summary.sessionId, [noteAt('late')])).rejects.toBeInstanceOf(SessionClosedError);
    await expect(
      store().appendClient(summary.sessionId, [explainAt('ok'), noteAt('late')]),
    ).rejects.toBeInstanceOf(SessionClosedError);
    await expect(store().appendClient(summary.sessionId, [])).rejects.toBeInstanceOf(SessionClosedError);
    expect(await store().readEvents(summary.sessionId)).toHaveLength(2);
  });
});
