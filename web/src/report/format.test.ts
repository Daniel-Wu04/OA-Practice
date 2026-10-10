import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatDuration,
  formatMetric,
  formatOutcome,
  formatPercent,
  metricStatus,
  outcomeRatio,
  truncate,
} from './format';
import { summarizeEvent } from './eventSummary';
import { strong, weak } from './testData';

describe('formatDuration', () => {
  it('formats m:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(375)).toBe('6:15');
    expect(formatDuration(3599)).toBe('59:59');
  });

  it('formats h:mm:ss from one hour', () => {
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('rounds to whole seconds and clamps negatives', () => {
    expect(formatDuration(59.6)).toBe('1:00');
    expect(formatDuration(-4)).toBe('0:00');
  });
});

describe('formatPercent', () => {
  it('formats a ratio as a whole percent', () => {
    expect(formatPercent(0.67)).toBe('67%');
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(0.5833333)).toBe('58%');
  });
});

describe('formatMetric', () => {
  it('formats seconds as durations', () => {
    expect(formatMetric('orientationS', 375)).toBe('6:15');
    expect(formatMetric('timeToFirstTestS', 95)).toBe('1:35');
    expect(formatMetric('maxNoteGapS', 1501)).toBe('25:01');
  });

  it('formats Share, Rate and Similarity as percents', () => {
    expect(formatMetric('manualEditShare', 0.5833333333333334)).toBe('58%');
    expect(formatMetric('testAfterApplyRate', 1)).toBe('100%');
    expect(formatMetric('firstPromptTaskSimilarity', 0.15)).toBe('15%');
  });

  it('formats diffSizeVsReference with two decimals and a times sign', () => {
    expect(formatMetric('diffSizeVsReference', 1)).toBe('1.00×');
    expect(formatMetric('diffSizeVsReference', 0.7)).toBe('0.70×');
  });

  it('formats booleans as Yes / No', () => {
    expect(formatMetric('planNoteBeforeFirstPrompt', true)).toBe('Yes');
    expect(formatMetric('planNoteBeforeFirstPrompt', false)).toBe('No');
  });

  it('formats null as an em dash and counts as plain numbers', () => {
    expect(formatMetric('orientationS', null)).toBe('—');
    expect(formatMetric('manualEditShare', null)).toBe('—');
    expect(formatMetric('testRunCount', 4)).toBe('4');
    expect(formatMetric('unverifiedStacks', 0)).toBe('0');
  });
});

describe('metricStatus', () => {
  it('checks a minimum target', () => {
    expect(metricStatus('orientationS', 375)).toBe('ok');
    expect(metricStatus('orientationS', 300)).toBe('ok');
    expect(metricStatus('orientationS', 40)).toBe('flag');
    expect(metricStatus('testAfterApplyRate', 0.6666)).toBe('flag');
    expect(metricStatus('testAfterApplyRate', 1)).toBe('ok');
  });

  it('checks a maximum target', () => {
    expect(metricStatus('maxNoteGapS', 140)).toBe('ok');
    expect(metricStatus('maxNoteGapS', 180)).toBe('ok');
    expect(metricStatus('maxNoteGapS', 1501)).toBe('flag');
    expect(metricStatus('unverifiedStacks', 0)).toBe('ok');
    expect(metricStatus('unverifiedStacks', 1)).toBe('flag');
  });

  it('is none without a target or without a value', () => {
    expect(metricStatus('noteCount', 6)).toBe('none');
    expect(metricStatus('orientationS', null)).toBe('none');
    expect(metricStatus('maxNoteGapS', null)).toBe('none');
  });
});

describe('outcome helpers', () => {
  it('formats both outcome kinds', () => {
    expect(formatOutcome({ kind: 'tests', passed: 7, total: 7 })).toBe('Tests 7/7');
    expect(formatOutcome({ kind: 'stages', cleared: 2, total: 3 })).toBe('Stages 2/3');
    expect(formatOutcome(undefined)).toBe('—');
  });

  it('turns an outcome into a ratio', () => {
    expect(outcomeRatio({ kind: 'tests', passed: 5, total: 7 })).toBeCloseTo(5 / 7);
    expect(outcomeRatio({ kind: 'stages', cleared: 1, total: 2 })).toBe(0.5);
    expect(outcomeRatio({ kind: 'tests', passed: 0, total: 0 })).toBeNull();
    expect(outcomeRatio(undefined)).toBeNull();
  });
});

describe('formatDateTime and truncate', () => {
  it('formats a valid ISO date and leaves an invalid one alone', () => {
    expect(formatDateTime('2026-10-10T09:00:00.000Z')).toMatch(/2026/);
    expect(formatDateTime('not a date')).toBe('not a date');
  });

  it('truncates on one line with an ellipsis, 80 characters at most', () => {
    expect(truncate('short text')).toBe('short text');
    expect(truncate('a\n  b')).toBe('a b');
    const long = truncate('x'.repeat(200));
    expect(long).toHaveLength(80);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('summarizeEvent', () => {
  const bySeq = (events: typeof strong.events, seq: number) => {
    const event = events.find((e) => e.seq === seq);
    if (!event) throw new Error(`no event ${seq}`);
    return event;
  };

  it('summarizes the event types the evidence points at', () => {
    expect(summarizeEvent(bySeq(strong.events, 16))).toBe('Applied block from a1 to src/app.js');
    expect(summarizeEvent(bySeq(strong.events, 10))).toBe('Edit: src/app.js +1 −1');
    expect(summarizeEvent(bySeq(strong.events, 11))).toBe('Test run: 2 failed · 2 passed');
    expect(summarizeEvent(bySeq(strong.events, 23))).toBe('Final test run: 0 failed · 7 passed');
    expect(summarizeEvent(bySeq(strong.events, 4))).toBe('Opened src/app.js');
    expect(summarizeEvent(bySeq(weak.events, 3))).toBe(
      'Prompt: Some tests in tests/ are failing. Fix the bugs in src/ so that all tests pass.',
    );
  });

  it('truncates long note text to 80 characters', () => {
    const summary = summarizeEvent(bySeq(strong.events, 15));
    expect(summary.startsWith('Note: Its guard is inverted')).toBe(true);
    expect(summary.length).toBeLessThanOrEqual('Note: '.length + 80);
    expect(summary.endsWith('…')).toBe(true);
  });
});
