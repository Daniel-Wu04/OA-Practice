import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { JuniorMessageView } from '@lp/shared';
import { SessionNotFoundError } from '../../src/sessions';
import { createOne, useStore } from './helpers';

const { store } = useStore();

const message = (n: number): JuniorMessageView => ({
  messageId: `c${n}`,
  role: 'user',
  text: `Question ${n} ${'x'.repeat(2_000)}`,
  at: '2026-10-10T13:00:00.000Z',
});

describe('coach messages', () => {
  it('reads [] before the first message, then the appended messages in order', async () => {
    const { sessionId } = await createOne(store());
    expect(await store().readCoachMessages(sessionId)).toEqual([]);
    const answer: JuniorMessageView = {
      messageId: 'k1',
      role: 'assistant',
      text: 'Answer',
      at: '2026-10-10T13:00:01.000Z',
      model: 'm',
      usage: { inputTokens: 10, outputTokens: 2 },
    };
    await store().appendCoachMessage(sessionId, message(1));
    await store().appendCoachMessage(sessionId, answer);
    expect(await store().readCoachMessages(sessionId)).toEqual([message(1), answer]);
  });

  it('writes coach.jsonl only, never events.jsonl', async () => {
    const { sessionId } = await createOne(store());
    const eventsFile = path.join(store().dir(sessionId), 'events.jsonl');
    const before = await readFile(eventsFile, 'utf8');
    await store().appendCoachMessage(sessionId, message(1));
    expect(await readFile(eventsFile, 'utf8')).toBe(before);
    expect(await readFile(path.join(store().dir(sessionId), 'coach.jsonl'), 'utf8')).toBe(`${JSON.stringify(message(1))}\n`);
  });

  it('keeps every line whole under concurrent appends', async () => {
    const { sessionId } = await createOne(store());
    await Promise.all(Array.from({ length: 25 }, (_, i) => store().appendCoachMessage(sessionId, message(i + 1))));
    const read = await store().readCoachMessages(sessionId);
    expect(read).toHaveLength(25);
    expect(read.map((m) => m.messageId).sort()).toEqual(Array.from({ length: 25 }, (_, i) => `c${i + 1}`).sort());
  });

  it('rejects unknown and malformed sessions', async () => {
    await expect(store().appendCoachMessage('s-20990101-000000-abcd', message(1))).rejects.toBeInstanceOf(SessionNotFoundError);
    await expect(store().appendCoachMessage('nope', message(1))).rejects.toBeInstanceOf(SessionNotFoundError);
    await expect(store().readCoachMessages('nope')).rejects.toBeInstanceOf(SessionNotFoundError);
  });
});
