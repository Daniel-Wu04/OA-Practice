import { describe, expect, it } from 'vitest';
import type { SessionEvent } from '@lp/shared';
import { summarizeEvent } from './eventSummary';

const base = { v: 1, seq: 5, t: 1000, at: '2026-10-10T09:00:01.000Z' } as const;

describe('summarizeEvent hint_open', () => {
  it('names the level and the scenario bug', () => {
    const event: SessionEvent = { ...base, type: 'hint_open', target: 'scenario', bugId: 'missing-guard', level: 2 };
    expect(summarizeEvent(event)).toBe('Opened hint 2 for bug missing-guard');
  });

  it('says the planted bug rather than its flaw id', () => {
    const event: SessionEvent = { ...base, type: 'hint_open', target: 'planted', bugId: 'f-1', level: 3 };
    expect(summarizeEvent(event)).toBe('Opened hint 3 for the planted bug');
  });
});
