import { useCallback, useEffect, useRef, useState } from 'react';
import type { JuniorMessageView } from '@lp/shared';
import { errorMessage, listCoachMessages, sendCoachMessage } from '../api';

const COACH_FALLBACK_LABEL = 'Coach';

/** The model that answered last, or a plain label while the chat is empty. */
export function coachModelLabel(messages: JuniorMessageView[]): string {
  return messages.findLast((message) => message.role === 'assistant' && message.model)?.model ?? COACH_FALLBACK_LABEL;
}

export interface CoachChat {
  /** Null until the first load succeeds. */
  messages: JuniorMessageView[] | null;
  loadError: string | null;
  asking: boolean;
  reload: () => void;
  ask: (text: string) => Promise<void>;
}

/** The in-session coach chat (Learn mode): loads the history on mount, one question at a time. */
export function useCoachChat(sessionId: string, enabled: boolean, onError: (message: string) => void): CoachChat {
  const [messages, setMessages] = useState<JuniorMessageView[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(false);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setLoadError(null);
    listCoachMessages(sessionId).then(
      (loaded) => {
        if (!cancelled) setMessages(loaded);
      },
      (failure: unknown) => {
        if (!cancelled) setLoadError(errorMessage(failure));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [sessionId, enabled, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const ask = useCallback(
    async (text: string) => {
      if (askingRef.current) return;
      askingRef.current = true;
      setAsking(true);
      try {
        const { prompt, response } = await sendCoachMessage(sessionId, text);
        setMessages((current) => [...(current ?? []), prompt, response]);
      } catch (failure) {
        onErrorRef.current(errorMessage(failure));
      } finally {
        askingRef.current = false;
        setAsking(false);
      }
    },
    [sessionId],
  );

  return { messages, loadError, asking, reload, ask };
}
