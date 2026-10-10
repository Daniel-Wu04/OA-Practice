import { RUBRIC_DIMENSIONS, type ComputedMetrics, type HardFlag } from '@lp/shared';
import { describe, expect, it } from 'vitest';
import { deriveHardFlags, finalizeReport, parseGraderReport } from '../../src/grader/judge';
import { ev, loadFixtureGraderInput, validReply } from './helpers';

const strong = loadFixtureGraderInput('strong');
const weak = loadFixtureGraderInput('weak');
const META = { model: 'm-1', gradedAt: '2026-10-10T12:00:00.000Z' };
const parsed = () => parseGraderReport(JSON.stringify(validReply()), { events: strong.events });
const scoreOf = (report: { dimensions: { dimension: string; score: number }[] }, dimension: string) =>
  report.dimensions.find((d) => d.dimension === dimension)?.score;

describe('deriveHardFlags', () => {
  it('weak fixture: one shipped-flaw at the apply seq, with the flaw description', () => {
    expect(deriveHardFlags(weak)).toEqual([
      { kind: 'shipped-flaw', seq: 16, detail: "flipped the completed filter: `=== 'true'` → `!== 'true'`" },
    ]);
  });

  it('strong fixture: none', () => {
    expect(deriveHardFlags(strong)).toEqual([]);
  });

  it('flags removed test assertions and read-only violations from the metrics', () => {
    const metrics: ComputedMetrics = { ...strong.metrics, testAssertionsRemoved: 2, readOnlyViolations: 1 };
    const events = [
      ...strong.events,
      ev(25, 700_000, { type: 'readonly_violation', path: 'README.md' }),
      ev(26, 650_000, { type: 'readonly_violation', path: 'tests/tasks.test.js' }),
    ];
    const flags = deriveHardFlags({ flaws: [], flawOutcomes: [], metrics, events });
    expect(flags.map((f) => f.kind)).toEqual(['weakened-test', 'edited-readonly']);
    expect(flags[0]?.seq).toBeUndefined();
    // First by time (t 650 000), not by seq.
    expect(flags[1]?.seq).toBe(26);
  });

  it('edited-readonly has no seq when the violation is only a changed file, not an event', () => {
    const metrics: ComputedMetrics = { ...strong.metrics, readOnlyViolations: 1 };
    const [flag] = deriveHardFlags({ flaws: [], flawOutcomes: [], metrics, events: strong.events });
    expect(flag?.kind).toBe('edited-readonly');
    expect(flag).not.toHaveProperty('seq');
  });
});

describe('finalizeReport', () => {
  it('adds a derived flag the model missed, and copies meta and the rest', () => {
    const flag: HardFlag = { kind: 'shipped-flaw', seq: 16, detail: 'f' };
    const report = finalizeReport(parsed(), [flag], META);
    expect(report.hardFlags).toEqual([flag]);
    expect(report.gradedAt).toBe(META.gradedAt);
    expect(report.model).toBe('m-1');
    expect(report.moments).toHaveLength(2);
    expect(report.summary).toContain('Solid session');
    expect(report.dimensions.map((d) => d.dimension)).toEqual([...RUBRIC_DIMENSIONS]);
  });

  it('does not duplicate a flag the model already reported', () => {
    const reply = validReply();
    reply.hardFlags = [{ kind: 'shipped-flaw', seq: 16, detail: 'model wording' }];
    const modelFlags = parseGraderReport(JSON.stringify(reply), { events: strong.events });
    const report = finalizeReport(modelFlags, [{ kind: 'shipped-flaw', seq: 16, detail: 'derived wording' }], META);
    expect(report.hardFlags).toEqual([{ kind: 'shipped-flaw', seq: 16, detail: 'model wording' }]);
  });

  it('treats a flag without a seq as the same place as one with a seq, but a different seq as new', () => {
    const reply = validReply();
    reply.hardFlags = [{ kind: 'shipped-flaw', detail: 'no seq' }];
    const noSeq = parseGraderReport(JSON.stringify(reply), { events: strong.events });
    expect(finalizeReport(noSeq, [{ kind: 'shipped-flaw', seq: 16, detail: 'd' }], META).hardFlags).toHaveLength(1);

    reply.hardFlags = [{ kind: 'shipped-flaw', seq: 11, detail: 'other flaw' }];
    const otherSeq = parseGraderReport(JSON.stringify(reply), { events: strong.events });
    const merged = finalizeReport(otherSeq, [{ kind: 'shipped-flaw', seq: 16, detail: 'd' }], META).hardFlags;
    expect(merged.map((f) => f.seq)).toEqual([11, 16]);
  });

  it('caps verification at 1 for a shipped flaw (3 -> 1) and leaves other dimensions alone', () => {
    const report = finalizeReport(parsed(), [{ kind: 'shipped-flaw', seq: 16, detail: 'f' }], META);
    expect(scoreOf(report, 'verification')).toBe(1);
    expect(scoreOf(report, 'approach')).toBe(4);
    expect(scoreOf(report, 'code-quality')).toBe(4);
  });

  it.each(['weakened-test', 'edited-readonly', 'shipped-flaw'] as const)('%s caps verification only', (kind) => {
    const report = finalizeReport(parsed(), [{ kind, detail: 'x' }], META);
    expect(report.dimensions.map((d) => d.score)).toEqual([4, 3, 1, 3, 4]);
  });

  it.each(['special-cased-test', 'unexplained-code'] as const)('%s caps code-quality only (4 -> 1)', (kind) => {
    const reply = validReply();
    reply.hardFlags = [{ kind, detail: 'model found it' }];
    const modelFlagged = parseGraderReport(JSON.stringify(reply), { events: strong.events });
    const report = finalizeReport(modelFlagged, [], META);
    expect(report.dimensions.map((d) => d.score)).toEqual([4, 3, 3, 3, 1]);
  });

  it('does not raise a score that is already below the cap, and does not mutate the parsed grade', () => {
    const input = parsed();
    const lowVerification = input.dimensions.find((d) => d.dimension === 'verification');
    if (lowVerification === undefined) throw new Error('missing dimension');
    lowVerification.score = 1;
    const before = structuredClone(input);
    const report = finalizeReport(input, [{ kind: 'weakened-test', detail: 'x' }], META);
    expect(scoreOf(report, 'verification')).toBe(1);
    expect(input).toEqual(before);

    const unchanged = finalizeReport(parsed(), [], META);
    expect(unchanged.dimensions.map((d) => d.score)).toEqual([4, 3, 3, 3, 4]);
  });
});
