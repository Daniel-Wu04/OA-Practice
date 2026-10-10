import type { TokenUsage } from '@lp/shared';

/** 950 → `950`, 1200 → `1.2k`, 12000 → `12k`. */
export function formatTokens(count: number): string {
  if (count < 1000) return String(count);
  return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
}

/** `1.2k in · 340 out tokens` */
export function formatTokenUsage(usage: TokenUsage): string {
  return `${formatTokens(usage.inputTokens)} in · ${formatTokens(usage.outputTokens)} out tokens`;
}
