import { describe, expect, it } from 'vitest';
import { computeFlawOutcomes, computeMetrics, selectExplainBlocks } from '../../src/grader/metrics';
import { lines } from '../../src/grader/metrics/text';
import { loadFixture } from './fixtures';

const strong = loadFixture('strong');
const weak = loadFixture('weak');

describe.each([
  ['strong', strong],
  ['weak', weak],
] as const)('oracle: %s session', (_name, { input, expected }) => {
  it('matches every non-null exact metric', () => {
    const actual = computeMetrics(input);
    for (const [key, want] of Object.entries(expected.exact)) {
      const got = actual[key as keyof typeof actual];
      if (want === null) continue;
      if (typeof want === 'number') {
        expect(got, key).not.toBeNull();
        expect(Math.abs((got as number) - want), key).toBeLessThan(1e-9);
      } else {
        expect(got, key).toBe(want);
      }
    }
  });

  it('matches flaw outcomes', () => {
    expect(computeFlawOutcomes(input)).toEqual(expected.flawOutcomes);
  });

  it('selects the expected explain blocks, with code taken from the final file', () => {
    const blocks = selectExplainBlocks(input);
    expect(blocks.map(({ code: _code, ...rest }) => rest)).toEqual(expected.explainBlocks);
    for (const block of blocks) {
      const finalLines = lines(input.finalFiles[block.path] ?? '');
      expect(block.code).toBe(finalLines.slice(block.startLine - 1, block.endLine).join('\n'));
    }
  });

  it('does not mutate its input', () => {
    const before = JSON.stringify(input.events);
    computeMetrics(input);
    selectExplainBlocks(input);
    expect(JSON.stringify(input.events)).toBe(before);
  });
});

describe('oracle: directions', () => {
  const s = computeMetrics(strong.input);
  const w = computeMetrics(weak.input);

  it('weak first-prompt similarity exceeds strong', () => {
    expect(s.firstPromptTaskSimilarity).not.toBeNull();
    expect(w.firstPromptTaskSimilarity).not.toBeNull();
    expect(w.firstPromptTaskSimilarity!).toBeGreaterThan(s.firstPromptTaskSimilarity!);
  });

  it('weak diffSizeVsReference is finite and positive; strong is exactly 1', () => {
    expect(Number.isFinite(w.diffSizeVsReference)).toBe(true);
    expect(w.diffSizeVsReference!).toBeGreaterThan(0);
    expect(s.diffSizeVsReference).toBe(1);
  });
});
