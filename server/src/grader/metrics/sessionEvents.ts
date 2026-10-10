import type { EventType, SessionEvent, SessionEventOf } from '@lp/shared';

/** Events ordered by t, ties by seq (docs/contracts.md). Never mutates the input. */
export function sortEvents(events: readonly SessionEvent[]): SessionEvent[] {
  return [...events].sort((a, b) => a.t - b.t || a.seq - b.seq);
}

export function ofType<T extends EventType>(events: readonly SessionEvent[], type: T): SessionEventOf<T>[] {
  return events.filter((event) => event.type === type) as SessionEventOf<T>[];
}

export function isVisibleTestRun(event: SessionEvent): boolean {
  return event.type === 'test_run' && event.scope === 'visible';
}

/** Active-work event = file_edit, apply, paste, visible test_run, ai_prompt. */
export function isActiveWork(event: SessionEvent): boolean {
  return (
    event.type === 'file_edit' ||
    event.type === 'apply' ||
    event.type === 'paste' ||
    event.type === 'ai_prompt' ||
    isVisibleTestRun(event)
  );
}

/** Session start = t of session_start (0 if absent); end = t of session_end, else of the last event. */
export function sessionBounds(sorted: readonly SessionEvent[]): { startT: number; endT: number } {
  const startT = sorted.find((event) => event.type === 'session_start')?.t ?? 0;
  const endT = sorted.findLast((event) => event.type === 'session_end')?.t ?? sorted.at(-1)?.t ?? startT;
  return { startT, endT };
}

/** An apply, or a paste that matched an AI code block. */
export interface AiInsert {
  /** Position in the sorted event list. */
  index: number;
  seq: number;
  t: number;
  path: string;
  text: string;
  responseId: string;
  /** Undefined only for a malformed paste that has matchedResponseId but no matchedBlockIndex. */
  blockIndex: number | undefined;
}

/** AI inserts in time order. `sorted` must come from sortEvents. */
export function aiInserts(sorted: readonly SessionEvent[]): AiInsert[] {
  const inserts: AiInsert[] = [];
  sorted.forEach((event, index) => {
    if (event.type === 'apply') {
      inserts.push({ index, seq: event.seq, t: event.t, path: event.path, text: event.text, responseId: event.responseId, blockIndex: event.blockIndex });
    } else if (event.type === 'paste' && event.matchedResponseId !== undefined) {
      inserts.push({ index, seq: event.seq, t: event.t, path: event.path, text: event.text, responseId: event.matchedResponseId, blockIndex: event.matchedBlockIndex });
    }
  });
  return inserts;
}

/** Entries ending in '/' name a directory; others name one file. */
export function matchesPaths(path: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => (pattern.endsWith('/') ? path.startsWith(pattern) : path === pattern));
}
