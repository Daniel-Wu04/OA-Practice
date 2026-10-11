import { useId } from 'react';
import type { AnswerKey as AnswerKeyData, RevealedFlaw } from '@lp/shared';
import type { ReportPageProps } from '../contracts';
import { AnswerKey } from './AnswerKey';
import { ExplainCheck } from './ExplainCheck';
import { GraderSection } from './GraderSection';
import { MetricsTable } from './MetricsTable';
import { PlantedBugs } from './PlantedBugs';
import { formatDateTime, formatOutcome } from './format';
import { END_REASON_LABELS } from './labels';
import styles from './ReportPage.module.css';

/** `ReportPageProps` plus the post-session reveal; both are absent until the session has ended. */
type ReportPageViewProps = ReportPageProps & {
  revealedFlaws?: RevealedFlaw[];
  answerKey?: AnswerKeyData;
};

export function ReportPage({
  summary,
  explainBlocks,
  explainAnswers,
  onSubmitExplain,
  events,
  grading,
  onGrade,
  revealedFlaws,
  answerKey,
}: ReportPageViewProps) {
  const flawsId = useId();
  const answerKeyId = useId();
  const explainId = useId();
  const metricsId = useId();
  const graderId = useId();
  const flawOutcomes = summary.flawOutcomes ?? [];
  const showFlaws = (revealedFlaws ?? flawOutcomes).length > 0;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{summary.scenarioTitle}</h1>
        <p className={styles.muted}>
          {formatDateTime(summary.startedAt)} · {summary.endReason ? END_REASON_LABELS[summary.endReason] : 'In progress'}
        </p>
        <p className={styles.headline}>{summary.outcome ? formatOutcome(summary.outcome) : 'Outcome not available'}</p>
      </header>

      {showFlaws && (
        <section aria-labelledby={flawsId}>
          <h2 id={flawsId}>Planted bugs</h2>
          <PlantedBugs revealedFlaws={revealedFlaws} flawOutcomes={flawOutcomes} />
        </section>
      )}

      {answerKey && (
        <section aria-labelledby={answerKeyId}>
          <h2 id={answerKeyId}>Answer key</h2>
          <AnswerKey answerKey={answerKey} />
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
