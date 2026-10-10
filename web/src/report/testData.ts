// Test-only helpers: the Wave 0 session fixtures, typed.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SessionEvent, SessionSummary } from '@lp/shared';
import strongSummary from '../../../fixtures/sessions/strong/summary.json';
import weakSummary from '../../../fixtures/sessions/weak/summary.json';

function loadEvents(name: 'strong' | 'weak'): SessionEvent[] {
  const file = resolve(import.meta.dirname, `../../../fixtures/sessions/${name}/events.jsonl`);
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as SessionEvent);
}

export const strong = { summary: strongSummary as unknown as SessionSummary, events: loadEvents('strong') };
export const weak = { summary: weakSummary as unknown as SessionSummary, events: loadEvents('weak') };

/** A copy of the strong summary with a new id and any fields overridden. */
export function makeSummary(sessionId: string, overrides: Partial<SessionSummary> = {}): SessionSummary {
  return { ...structuredClone(strong.summary), sessionId, ...overrides };
}
