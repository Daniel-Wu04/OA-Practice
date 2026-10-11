import { useId } from 'react';
import type { ReportPageProps } from '../contracts';
import { AnswerKey } from './AnswerKey';
import { Debrief } from './Debrief';
import { ExplainCheck } from './ExplainCheck';
import { GraderSection } from './GraderSection';
import { HelpUsed } from './HelpUsed';
import { MetricsTable } from './MetricsTable';
import { PlantedBugs } from './PlantedBugs';
import { formatDateTime, formatOutcome } from './format';
import { END_REASON_LABELS } from './labels';
import styles from './ReportPage.module.css';

const LEARN_NOT_GRADED = "Learn sessions aren't graded — the debrief above is your feedback.";
const ABANDONED_NOT_GRADED = "You left this session early, so it isn't graded.";
const LEARN_HEADLINE = 'Learn session';
const ABANDONED_HEADLINE = 'Left early — no final run';
const NO_OUTCOME_HEADLINE = 'Outcome not available';

/** The big line under the title: the debrief carries a Learn session's result, so it gets a label instead of an outcome. */
function headlineFor(summary: ReportPageProps['summary'], isLearn: boolean): string {
  if (isLearn) return LEARN_HEADLINE;
  if (summary.outcome) return formatOutcome(summary.outcome);
  return summary.endReason === 'abandoned' ? ABANDONED_HEADLINE : NO_OUTCOME_HEADLINE;
}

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
  learn,
  practice,
}: ReportPageProps) {
  const debriefId = useId();
  const flawsId = useId();
  const answerKeyId = useId();
  const explainId = useId();
  const metricsId = useId();
  const graderId = useId();
  const flawOutcomes = summary.flawOutcomes ?? [];
  const showFlaws = (revealedFlaws ?? flawOutcomes).length > 0;
  // Learn sessions are never graded; a session left early has nothing to grade either.
  const notGradedReason = learn ? LEARN_NOT_GRADED : summary.endReason === 'abandoned' ? ABANDONED_NOT_GRADED : undefined;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{summary.scenarioTitle}</h1>
        <p className={styles.muted}>
          {formatDateTime(summary.startedAt)} · {summary.endReason ? END_REASON_LABELS[summary.endReason] : 'In progress'}
        </p>
        <p className={styles.headline}>{headlineFor(summary, learn !== undefined)}</p>
      </header>

      {learn && (
        <section aria-labelledby={debriefId}>
          <h2 id={debriefId}>Debrief</h2>
          <Debrief learn={learn} />
        </section>
      )}

      {practice && <HelpUsed help={practice} />}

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
        <GraderSection
          report={summary.report}
          events={events}
          grading={grading}
          onGrade={onGrade}
          notGradedReason={notGradedReason}
        />
      </section>
    </div>
  );
}
