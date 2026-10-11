import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClientEvent } from '@lp/shared';
import { EventValidationError } from '../../src/sessions';
import { createOne, noteAt, useStore } from './helpers';

const { dir, store } = useStore();
const AT = '2026-10-10T12:00:05.000Z';

async function lineCount(sessionId: string): Promise<number> {
  const raw = await readFile(path.join(dir(), sessionId, 'events.jsonl'), 'utf8');
  return raw.split('\n').filter((l) => l !== '').length;
}

const bad = (event: unknown): ClientEvent => event as ClientEvent;

describe('appendClient validation', () => {
  it('rejects the whole batch when one event is bad, naming index and field', async () => {
    const { sessionId } = await createOne(store());
    const batch = [
      noteAt('fine'),
      bad({ type: 'file_edit', path: 'a.js', patch: 'p', added: '3', removed: 0, at: AT }),
      noteAt('also fine'),
    ];
    const err = await store().appendClient(sessionId, batch).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EventValidationError);
    expect((err as Error).message).toContain('events[1]');
    expect((err as Error).message).toContain('added');
    expect(await lineCount(sessionId)).toBe(2);
  });

  it('rejects server-only and unknown event types', async () => {
    const { sessionId } = await createOne(store());
    for (const type of ['session_end', 'test_run', 'nonsense', undefined, 7]) {
      await expect(store().appendClient(sessionId, [bad({ type, at: AT })])).rejects.toThrow(/events\[0\]\.type/);
    }
    expect(await lineCount(sessionId)).toBe(2);
  });

  it('rejects hint_open: a server-only Learn event the client must not forge', async () => {
    const { sessionId } = await createOne(store());
    const forged = bad({ type: 'hint_open', target: 'scenario', bugId: 'bug-1', level: 3, at: AT });
    await expect(store().appendClient(sessionId, [noteAt('fine'), forged])).rejects.toThrow(/events\[1\]\.type: unknown client event type/);
    expect(await lineCount(sessionId)).toBe(2);
  });

  it('rejects a missing, non-string or unparseable at', async () => {
    const { sessionId } = await createOne(store());
    for (const at of [undefined, 12345, 'yesterday', '2026-13-45T99:00:00Z', '']) {
      await expect(store().appendClient(sessionId, [bad({ type: 'note', text: 'x', at })])).rejects.toThrow(/events\[0\]\.at/);
    }
    expect(await lineCount(sessionId)).toBe(2);
  });

  it('rejects missing and wrongly typed fields, including optional ones when present', async () => {
    const { sessionId } = await createOne(store());
    const cases: [unknown, RegExp][] = [
      [{ type: 'note', at: AT }, /text/],
      [{ type: 'note', text: 5, at: AT }, /text/],
      [{ type: 'file_open', path: null, at: AT }, /path/],
      [{ type: 'paste', path: 'a', line: 1, column: 1, text: 't', matchedResponseId: 4, at: AT }, /matchedResponseId/],
      [{ type: 'paste', path: 'a', line: 1, column: 1, text: 't', matchedBlockIndex: '0', at: AT }, /matchedBlockIndex/],
      [{ type: 'apply', responseId: 'a1', blockIndex: 0, path: 'a', line: 1, text: 't', at: AT }, /column/],
      ['not an object', /events\[0\]/],
      [null, /events\[0\]/],
    ];
    for (const [event, pattern] of cases) {
      await expect(store().appendClient(sessionId, [bad(event)])).rejects.toThrow(pattern);
    }
    expect(await lineCount(sessionId)).toBe(2);
  });

  it('rejects a non-array batch', async () => {
    const { sessionId } = await createOne(store());
    await expect(store().appendClient(sessionId, bad({}) as unknown as ClientEvent[])).rejects.toBeInstanceOf(EventValidationError);
  });

  it('drops unknown extra fields instead of storing them', async () => {
    const { sessionId } = await createOne(store());
    await store().appendClient(sessionId, [
      bad({ type: 'file_open', path: 'a.js', at: AT, seq: 999, t: 999, v: 2, secret: 'x' }),
    ]);
    const raw = (await readFile(path.join(dir(), sessionId, 'events.jsonl'), 'utf8')).trim().split('\n');
    const stored = JSON.parse(raw.at(-1) as string);
    expect(stored).toEqual({ v: 1, seq: 3, t: 5000, at: AT, type: 'file_open', path: 'a.js' });
  });

  it('accepts every client event type with optional fields absent or present', async () => {
    const { sessionId } = await createOne(store());
    const events: ClientEvent[] = [
      { type: 'file_open', path: 'a.js', at: AT },
      { type: 'file_edit', path: 'a.js', patch: '@@', added: 1, removed: 0, at: AT },
      { type: 'apply', responseId: 'a1', blockIndex: 0, path: 'a.js', line: 3, column: 1, text: 'x', at: AT },
      { type: 'paste', path: 'a.js', line: 1, column: 1, text: 'x', at: AT },
      { type: 'paste', path: 'a.js', line: 1, column: 1, text: 'x', matchedResponseId: 'a1', matchedBlockIndex: 0, at: AT },
      { type: 'note', text: 'n', at: AT },
      { type: 'explain_check', blockId: 'b1', path: 'a.js', startLine: 1, endLine: 4, code: 'c', answer: 'ans', at: AT },
      { type: 'revert', path: 'a.js', at: AT },
      { type: 'readonly_violation', path: 'a.js', at: AT },
    ];
    const stored = await store().appendClient(sessionId, events);
    expect(stored).toHaveLength(9);
    for (const [i, event] of stored.entries()) {
      const { at, ...payload } = events[i] as ClientEvent;
      expect(event).toMatchObject({ ...payload, at, seq: i + 3 });
    }
  });
});
