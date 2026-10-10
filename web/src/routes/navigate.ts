import type { SessionSummary } from '@lp/shared';

export const homeHash = '#/';
export const historyHash = '#/history';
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
