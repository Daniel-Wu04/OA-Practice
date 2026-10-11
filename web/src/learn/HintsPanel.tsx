import { useId } from 'react';
import type { LearnStateResponse, OpenHintRequest } from '@lp/shared';
import { ScenarioBugList } from './GuidePanel';
import styles from './GuidePanel.module.css';

export interface HintsPanelProps {
  /** Null until the first load succeeds. */
  state: LearnStateResponse | null;
  /** Set when the latest refresh failed; `state` keeps the last good copy. */
  refreshError: string | null;
  /** Opens the next level for a scenario bug; rejects with the server's message on failure. */
  onOpenHint: (body: OpenHintRequest) => Promise<unknown>;
  /** Switches to the Coach tab. */
  onAskCoach: () => void;
}

/** The Practice mode Hints tab (D42, D53): "Bug 1…N" with the opened levels and a button for the next. */
export function HintsPanel({ state, refreshError, onOpenHint, onAskCoach }: HintsPanelProps) {
  const bugsId = useId();

  return (
    <div className={styles.panel}>
      <p className={styles.muted}>Hints are recorded and shown to the grader. Using them won&apos;t lower your score.</p>
      {refreshError !== null && (
        <p className={styles.refreshError} role="status">
          Couldn&apos;t refresh the hints
        </p>
      )}
      {state === null ? (
        refreshError === null && (
          <p className={styles.muted} role="status">
            Loading the hints…
          </p>
        )
      ) : state.scenarioBugs.length === 0 ? (
        <p className={styles.muted}>This scenario has no hints.</p>
      ) : (
        <section aria-labelledby={bugsId}>
          <h3 id={bugsId} className={styles.heading}>
            Bugs to find
          </h3>
          <ScenarioBugList bugs={state.scenarioBugs} onOpenHint={onOpenHint} />
        </section>
      )}

      <p className={styles.footer}>
        <button type="button" className={styles.link} onClick={onAskCoach}>
          Ask the coach
        </button>
      </p>
    </div>
  );
}
