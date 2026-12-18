import type { CardMode, CardSubjectId, CardTopicId, SessionSummary } from '@lp/shared';
import type { TimedScope } from '../cards/timed';

export const homeHash = '#/';
export const historyHash = '#/history';
export const cardsHash = '#/cards';
export const notesHash = '#/notes';
export const noteHash = (noteId: string) => `#/notes/${encodeURIComponent(noteId)}`;
/** What a round practises: one topic, one whole subject, the whole deck, or the cards last answered wrong. */
export type CardScope = CardTopicId | CardSubjectId | 'all' | 'missed';
export const cardsRoundHash = (mode: CardMode, scope: CardScope) => `#/cards/${mode}/${scope}`;
export const cardsTimedHash = (scope: TimedScope) => `#/cards/timed/${scope}`;
export const sessionHash = (sessionId: string) => `#/session/${encodeURIComponent(sessionId)}`;
export const reportHash = (sessionId: string) => `#/report/${encodeURIComponent(sessionId)}`;

/** `replace` swaps the history entry, so Back does not bounce through a redirect. */
export function navigate(hash: string, options: { replace?: boolean } = {}): void {
  if (options.replace) window.location.replace(hash);
  else window.location.hash = hash;
}

/** Active sessions reopen in the workspace; ended ones open their report. */
export function openSessionHash(sessions: SessionSummary[], sessionId: string): string {
  const session = sessions.find((s) => s.sessionId === sessionId);
  return session?.status === 'active' ? sessionHash(sessionId) : reportHash(sessionId);
}
