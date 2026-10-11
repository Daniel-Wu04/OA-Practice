import type { AnswerKey, FlawOutcomeRecord, MetricsInput, RevealedFlaw, SessionSummary } from '@lp/shared';
import { makeUnifiedDiff } from '../grader/judge';
import { computeFlawOutcomes } from '../grader/metrics';
import { revealFlaws } from './flawExplain';

// Everything here reveals secrets: call it only for a session that is no longer active.

/**
 * The summary's flaw outcomes, one per flaw. A flaw the summary has no outcome for is computed from the
 * log by the metrics helper (avoided when no insert references it).
 */
function flawOutcomesFor(summary: SessionSummary, input: MetricsInput): FlawOutcomeRecord[] {
  const recorded = summary.flawOutcomes ?? [];
  const has = (flawId: string) => recorded.some((r) => r.flawId === flawId);
  if (input.flaws.every((flaw) => has(flaw.id))) return recorded;
  const computed = computeFlawOutcomes(input);
  return [...recorded, ...computed.filter((r) => !has(r.flawId))];
}

/** Every planted flaw with its outcome and a plain-language explanation. */
export function revealedFlawsFor(summary: SessionSummary, input: MetricsInput): RevealedFlaw[] {
  return revealFlaws(input.flaws, flawOutcomesFor(summary, input));
}

/** The scenario's notes.md and the starter → reference diff. */
export function answerKeyFor(notes: string, input: Pick<MetricsInput, 'starterFiles' | 'referenceFiles'>): AnswerKey {
  return { notes, referenceDiff: makeUnifiedDiff(input.starterFiles, input.referenceFiles) };
}
