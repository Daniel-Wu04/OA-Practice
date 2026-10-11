import type { LearnStateResponse } from '@lp/shared';
import { PlaybookChecklist } from '../learn/GuidePanel';
import { bugLabel } from '../learn/labels';
import styles from './ReportPage.module.css';

const HINT_LEVELS = 3;

/** The Learn debrief (D36): which playbook steps were done, and which of the scenario's bugs got fixed. */
export function Debrief({ learn }: { learn: LearnStateResponse }) {
  const done = learn.playbook.filter((step) => step.done).length;
  return (
    <div>
      <h3 className={styles.debriefHeading}>{`Playbook ${done}/${learn.playbook.length}`}</h3>
      <PlaybookChecklist steps={learn.playbook} />

      {learn.scenarioBugs.length > 0 && (
        <>
          <h3 className={styles.debriefHeading}>Bugs</h3>
          <ul className={styles.debriefBugs}>
            {learn.scenarioBugs.map((bug) => (
              <li key={bug.bugId} className={styles.debriefBug} data-status={bug.status}>
                <strong>{bug.status === undefined ? bugLabel(bug) : `${bugLabel(bug)} — ${bug.status === 'fixed' ? 'Fixed ✓' : 'Not fixed'}`}</strong>
                <span className={styles.muted}>{`hints used: ${bug.hints.length} of ${HINT_LEVELS}`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
