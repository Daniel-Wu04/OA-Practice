import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpenHintResponse } from '@lp/shared';
import { deferred, mockFetch } from '../routes/testUtils';
import type { Reply } from '../routes/testUtils';
import { HINT_TEXTS, makeLearnState, makePlaybook, makeScenarioBug } from './testData';
import { LEARN_POLL_MS, useLearnState } from './useLearnState';

const LEARN = '/api/learn/s1';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useLearnState loading', () => {
  it('loads the state on mount', async () => {
    const state = makeLearnState({ playbook: makePlaybook(2) });
    const { callsTo } = mockFetch({ [`GET ${LEARN}`]: { body: state } });
    const { result } = renderHook(() => useLearnState('s1', true));
    expect(result.current.state).toBeNull();
    await waitFor(() => expect(result.current.state).toEqual(state));
    expect(result.current.error).toBeNull();
    expect(callsTo('GET', LEARN)).toHaveLength(1);
  });

  it('makes no request when it is not enabled', async () => {
    const { calls } = mockFetch({});
    const { result } = renderHook(() => useLearnState('s1', false));
    await act(async () => {
      await result.current.refresh();
    });
    expect(calls).toHaveLength(0);
    expect(result.current.state).toBeNull();
  });

  it('refresh() reads the state again', async () => {
    const { callsTo, routes } = mockFetch({ [`GET ${LEARN}`]: { body: makeLearnState() } });
    const { result } = renderHook(() => useLearnState('s1', true));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    routes[`GET ${LEARN}`] = { body: makeLearnState({ playbook: makePlaybook(4) }) };
    await act(async () => {
      await result.current.refresh();
    });
    expect(callsTo('GET', LEARN)).toHaveLength(2);
    expect(result.current.state?.playbook.filter((step) => step.done)).toHaveLength(4);
  });

  it('keeps the last good state when a refresh fails, and clears the error on the next success', async () => {
    const first = makeLearnState({ playbook: makePlaybook(1) });
    const { routes } = mockFetch({ [`GET ${LEARN}`]: { body: first } });
    const { result } = renderHook(() => useLearnState('s1', true));
    await waitFor(() => expect(result.current.state).toEqual(first));

    routes[`GET ${LEARN}`] = { status: 500, body: { error: 'Server down' } };
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.state).toEqual(first);
    expect(result.current.error).toBe('Server down');

    routes[`GET ${LEARN}`] = { body: first };
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.error).toBeNull();
  });
});

describe('useLearnState polling', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });

  const tick = () => act(async () => void (await vi.advanceTimersByTimeAsync(LEARN_POLL_MS)));

  it('refreshes every 10 s while the page is visible', async () => {
    const { callsTo } = mockFetch({ [`GET ${LEARN}`]: { body: makeLearnState() } });
    renderHook(() => useLearnState('s1', true));
    await act(async () => {});
    expect(callsTo('GET', LEARN)).toHaveLength(1);

    await tick();
    expect(callsTo('GET', LEARN)).toHaveLength(2);
    await tick();
    expect(callsTo('GET', LEARN)).toHaveLength(3);
  });

  it('skips the tick while the page is hidden, and resumes when it is visible again', async () => {
    const { callsTo } = mockFetch({ [`GET ${LEARN}`]: { body: makeLearnState() } });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderHook(() => useLearnState('s1', true));
    await act(async () => {});
    expect(callsTo('GET', LEARN)).toHaveLength(1);

    await tick();
    expect(callsTo('GET', LEARN)).toHaveLength(1);
    visibility.mockReturnValue('visible');
    await tick();
    expect(callsTo('GET', LEARN)).toHaveLength(2);
  });

  it('stops polling when it unmounts', async () => {
    const { callsTo } = mockFetch({ [`GET ${LEARN}`]: { body: makeLearnState() } });
    const { unmount } = renderHook(() => useLearnState('s1', true));
    await act(async () => {});
    unmount();
    await tick();
    expect(callsTo('GET', LEARN)).toHaveLength(1);
  });

  it('does not poll when it is not enabled', async () => {
    const { calls } = mockFetch({});
    renderHook(() => useLearnState('s1', false));
    await tick();
    expect(calls).toHaveLength(0);
  });
});

describe('useLearnState openHint', () => {
  it('posts the request and replaces the state with the response state', async () => {
    const opened = makeLearnState({
      scenarioBugs: [makeScenarioBug({ hints: [{ level: 1, text: HINT_TEXTS[1] }] })],
    });
    const response: OpenHintResponse = { hint: { level: 1, text: HINT_TEXTS[1] }, state: opened };
    const { callsTo } = mockFetch({
      [`GET ${LEARN}`]: { body: makeLearnState() },
      [`POST ${LEARN}/hints`]: { body: response },
    });
    const { result } = renderHook(() => useLearnState('s1', true));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    let returned: OpenHintResponse | undefined;
    await act(async () => {
      returned = await result.current.openHint({ target: 'scenario', bugId: 'missing-guard' });
    });
    expect(returned).toEqual(response);
    expect(result.current.state).toEqual(opened);
    expect(callsTo('POST', `${LEARN}/hints`)[0]?.body).toEqual({ target: 'scenario', bugId: 'missing-guard' });
  });

  it('rejects with the server message and leaves the state alone', async () => {
    const before = makeLearnState();
    mockFetch({
      [`GET ${LEARN}`]: { body: before },
      [`POST ${LEARN}/hints`]: { status: 409, body: { error: 'All levels are open' } },
    });
    const { result } = renderHook(() => useLearnState('s1', true));
    await waitFor(() => expect(result.current.state).toEqual(before));
    await act(async () => {
      await expect(result.current.openHint({ target: 'planted', bugId: 'f-1' })).rejects.toThrow('All levels are open');
    });
    expect(result.current.state).toEqual(before);
    expect(result.current.error).toBeNull();
  });

  it('is not overwritten by a slower refresh that started before the hint opened', async () => {
    const stale = makeLearnState();
    const opened = makeLearnState({
      scenarioBugs: [makeScenarioBug({ hints: [{ level: 1, text: HINT_TEXTS[1] }] })],
    });
    const slowRefresh = deferred<Reply>();
    let gets = 0;
    mockFetch({
      [`GET ${LEARN}`]: () => (++gets === 1 ? { body: stale } : slowRefresh.promise),
      [`POST ${LEARN}/hints`]: { body: { hint: { level: 1, text: HINT_TEXTS[1] }, state: opened } },
    });
    const { result } = renderHook(() => useLearnState('s1', true));
    await waitFor(() => expect(result.current.state).toEqual(stale));

    let refreshing!: Promise<void>;
    act(() => {
      refreshing = result.current.refresh();
    });
    await act(async () => {
      await result.current.openHint({ target: 'scenario', bugId: 'missing-guard' });
    });
    expect(result.current.state).toEqual(opened);

    await act(async () => {
      slowRefresh.resolve({ body: stale });
      await refreshing;
    });
    expect(result.current.state).toEqual(opened);
  });
});
