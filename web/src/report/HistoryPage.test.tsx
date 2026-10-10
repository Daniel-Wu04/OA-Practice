import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionSummary } from '@lp/shared';
import { HistoryPage } from './HistoryPage';
import { formatDateTime } from './format';
import { makeSummary, strong, weak } from './testData';

afterEach(cleanup);

/** Newest first: strong (9:00, newest) then weak (older). */
const newestFirst = (): SessionSummary[] => [
  { ...strong.summary, startedAt: '2026-10-12T09:00:00.000Z' },
  { ...weak.summary, startedAt: '2026-10-11T09:00:00.000Z' },
];

function renderHistory(sessions: SessionSummary[]) {
  const onOpenSession = vi.fn();
  render(<HistoryPage sessions={sessions} onOpenSession={onOpenSession} />);
  return { onOpenSession };
}

function dataRows(): HTMLElement[] {
  return within(screen.getByRole('table')).getAllByRole('row').slice(1);
}

describe('HistoryPage table', () => {
  it('lists sessions in the order given, with the metrics and the average score', () => {
    renderHistory(newestFirst());
    const [first, second] = dataRows() as [HTMLElement, HTMLElement];

    expect(first).toHaveTextContent(formatDateTime('2026-10-12T09:00:00.000Z'));
    expect(first).toHaveTextContent('Toy: tasks API');
    expect(first).toHaveTextContent('Tests 7/7');
    expect(within(first).getByText('6:15')).toBeInTheDocument(); // orientation
    expect(within(first).getByText('100%')).toBeInTheDocument(); // test after apply
    expect(within(first).getByText('2:20')).toBeInTheDocument(); // max note gap
    expect(within(first).getByText('3.6 / 4')).toBeInTheDocument(); // (4+3+4+3+4)/5

    expect(second).toHaveTextContent(formatDateTime('2026-10-11T09:00:00.000Z'));
    expect(second).toHaveTextContent('Tests 5/7');
    expect(within(second).getByText('0:40')).toBeInTheDocument();
    expect(within(second).getByText('67%')).toBeInTheDocument();
    expect(within(second).getByText('25:01')).toBeInTheDocument();
    expect(within(second).getByText('1.2 / 4')).toBeInTheDocument(); // (1+1+1+1+2)/5
  });

  it('shows dashes for an ungraded, metric-less session', () => {
    const live = makeSummary('s-live', { status: 'active', outcome: undefined, metrics: undefined, report: undefined });
    renderHistory([live]);
    const [row] = dataRows() as [HTMLElement];
    expect(within(row).getAllByText('—')).toHaveLength(5);
  });

  it('opens a session when its row is clicked', async () => {
    const { onOpenSession } = renderHistory(newestFirst());
    const [, second] = dataRows() as [HTMLElement, HTMLElement];
    await userEvent.click(within(second).getByText('Toy: tasks API'));
    expect(onOpenSession).toHaveBeenCalledExactlyOnceWith(weak.summary.sessionId);
  });

  it('opens a session once from the keyboard', async () => {
    const { onOpenSession } = renderHistory(newestFirst());
    const [first] = dataRows() as [HTMLElement];
    within(first).getByRole('button').focus();
    await userEvent.keyboard('{Enter}');
    expect(onOpenSession).toHaveBeenCalledExactlyOnceWith(strong.summary.sessionId);
  });
});

describe('HistoryPage sparklines', () => {
  function trend(title: string): HTMLElement {
    const figure = screen.getAllByRole('figure').find((f) => within(f).queryByText(title));
    if (!figure) throw new Error(`no trend titled ${title}`);
    return figure;
  }

  it('draws one SVG path per series, oldest to newest, with the latest value', () => {
    renderHistory(newestFirst());
    expect(screen.getAllByRole('img')).toHaveLength(3);

    for (const [title, latest] of [
      ['Outcome', '100%'],
      ['Orientation time', '6:15'],
      ['Tests after apply', '100%'],
    ] as const) {
      const figure = trend(title);
      expect(within(figure).getByText(latest)).toBeInTheDocument();
      const path = figure.querySelector('svg path');
      expect(path).not.toBeNull();
      // Two points: one move, one line.
      expect(path?.getAttribute('d')).toMatch(/^M[\d. ]+ L[\d. ]+$/);
    }
    expect(screen.getByRole('img', { name: 'Outcome, oldest to newest, latest 100%' })).toBeInTheDocument();
  });

  it('plots the oldest session first (left) and the newest last (right)', () => {
    renderHistory(newestFirst());
    const d = trend('Outcome').querySelector('svg path')?.getAttribute('d') ?? '';
    const [start, end] = d.split(' L');
    const [x0, y0] = start!.slice(1).split(' ').map(Number) as [number, number];
    const [x1, y1] = end!.split(' ').map(Number) as [number, number];
    expect(x0).toBeLessThan(x1!);
    // Outcome rose from 71% (weak, older) to 100% (strong, newer): y is smaller higher up.
    expect(y1).toBeLessThan(y0);
  });

  it('skips sessions with null values', () => {
    const noOrientation = makeSummary('s-mid', {
      startedAt: '2026-10-11T12:00:00.000Z',
      metrics: { ...strong.summary.metrics!, orientationS: null, testAfterApplyRate: null },
    });
    renderHistory([newestFirst()[0]!, noOrientation, newestFirst()[1]!]);

    // Outcome has all three points; orientation and test-after-apply only two.
    expect(trend('Outcome').querySelector('svg path')?.getAttribute('d')?.match(/L/g)).toHaveLength(2);
    expect(trend('Orientation time').querySelector('svg path')?.getAttribute('d')?.match(/L/g)).toHaveLength(1);
    expect(trend('Tests after apply').querySelector('svg path')?.getAttribute('d')?.match(/L/g)).toHaveLength(1);
  });

  it('draws a single point and says no data for an empty series', () => {
    const onlyOutcome = makeSummary('s-one', { metrics: undefined, report: undefined });
    renderHistory([onlyOutcome]);
    expect(trend('Outcome').querySelector('svg path')).not.toBeNull();
    expect(trend('Outcome').querySelector('svg circle')).not.toBeNull();
    expect(within(trend('Orientation time')).getByText('No data yet')).toBeInTheDocument();
    expect(trend('Orientation time').querySelector('svg')).toBeNull();
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });
});

describe('HistoryPage empty state', () => {
  it('shows a message and no table or charts when there are no sessions', () => {
    renderHistory([]);
    expect(screen.getByText(/No sessions yet/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
