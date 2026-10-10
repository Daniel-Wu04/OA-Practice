import { randomBytes } from 'node:crypto';

export const SESSION_ID_PATTERN = /^s-\d{8}-\d{6}-[0-9a-f]{4}$/;

export function isSessionId(id: unknown): id is string {
  return typeof id === 'string' && SESSION_ID_PATTERN.test(id);
}

/** `s-YYYYMMDD-HHMMSS-xxxx`: UTC time of `now` plus 4 random lowercase hex chars. */
export function makeSessionId(now: Date): string {
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  return `s-${stamp}-${randomBytes(2).toString('hex')}`;
}
