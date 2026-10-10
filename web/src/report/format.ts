import { METRIC_TARGETS } from '@lp/shared';
import type { ComputedMetrics, OutcomeScore } from '@lp/shared';

export type MetricKey = keyof ComputedMetrics;
export type MetricValue = number | boolean | null | undefined;
export type MetricStatus = 'ok' | 'flag' | 'none';

const EMPTY = '—';

/** Seconds → `m:ss`, or `h:mm:ss` from one hour up. Rounds to whole seconds; negatives show as 0:00. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return EMPTY;
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${ss}`;
  return `${m}:${ss}`;
}

/** A 0–1 ratio → `"67%"`. */
export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return EMPTY;
  return `${Math.round(ratio * 100)}%`;
}

const SECONDS_KEYS: ReadonlySet<MetricKey> = new Set<MetricKey>(['orientationS', 'timeToFirstTestS', 'maxNoteGapS']);

function isSecondsKey(key: MetricKey): boolean {
  return SECONDS_KEYS.has(key);
}

function isRatioKey(key: MetricKey): boolean {
  return key.endsWith('Share') || key.endsWith('Rate') || key.endsWith('Similarity');
}

export function formatMetric(key: MetricKey, value: MetricValue): string {
  if (value === null || value === undefined) return EMPTY;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (isSecondsKey(key)) return formatDuration(value);
  if (isRatioKey(key)) return formatPercent(value);
  if (key === 'diffSizeVsReference') return `${value.toFixed(2)}×`;
  return String(value);
}

/** `ok` / `flag` against METRIC_TARGETS; `none` when the metric has no target or no numeric value. */
export function metricStatus(key: MetricKey, value: MetricValue): MetricStatus {
  const target = METRIC_TARGETS[key];
  if (!target || typeof value !== 'number') return 'none';
  if (target.min !== undefined && value < target.min) return 'flag';
  if (target.max !== undefined && value > target.max) return 'flag';
  return 'ok';
}

/** `"Tests 7/7"` or `"Stages 2/3"`. */
export function formatOutcome(outcome: OutcomeScore | undefined): string {
  if (!outcome) return EMPTY;
  return outcome.kind === 'tests'
    ? `Tests ${outcome.passed}/${outcome.total}`
    : `Stages ${outcome.cleared}/${outcome.total}`;
}

/** Outcome as a 0–1 ratio, or null when there is none (or nothing to pass). */
export function outcomeRatio(outcome: OutcomeScore | undefined): number | null {
  if (!outcome) return null;
  const [done, total] = outcome.kind === 'tests' ? [outcome.passed, outcome.total] : [outcome.cleared, outcome.total];
  return total > 0 ? done / total : null;
}

/** Local date and time, e.g. `Oct 10, 2026, 9:00 AM`. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Cuts text to `max` characters (ellipsis included) on one line. */
export function truncate(text: string, max = 80): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= max) return oneLine;
  return `${oneLine.slice(0, max - 1).trimEnd()}…`;
}
