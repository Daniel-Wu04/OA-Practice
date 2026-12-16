import type { FlawOutcome, FlawOutcomeRecord, RevealedFlaw } from '@lp/shared';
import { cx } from './cx';
import styles from './ReportPage.module.css';

const FLAW_CLASS: Record<FlawOutcome, string | undefined> = {
  caught: styles.flawCaught,
  avoided: styles.flawAvoided,
  shipped: styles.flawShipped,
};

/** The outcome chip's colour; the outcome word is always in the chip. */
const FLAW_CHIP: Record<FlawOutcome, string> = {
  caught: 'chip-success',
  avoided: 'chip-accent',
  shipped: 'chip-danger',
};

/** One card per planted bug, with the line as it should be, the line the AI wrote, and why it matters. */
function FlawCard({ flaw, number }: { flaw: RevealedFlaw; number: number }) {
  return (
    <li className={cx(styles.flawCard, FLAW_CLASS[flaw.outcome])} data-outcome={flaw.outcome}>
      <div className={styles.flawCardHead}>
        <h3 className={styles.flawCardTitle}>Planted bug {number}</h3>
        <span className={cx('chip', FLAW_CHIP[flaw.outcome], styles.flawBadge)}>{flaw.outcome}</span>
        {flaw.appliedAtSeq !== undefined && (
          <span className={styles.muted}>applied at event #{flaw.appliedAtSeq}</span>
        )}
      </div>
      <div className={styles.diffView}>
        <div className={cx(styles.diffLine, styles.diffRemoved)} data-kind="removed">
          <span className={styles.diffLabel}>Should be</span>
          <code className={styles.diffCode}>{`− ${flaw.originalLine}`}</code>
        </div>
        <div className={cx(styles.diffLine, styles.diffAdded)} data-kind="added">
          <span className={styles.diffLabel}>AI wrote</span>
          <code className={styles.diffCode}>{`+ ${flaw.mutatedLine}`}</code>
        </div>
      </div>
      <p className={styles.flawExplanation}>{flaw.explanation}</p>
    </li>
  );
}

/** The plain outcome list, used when the server sent no `revealedFlaws`. */
function OutcomeList({ outcomes }: { outcomes: FlawOutcomeRecord[] }) {
  return (
    <ul className={styles.flawList}>
      {outcomes.map((flaw, i) => (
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
  );
}

export function PlantedBugs({
  revealedFlaws,
  flawOutcomes,
}: {
  revealedFlaws: RevealedFlaw[] | undefined;
  flawOutcomes: FlawOutcomeRecord[];
}) {
  if (revealedFlaws) {
    return (
      <ul className={styles.flawCards}>
        {revealedFlaws.map((flaw, i) => (
          <FlawCard key={flaw.flawId} flaw={flaw} number={i + 1} />
        ))}
      </ul>
    );
  }
  return <OutcomeList outcomes={flawOutcomes} />;
}
