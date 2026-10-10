import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientEvent } from '@lp/shared';
import { ApiError } from '../api';
import { deferred, mockFetch, noteEvent } from '../routes/testUtils';
import type { Reply } from '../routes/testUtils';
import { useEventQueue } from './useEventQueue';

const EVENTS = '/api/sessions/s1/events';
const ROUTE = `POST ${EVENTS}`;
const ok: Reply = { body: { accepted: 1, lastSeq: 1 } };
const fail: Reply = { status: 503, body: { error: 'Server busy' } };

const note = (n: number): ClientEvent => noteEvent(`n${n}`);
const notes = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => note(from + i));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(handler: Parameters<typeof mockFetch>[0][string] = ok, onDropped?: (message: string) => void) {
  const fetch = mockFetch({ [ROUTE]: handler });
  const hook = renderHook(() => useEventQueue('s1', onDropped));
  const sentBatches = () => fetch.callsTo('POST', EVENTS).map((c) => (c.body as { events: ClientEvent[] }).events);
  return { ...fetch, queue: hook.result.current, unmount: hook.unmount, sentBatches };
}

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('useEventQueue batching', () => {
  it('sends everything buffered 1 s after the first event, in order', async () => {
    const { queue, sentBatches } = setup();
    queue.enqueue([note(1)]);
    await advance(400);
    queue.enqueue([note(2), note(3)]);
    await advance(599);
    expect(sentBatches()).toEqual([]);
    await advance(1);
    expect(sentBatches()).toEqual([[note(1), note(2), note(3)]]);
  });

  it('sends at once when 20 events are buffered', async () => {
    const { queue, sentBatches } = setup();
    queue.enqueue(notes(1, 19));
    await advance(0);
    expect(sentBatches()).toEqual([]);
    queue.enqueue([note(20)]);
    await advance(0);
    expect(sentBatches()).toEqual([notes(1, 20)]);
  });

  it('keeps one request in flight and sends later events after it, in order', async () => {
    const first = deferred<Reply>();
    let call = 0;
    const { queue, sentBatches } = setup(() => (call++ === 0 ? first.promise : ok));
    queue.enqueue([note(1)]);
    await advance(1000);
    queue.enqueue([note(2)]);
    queue.enqueue(notes(3, 22)); // over the batch size, but a request is still in flight
    await advance(5000);
    expect(sentBatches()).toEqual([[note(1)]]);

    first.resolve(ok);
    await advance(0);
    expect(sentBatches()).toEqual([[note(1)], [note(2), ...notes(3, 22)]]);
  });
});

describe('useEventQueue retries', () => {
  it('retries a failed batch after 1 s and keeps it ahead of newer events', async () => {
    let call = 0;
    const { queue, sentBatches } = setup(() => (call++ === 0 ? fail : ok));
    queue.enqueue([note(1)]);
    await advance(1000);
    expect(sentBatches()).toHaveLength(1);
    queue.enqueue([note(2)]);
    await advance(999);
    expect(sentBatches()).toHaveLength(1);
    await advance(1);
    expect(sentBatches()).toEqual([[note(1)], [note(1), note(2)]]);
    await expect(queue.flush()).resolves.toBeUndefined();
  });

  it('backs off 1 s, 2 s, 4 s, then flush() rejects; the events stay queued in order', async () => {
    const { queue, sentBatches } = setup(fail);
    queue.enqueue([note(1), note(2)]);
    const flushed = queue.flush();
    const outcome = flushed.then(
      () => 'resolved',
      (error: unknown) => error,
    );
    await advance(0);
    expect(sentBatches()).toHaveLength(1); // flush() does not wait for the batch delay
    await advance(1000);
    expect(sentBatches()).toHaveLength(2);
    await advance(2000);
    expect(sentBatches()).toHaveLength(3);
    await advance(3999);
    expect(sentBatches()).toHaveLength(3);
    await advance(1);
    expect(sentBatches()).toHaveLength(4);
    const error = await outcome;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 503, message: 'Server busy' });

    // Nothing more is scheduled after giving up …
    await advance(20_000);
    expect(sentBatches()).toHaveLength(4);
    // … but the next flush tries again with the same events, still first.
    queue.enqueue([note(3)]);
    void queue.flush().catch(() => {});
    await advance(0);
    expect(sentBatches()[4]).toEqual([note(1), note(2), note(3)]);
  });
});

