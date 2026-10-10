import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/junior/flaws/index';

describe('createRng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('stays in [0, 1)', () => {
    for (const seed of [0, 1, 7, 123456, 2 ** 31, -5]) {
      const rng = createRng(seed);
      for (let i = 0; i < 1000; i++) {
        const v = rng();
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
      }
    }
  });

  it('gives different sequences for different seeds', () => {
    const a = createRng(1);
    const b = createRng(2);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).not.toEqual(seqB);
  });

  it('is not constant', () => {
    const rng = createRng(9);
    expect(new Set(Array.from({ length: 50 }, () => rng())).size).toBeGreaterThan(40);
  });
});
