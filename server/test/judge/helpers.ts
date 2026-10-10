import type { EventPayload, SessionEvent } from '@lp/shared';
import { loadFixtureGraderInput } from '../../src/grader/judge/fixtureInput';

export { loadFixtureGraderInput };

/** An event with the base fields filled in. */
export function ev(seq: number, tMs: number, payload: EventPayload): SessionEvent {
  return { v: 1, seq, t: tMs, at: '2026-10-10T09:00:00.000Z', ...payload } as SessionEvent;
}

/** A grader reply that passes parseGraderReport against the strong fixture (seqs 1-24). Mutate a deep copy per test. */
export function validReply(): {
  dimensions: { dimension: string; score: number; evidence: { seq: number; note: string }[]; comment: string }[];
  hardFlags: { kind: string; seq?: number; detail: string }[];
  moments: { seq: number; kind: string; text: string }[];
  summary: string;
} {
  const dim = (dimension: string, score: number, seq: number) => ({
    dimension,
    score,
    evidence: [{ seq, note: `note for ${dimension}` }],
    comment: `comment for ${dimension}`,
  });
  return {
    dimensions: [
      dim('approach', 4, 7),
      dim('ai-control', 3, 13),
      dim('verification', 3, 18),
      dim('communication', 3, 12),
      dim('code-quality', 4, 20),
    ],
    hardFlags: [],
    moments: [
      { seq: 15, kind: 'strength', text: 'Spotted the inverted guard.' },
      { seq: 19, kind: 'improve', text: 'Run the hidden-style edge cases earlier.' },
    ],
    summary: 'Solid session. Keep reading AI code before applying it.',
  };
}
