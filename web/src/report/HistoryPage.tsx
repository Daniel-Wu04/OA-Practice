import { useId } from 'react';
import type { SessionSummary } from '@lp/shared';
import type { HistoryPageProps } from '../contracts';
import { Sparkline } from './Sparkline';
import { formatDateTime, formatDuration, formatMetric, formatOutcome, formatPercent, outcomeRatio } from './format';
import styles from './HistoryPage.module.css';

interface Series {
  title: string;
  /** Oldest → newest, sessions without a value skipped. */
  values: number[];
  min: number;
  max: number;
  format: (value: number) => string;
}

/** `sessions` arrive newest first; a trend reads oldest → newest. */
function buildSeries(
  sessions: SessionSummary[],
  pick: (session: SessionSummary) => number | null | undefined,
): number[] {
  return [...sessions]
    .reverse()
    .map(pick)
    .filter((value): value is number => typeof value === 'number');
}

function averageScore(session: SessionSummary): number | null {
  const dimensions = session.report?.dimensions;
  if (!dimensions || dimensions.length === 0) return null;
  return dimensions.reduce((sum, d) => sum + d.score, 0) / dimensions.length;
}

const EMPTY = '—';

/** A table cell's text, with the "nothing yet" dash drawn faint. */
function cell(text: string) {
  return text === EMPTY ? <span className={styles.none}>{EMPTY}</span> : text;
}

function SparklineCard({ series }: { series: Series }) {
  const latest = series.values[series.values.length - 1];
  const latestText = latest === undefined ? null : series.format(latest);
  return (
    <figure className={styles.trend}>
      <figcaption className={styles.trendHead}>
        <span>{series.title}</span>
        <strong className={styles.latest}>{latestText ?? '—'}</strong>
      </figcaption>
      {latestText === null ? (
        <p className={styles.muted}>No data yet</p>
      ) : (
        <Sparkline
          values={series.values}
          min={series.min}
          max={series.max}
          label={`${series.title}, oldest to newest, latest ${latestText}`}
        />
      )}
    </figure>
  );
}

export function HistoryPage({ sessions, onOpenSession }: HistoryPageProps) {
  const trendsId = useId();
  const tableId = useId();

  if (sessions.length === 0) {
    return (
      <div className={styles.page}>
        <h1>History</h1>
        <p className={styles.muted}>No sessions yet. Finish a practice session to see your trends here.</p>
      </div>
    );
  }

  const orientation = buildSeries(sessions, (s) => s.metrics?.orientationS);
  const series: Series[] = [
    {
      title: 'Outcome',
      values: buildSeries(sessions, (s) => outcomeRatio(s.outcome)),
      min: 0,
      max: 1,
      format: formatPercent,
    },
    {
      title: 'Orientation time',
      values: orientation,
      min: 0,
      max: Math.max(1, ...orientation),
      format: formatDuration,
    },
    {
      title: 'Tests after apply',
      values: buildSeries(sessions, (s) => s.metrics?.testAfterApplyRate),
      min: 0,
      max: 1,
      format: formatPercent,
    },
  ];

  return (
    <div className={styles.page}>
      <h1>History</h1>

      <section aria-labelledby={trendsId}>
        <h2 id={trendsId}>Trends</h2>
        <div className={styles.trends}>
          {series.map((s) => (
            <SparklineCard key={s.title} series={s} />
          ))}
        </div>
      </section>

      <section aria-labelledby={tableId}>
        <h2 id={tableId}>Sessions</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Scenario</th>
              <th scope="col">Outcome</th>
              <th scope="col">Orientation</th>
              <th scope="col">Test after apply</th>
              <th scope="col">Max note gap</th>
              <th scope="col">Avg score</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((session) => {
              const avg = averageScore(session);
              return (
                // The button gives keyboard access; its click bubbles to the row, which opens the session.
                <tr key={session.sessionId} className={styles.row} onClick={() => onOpenSession(session.sessionId)}>
                  <td>
                    <button type="button" className={styles.rowButton}>
                      {formatDateTime(session.startedAt)}
                    </button>
                  </td>
                  <td>{session.scenarioTitle}</td>
                  <td>{cell(formatOutcome(session.outcome))}</td>
                  <td>{cell(formatMetric('orientationS', session.metrics?.orientationS))}</td>
                  <td>{cell(formatMetric('testAfterApplyRate', session.metrics?.testAfterApplyRate))}</td>
                  <td>{cell(formatMetric('maxNoteGapS', session.metrics?.maxNoteGapS))}</td>
                  <td>{cell(avg === null ? EMPTY : `${avg.toFixed(1)} / 4`)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
