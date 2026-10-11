import type { CompletionRequest } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { FakeProvider } from '../../src/providers';

function req(overrides: Partial<CompletionRequest> = {}): CompletionRequest {
  return {
    purpose: 'junior',
    model: 'test-model',
    system: 'sys',
    messages: [{ role: 'user', content: 'hello' }],
    cache: 'none',
    maxTokens: 100,
    ...overrides,
  };
}

describe('FakeProvider', () => {
  it('is named fake', () => {
    expect(new FakeProvider(['x']).name).toBe('fake');
  });

  it('returns array entries in order, then repeats the last one', async () => {
    const p = new FakeProvider(['a', 'b', 'c']);
    const texts: string[] = [];
    for (let i = 0; i < 5; i++) texts.push((await p.complete(req())).text);
    expect(texts).toEqual(['a', 'b', 'c', 'c', 'c']);
  });

  it('rejects an empty array script', () => {
    expect(() => new FakeProvider([])).toThrow();
  });

  it('passes the request and call index to a function script', async () => {
    const seen: { r: CompletionRequest; i: number }[] = [];
    const p = new FakeProvider((r, i) => {
      seen.push({ r, i });
      return `reply ${i}`;
    });
    const r0 = req({ system: 'one' });
    const r1 = req({ system: 'two' });
    expect((await p.complete(r0)).text).toBe('reply 0');
    expect((await p.complete(r1)).text).toBe('reply 1');
    expect(seen).toEqual([
      { r: r0, i: 0 },
      { r: r1, i: 1 },
    ]);
  });

  it('records every request in order', async () => {
    const p = new FakeProvider(['ok']);
    const r0 = req({ system: 'one' });
    const r1 = req({ system: 'two' });
    await p.complete(r0);
    await p.complete(r1);
    expect(p.calls).toEqual([r0, r1]);
    expect(p.calls[0]).toBe(r0);
  });

  it('echoes the model and reports usage as ceil(chars / 4)', async () => {
    const p = new FakeProvider(['abcdefghi']); // 9 chars -> 3 output tokens
    const result = await p.complete(
      req({
        model: 'm-1',
        system: 'sssss', // 5
        messages: [
          { role: 'user', content: 'aaaa' }, // 4
          { role: 'assistant', content: 'bb' }, // 2
          { role: 'user', content: 'c' }, // 1  -> 12 chars -> 3 input tokens
        ],
      }),
    );
    expect(result.model).toBe('m-1');
    expect(result.stopReason).toBe('end_turn');
    expect(result.usage).toEqual({ inputTokens: 3, outputTokens: 3 });

    const odd = await new FakeProvider(['x']).complete(req({ system: 'abc', messages: [] }));
    expect(odd.usage).toEqual({ inputTokens: 1, outputTokens: 1 });
  });

  it('counts systemContext in the input tokens and records it in calls', async () => {
    const p = new FakeProvider(['x']);
    const request = req({ system: 'sss', systemContext: 'cccccc', messages: [{ role: 'user', content: 'q' }], cache: 'system' });
    const result = await p.complete(request); // 3 + 6 + 1 = 10 chars -> 3 input tokens
    expect(result.usage.inputTokens).toBe(3);
    expect(p.calls[0]).toBe(request);
  });

  it('waits latencyMs and reports the elapsed time', async () => {
    const p = new FakeProvider(['x'], { latencyMs: 60 });
    const started = Date.now();
    const result = await p.complete(req());
    expect(Date.now() - started).toBeGreaterThanOrEqual(55);
    expect(result.latencyMs).toBeGreaterThanOrEqual(55);
    expect(result.latencyMs).toBeLessThan(1000);
  });

  it('defaults to no delay', async () => {
    const result = await new FakeProvider(['x']).complete(req());
    expect(result.latencyMs).toBeLessThan(50);
  });

  it('rejects immediately when the signal is already aborted', async () => {
    const p = new FakeProvider(['x'], { latencyMs: 5000 });
    const controller = new AbortController();
    controller.abort();
    const started = Date.now();
    await expect(p.complete(req(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('rejects when the signal aborts during the delay', async () => {
    const p = new FakeProvider(['x'], { latencyMs: 5000 });
    const controller = new AbortController();
    const pending = p.complete(req(), controller.signal);
    setTimeout(() => controller.abort(), 20);
    const started = Date.now();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
