import { useId, useState } from 'react';
import type { ProfileId, ScenarioListItem, SessionSummary } from '@lp/shared';
import type { HomePageProps } from '../contracts';
import { cx } from './cx';
import { formatDateTime, formatOutcome } from './format';
import { STATUS_LABELS } from './labels';
import styles from './HomePage.module.css';

const PROFILE_LABELS: Record<ProfileId, string> = {
  'amazon-oa': 'Amazon OA',
  meta: 'Meta',
};

const RECENT_LIMIT = 5;

function ScenarioCard({
  scenario,
  starting,
  onStart,
}: {
  scenario: ScenarioListItem;
  starting: boolean;
  onStart: () => void;
}) {
  return (
    <li className={cx(styles.card, !scenario.valid && styles.invalid)} data-valid={scenario.valid}>
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>{scenario.title}</h3>
        <span className={styles.badge}>{PROFILE_LABELS[scenario.profile]}</span>
      </div>
      <p className={styles.summary}>{scenario.summary}</p>
      <div className={styles.cardFoot}>
        <span className={styles.meta}>{scenario.timeLimitMinutes} min</span>
        {scenario.valid ? (
          <button type="button" aria-label={`Start ${scenario.title}`} disabled={starting} onClick={onStart}>
            Start
          </button>
        ) : (
          <span className={styles.problem}>Unavailable: {scenario.problem ?? 'invalid scenario'}</span>
        )}
      </div>
    </li>
  );
}

function RecentSessionRow({ session, onOpen }: { session: SessionSummary; onOpen: () => void }) {
  return (
    <li>
      <button type="button" className={styles.sessionRow} onClick={onOpen}>
        {/* Spaces keep the button's accessible name readable ("Run 1 Oct 20 … Ended …"). */}
        <span className={styles.sessionTitle}>{session.scenarioTitle}</span>{' '}
        <span className={styles.meta}>{formatDateTime(session.startedAt)}</span>{' '}
        <span className={styles.meta}>{STATUS_LABELS[session.status]}</span>{' '}
        <span className={styles.outcome}>{formatOutcome(session.outcome)}</span>
      </button>
    </li>
  );
}

export function HomePage({ scenarios, sessions, starting, onStart, onOpenSession }: HomePageProps) {
  const [unreliable, setUnreliable] = useState(false);
  const scenariosId = useId();
  const recentId = useId();
  const recent = sessions.slice(0, RECENT_LIMIT);

  return (
    <div className={styles.page}>
      <section aria-labelledby={scenariosId}>
        <h2 id={scenariosId}>Scenarios</h2>
        <fieldset className={styles.options}>
          <legend>Session options</legend>
          <label className={styles.checkbox}>
            <input type="checkbox" checked={unreliable} onChange={(e) => setUnreliable(e.target.checked)} />
            Unreliable junior (plants subtle bugs in some answers)
          </label>
        </fieldset>
        {scenarios.length === 0 ? (
          <p className={styles.empty}>No scenarios found.</p>
        ) : (
          <ul className={styles.cards}>
            {scenarios.map((scenario) => (
              <ScenarioCard
                key={scenario.id}
                scenario={scenario}
                starting={starting}
                onStart={() => onStart(scenario.id, { unreliable })}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby={recentId}>
        <h2 id={recentId}>Recent sessions</h2>
        {recent.length === 0 ? (
          <p className={styles.empty}>No sessions yet. Start a scenario above to practice.</p>
        ) : (
          <ul className={styles.sessions}>
            {recent.map((session) => (
              <RecentSessionRow
                key={session.sessionId}
                session={session}
                onOpen={() => onOpenSession(session.sessionId)}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
