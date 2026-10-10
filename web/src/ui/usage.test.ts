import { describe, expect, it } from 'vitest';
import { formatTokens, formatTokenUsage } from './usage';

describe('formatTokens', () => {
  it('leaves counts under a thousand as they are', () => {
    expect(formatTokens(0)).toBe('0');
    expect(formatTokens(999)).toBe('999');
  });

  it('shows thousands with one decimal, dropping a trailing .0', () => {
    expect(formatTokens(1000)).toBe('1k');
    expect(formatTokens(1234)).toBe('1.2k');
    expect(formatTokens(2060)).toBe('2.1k');
    expect(formatTokens(12_000)).toBe('12k');
    expect(formatTokens(45_678)).toBe('45.7k');
  });
});

describe('formatTokenUsage', () => {
  it('reads "<in> in · <out> out tokens"', () => {
    expect(formatTokenUsage({ inputTokens: 1234, outputTokens: 56 })).toBe('1.2k in · 56 out tokens');
  });
});
