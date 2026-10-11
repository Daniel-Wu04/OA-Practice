import { useId } from 'react';
import type { PracticeHelpView, ScenarioBugView } from '@lp/shared';
import { HINT_LEVEL_LABELS, bugLabel } from '../learn/labels';
import { formatDuration } from './format';
import styles from './ReportPage.module.css';

function bugLine(bug: ScenarioBugView): string {
  const levels = bug.hints.map((hint) => HINT_LEVEL_LABELS[hint.level]).join(', ');
  return `${bugLabel(bug)} — ${levels === '' ? 'no hints' : levels}`;
}

/** The Practice report's "Help used" section (D44): the hint levels opened per bug, and the in-session coach questions. */
export function HelpUsed({ help }: { help: PracticeHelpView }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>Help used</h2>

      {help.scenarioBugs.length === 0 ? (
        <p className={styles.muted}>This scenario has no hints.</p>
      ) : (
        <ul className={styles.debriefBugs} aria-label="Hints used">
          {help.scenarioBugs.map((bug) => (
            <li key={bug.bugId} className={styles.debriefBug}>
              {bugLine(bug)}
            </li>
          ))}
        </ul>
      )}

      <h3 className={styles.debriefHeading}>{`Coach questions during the session (${help.coachQuestions.length})`}</h3>
      {help.coachQuestions.length === 0 ? (
        <p className={styles.muted}>No coach questions.</p>
      ) : (
        <ul className={styles.debriefBugs} aria-label="Coach questions">
          {help.coachQuestions.map((question) => (
            <li key={question.messageId} className={styles.debriefBug}>
              {`${formatDuration(question.t / 1000)} — ${question.text}`}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
