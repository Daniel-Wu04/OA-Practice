import { useCallback, useEffect, useRef, useState } from 'react';
import type { LearnStateResponse, OpenHintRequest, OpenHintResponse } from '@lp/shared';
import { errorMessage, getLearnState, openHint as requestHint } from '../api';

export const LEARN_POLL_MS = 10_000;

export interface LearnStateHandle {
  /** Null until the first load succeeds. */
  state: LearnStateResponse | null;
  /** Set when the latest refresh failed; the last good `state` is kept. */
  error: string | null;
  refresh: () => Promise<void>;
  /** Opens the next hint level and replaces the state with the server's answer. Rejects when the request fails. */
  openHint: (body: OpenHintRequest) => Promise<OpenHintResponse>;
}

/**
 * The Learn guide's state (D30-D36), kept in step with the session log: loaded on mount, refreshed on
 * demand and every 10 s while the page is visible. Idle (no requests) when `enabled` is false.
 */
export function useLearnState(sessionId: string, enabled: boolean): LearnStateHandle {
  const [state, setState] = useState<LearnStateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only the newest answer may land: a slow refresh must not undo a hint just opened.
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const id = ++latest.current;
    try {
      const next = await getLearnState(sessionId);
      if (id !== latest.current) return;
      setState(next);
      setError(null);
    } catch (failure) {
      if (id !== latest.current) return;
      setError(errorMessage(failure));
    }
  }, [sessionId, enabled]);

  const openHint = useCallback(
    async (body: OpenHintRequest) => {
      const response = await requestHint(sessionId, body);
      latest.current++;
      setState(response.state);
      setError(null);
      return response;
    },
    [sessionId],
  );

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') void refresh();
    }, LEARN_POLL_MS);
    return () => clearInterval(timer);
  }, [enabled, refresh]);

  return { state, error, refresh, openHint };
}
