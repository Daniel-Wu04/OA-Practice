import { useMemo } from 'react';
import { RUBRIC_DIMENSIONS } from '@lp/shared';
import type { DimensionResult, GraderReport, SessionEvent } from '@lp/shared';
import { formatTokenUsage } from '../ui/usage';
import { summarizeEvent } from './eventSummary';
import { formatDuration } from './format';
import { DIMENSION_LABELS, HARD_FLAG_LABELS } from './labels';
import styles from './ReportPage.module.css';

function EvidenceLine({ seq, note, event }: { seq: number; note: string; event: SessionEvent | undefined }) {
  // One text node, so "#15 6:40 Note: … — why it matters" reads as a single line.
  const where = event ? ` ${formatDuration(event.t / 1000)} ${summarizeEvent(event)}` : '';
  return <li className={styles.evidence}>{`#${seq}${where} — ${note}`}</li>;
}

function DimensionCard({ result, eventsBySeq }: { result: DimensionResult; eventsBySeq: Map<number, SessionEvent> }) {
  return (
    <article className={styles.dimensionCard}>
      <header className={styles.dimensionHead}>
        <h4>{DIMENSION_LABELS[result.dimension]}</h4>
        <span className={styles.score}>{result.score} / 4</span>
      </header>
      <p>{result.comment}</p>
      {result.evidence.length > 0 && (
        <ul className={styles.evidenceList} aria-label={`Evidence for ${DIMENSION_LABELS[result.dimension]}`}>
          {result.evidence.map((item, i) => (
            <EvidenceLine key={`${item.seq}-${i}`} seq={item.seq} note={item.note} event={eventsBySeq.get(item.seq)} />
          ))}
        </ul>
      )}
    </article>
  );
}

function byRubricOrder(a: DimensionResult, b: DimensionResult): number {
  return RUBRIC_DIMENSIONS.indexOf(a.dimension) - RUBRIC_DIMENSIONS.indexOf(b.dimension);
}

export function GraderSection({
  report,
  events,
  grading,
  onGrade,
  notGradedReason,
}: {
  report: GraderReport | undefined;
  events: SessionEvent[];
  grading: boolean;
  onGrade?: () => void;
  /** Why this session cannot be graded (Learn sessions, sessions left early); replaces the Grade button. */
  notGradedReason?: string;
}) {
  const eventsBySeq = useMemo(() => new Map(events.map((event) => [event.seq, event])), [events]);

  if (!report && notGradedReason) return <p className={styles.muted}>{notGradedReason}</p>;

  if (!report) {
    return (
      <div>
        <p>Not graded yet.</p>
        {onGrade ? (
          <>
            <button type="button" className="btn btn-primary" disabled={grading} onClick={onGrade}>
              {grading ? 'Grading…' : 'Grade this session'}
            </button>
            {grading && (
              <p role="status" className={styles.muted}>
                Grading… this can take a few minutes
              </p>
            )}
          </>
        ) : (
          <p className={styles.muted}>AI grading needs the API provider — see the README. Your metrics above are already computed.</p>
        )}
      </div>
    );
  }

  const strengths = report.moments.filter((m) => m.kind === 'strength');
  const improvements = report.moments.filter((m) => m.kind === 'improve');

  return (
    <div>
      {report.usage && (
        <p className={styles.muted}>{`Graded by ${report.model} · ${formatTokenUsage(report.usage)}`}</p>
      )}
      <div className={styles.dimensionGrid}>
        {[...report.dimensions].sort(byRubricOrder).map((result) => (
          <DimensionCard key={result.dimension} result={result} eventsBySeq={eventsBySeq} />
        ))}
      </div>

      <h3>Hard flags</h3>
      {report.hardFlags.length === 0 ? (
        <p className={styles.muted}>No hard flags.</p>
      ) : (
        <ul className={styles.hardFlags}>
          {report.hardFlags.map((flag, i) => (
            <li key={`${flag.kind}-${i}`} className={styles.hardFlag}>
              <strong>{HARD_FLAG_LABELS[flag.kind]}</strong>
              {flag.seq !== undefined && <span className={styles.muted}> #{flag.seq}</span>}
              <div>{flag.detail}</div>
            </li>
          ))}
        </ul>
      )}

      <h3>Moments</h3>
      {report.moments.length === 0 && <p className={styles.muted}>No moments recorded.</p>}
      {strengths.length > 0 && (
        <>
          <h4>Strengths</h4>
          <ul>
            {strengths.map((moment, i) => (
              <li key={`${moment.seq}-${i}`}>
                <span className={styles.muted}>#{moment.seq}</span> {moment.text}
              </li>
            ))}
          </ul>
        </>
      )}
      {improvements.length > 0 && (
        <>
          <h4>To improve</h4>
          <ul>
            {improvements.map((moment, i) => (
              <li key={`${moment.seq}-${i}`}>
                <span className={styles.muted}>#{moment.seq}</span> {moment.text}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Summary</h3>
      <p>{report.summary}</p>
    </div>
  );
}
