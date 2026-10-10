import { useId } from 'react';
import type { FlawOutcome } from '@lp/shared';
import type { ReportPageProps } from '../contracts';
import { ExplainCheck } from './ExplainCheck';
import { GraderSection } from './GraderSection';
import { MetricsTable } from './MetricsTable';
import { cx } from './cx';
import { formatDateTime, formatOutcome } from './format';
import { END_REASON_LABELS } from './labels';
import styles from './ReportPage.module.css';

const FLAW_CLASS: Record<FlawOutcome, string | undefined> = {
  caught: styles.flawCaught,
  avoided: styles.flawAvoided,
  shipped: styles.flawShipped,
};

export function ReportPage({
  summary,
  explainBlocks,
  explainAnswers,
  onSubmitExplain,
  events,
  grading,
  onGrade,
}: ReportPageProps) {
  const flawsId = useId();
  const explainId = useId();
  const metricsId = useId();
  const graderId = useId();
  const flawOutcomes = summary.flawOutcomes ?? [];

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{summary.scenarioTitle}</h1>
        <p className={styles.muted}>
          {formatDateTime(summary.startedAt)} · {summary.endReason ? END_REASON_LABELS[summary.endReason] : 'In progress'}
        </p>
        <p className={styles.headline}>{summary.outcome ? formatOutcome(summary.outcome) : 'Outcome not available'}</p>
      </header>

      {flawOutcomes.length > 0 && (
        <section aria-labelledby={flawsId}>
          <h2 id={flawsId}>Planted bugs</h2>
          <ul className={styles.flawList}>
            {flawOutcomes.map((flaw, i) => (
              <li key={flaw.flawId} className={cx(styles.flaw, FLAW_CLASS[flaw.outcome])} data-outcome={flaw.outcome}>
                <strong>
                  Planted bug {i + 1}: {flaw.outcome}
                </strong>
                {flaw.appliedAtSeq !== undefined && (
                  <span className={styles.muted}> · applied at event #{flaw.appliedAtSeq}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby={explainId}>
        <h2 id={explainId}>Explain check</h2>
        <ExplainCheck blocks={explainBlocks} answers={explainAnswers} onSubmit={onSubmitExplain} />
      </section>

      <section aria-labelledby={metricsId}>
        <h2 id={metricsId}>Metrics</h2>
        {summary.metrics ? (
          <MetricsTable metrics={summary.metrics} />
        ) : (
          <p className={styles.muted}>Metrics are not available yet.</p>
        )}
      </section>

      <section aria-labelledby={graderId}>
        <h2 id={graderId}>Grader report</h2>
        <GraderSection report={summary.report} events={events} grading={grading} onGrade={onGrade} />
      </section>
    </div>
  );
}