describe('useEventQueue batches the server rejects', () => {
  const rejected: Reply = { status: 400, body: { error: 'Invalid event' } };
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('drops a 4xx batch without retrying, logs the server message, and sends the next batch', async () => {
    let call = 0;
    const { queue, sentBatches } = setup(() => (call++ === 0 ? rejected : ok));
    queue.enqueue([note(1)]);
    await advance(1000);
    expect(sentBatches()).toEqual([[note(1)]]);
    expect(consoleError).toHaveBeenCalledOnce();
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('Invalid event'));

    await advance(20_000); // no retry timer
    expect(sentBatches()).toEqual([[note(1)]]);

    queue.enqueue([note(2)]);
    await advance(1000);
    expect(sentBatches()).toEqual([[note(1)], [note(2)]]);
  });

  it('continues with the events that queued up behind the dropped batch, and flush() resolves once they are delivered', async () => {
    const first = deferred<Reply>();
    let call = 0;
    const { queue, sentBatches } = setup(() => (call++ === 0 ? first.promise : ok));
    queue.enqueue([note(1)]);
    await advance(1000);
    queue.enqueue([note(2), note(3)]);
    let done = false;
    const flushed = queue.flush().then(() => {
      done = true;
    });
    await advance(0);
    expect(done).toBe(false);

    first.resolve(rejected);
    await flushed;
    expect(sentBatches()).toEqual([[note(1)], [note(2), note(3)]]);
  });

  it('flush() resolves, not rejects, when its own batch is dropped', async () => {
    const { queue, sentBatches } = setup(rejected);
    queue.enqueue([note(1), note(2)]);
    await expect(queue.flush()).resolves.toBeUndefined();
    expect(sentBatches()).toEqual([[note(1), note(2)]]);
    // The dropped events are gone for good: a later flush has nothing to send.
    await expect(queue.flush()).resolves.toBeUndefined();
    expect(sentBatches()).toHaveLength(1);
  });

  it('reports the first drop once, with the server message, however many batches are dropped', async () => {
    const onDropped = vi.fn();
    const { queue, sentBatches } = setup(rejected, onDropped);
    queue.enqueue([note(1)]);
    await queue.flush();
    queue.enqueue([note(2)]);
    await queue.flush();
    expect(sentBatches()).toEqual([[note(1)], [note(2)]]);
    expect(onDropped).toHaveBeenCalledExactlyOnceWith('Invalid event');
    expect(consoleError).toHaveBeenCalledTimes(2);
  });

  it('drops a 409 (session no longer active) silently', async () => {
    const onDropped = vi.fn();
    const { queue, sentBatches } = setup({ status: 409, body: { error: 'Session is not active' } }, onDropped);
    queue.enqueue([note(1)]);
    await expect(queue.flush()).resolves.toBeUndefined();
    await advance(20_000);
    expect(sentBatches()).toEqual([[note(1)]]);
    expect(onDropped).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('does not let a silent 409 use up the one report', async () => {
    const onDropped = vi.fn();
    let call = 0;
    const { queue } = setup(() => (call++ === 0 ? { status: 409, body: { error: 'Session is not active' } } : rejected), onDropped);
    queue.enqueue([note(1)]);
    await queue.flush();
    queue.enqueue([note(2)]);
    await queue.flush();
    expect(onDropped).toHaveBeenCalledExactlyOnceWith('Invalid event');
  });

  it.each([
    ['500', { status: 500, body: { error: 'Boom' } }],
    ['408', { status: 408, body: { error: 'Request timeout' } }],
    ['429', { status: 429, body: { error: 'Slow down' } }],
  ] as [string, Reply][])('still retries a %s', async (_status, reply) => {
    const onDropped = vi.fn();
    let call = 0;
    const { queue, sentBatches } = setup(() => (call++ === 0 ? reply : ok), onDropped);
    queue.enqueue([note(1)]);
    await advance(1000);
    expect(sentBatches()).toHaveLength(1);
    await advance(1000);
    expect(sentBatches()).toEqual([[note(1)], [note(1)]]);
    await expect(queue.flush()).resolves.toBeUndefined();
    expect(onDropped).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('still retries a network error', async () => {
    const onDropped = vi.fn();
    let call = 0;
    const { queue, sentBatches } = setup(() => {
      if (call++ === 0) throw new TypeError('Failed to fetch');
      return ok;
    }, onDropped);
    queue.enqueue([note(1)]);
    await advance(1000);
    await advance(1000);
    expect(sentBatches()).toEqual([[note(1)], [note(1)]]);
    expect(onDropped).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('uses the latest onDropped callback without rebuilding the queue', async () => {
    const stale = vi.fn();
    const latest = vi.fn();
    mockFetch({ [ROUTE]: rejected });
    const hook = renderHook(({ cb }) => useEventQueue('s1', cb), { initialProps: { cb: stale } });
    const first = hook.result.current;
    hook.rerender({ cb: latest });
    expect(hook.result.current).toBe(first);
    first.enqueue([note(1)]);
    await first.flush();
    expect(stale).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledExactlyOnceWith('Invalid event');
  });
});

describe('useEventQueue flush()', () => {
  it('resolves at once when nothing is buffered', async () => {
    const { queue, fetchMock } = setup();
    await expect(queue.flush()).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends immediately and resolves only once the server has accepted the events', async () => {
    const response = deferred<Reply>();
    const { queue, sentBatches } = setup(() => response.promise);
    queue.enqueue([note(1)]);
    let done = false;
    const flushed = queue.flush().then(() => {
      done = true;
    });
    await advance(0);
    expect(sentBatches()).toEqual([[note(1)]]);
    expect(done).toBe(false);
    response.resolve(ok);
    await flushed;
    expect(done).toBe(true);
  });

  it('waits for an in-flight batch and the events queued behind it', async () => {
    const first = deferred<Reply>();
    let call = 0;
    const { queue, sentBatches } = setup(() => (call++ === 0 ? first.promise : ok));
    queue.enqueue([note(1)]);
    await advance(1000);
    queue.enqueue([note(2)]);
    let done = false;
    const flushed = queue.flush().then(() => {
      done = true;
    });
    await advance(0);
    expect(done).toBe(false);
    first.resolve(ok);
    await flushed;
    expect(sentBatches()).toEqual([[note(1)], [note(2)]]);
  });
});

describe('useEventQueue sendBeacon', () => {
  function stubBeacon(result = true) {
    const sendBeacon = vi.fn((_url: string, _data?: BodyInit | null) => result);
    Object.defineProperty(navigator, 'sendBeacon', { value: sendBeacon, configurable: true });
    return sendBeacon;
  }

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'sendBeacon');
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('hands buffered events to sendBeacon on pagehide, as JSON, and does not send them again', async () => {
    const sendBeacon = stubBeacon();
    const { queue, sentBatches } = setup();
    queue.enqueue([note(1), note(2)]);
    window.dispatchEvent(new Event('pagehide'));

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeacon.mock.calls[0]!;
    expect(url).toBe(EVENTS);
    expect(blob).toBeInstanceOf(Blob);
    expect((blob as Blob).type).toBe('application/json');
    expect(JSON.parse(await (blob as Blob).text())).toEqual({ events: [note(1), note(2)] });

    await advance(5000);
    expect(sentBatches()).toEqual([]);
    await expect(queue.flush()).resolves.toBeUndefined();
  });

  it('beacons when the page becomes hidden, not when it becomes visible', () => {
    const sendBeacon = stubBeacon();
    const { queue } = setup();
    queue.enqueue([note(1)]);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sendBeacon).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });

  it('keeps the events for normal delivery when the browser refuses the beacon', async () => {
    stubBeacon(false);
    const { queue, sentBatches } = setup();
    queue.enqueue([note(1)]);
    window.dispatchEvent(new Event('pagehide'));
    await advance(1000);
    expect(sentBatches()).toEqual([[note(1)]]);
  });

  it('stops listening after unmount', () => {
    const sendBeacon = stubBeacon();
    const { queue, unmount } = setup();
    unmount();
    queue.enqueue([note(1)]);
    window.dispatchEvent(new Event('pagehide'));
    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
