import { useId, useState } from 'react';
import type { ProfileId, ScenarioListItem, SessionSummary } from '@lp/shared';
import type { HomePageProps } from '../contracts';
import { topicTitle } from '../learn/labels';
import { cx } from './cx';
import { formatDateTime, formatOutcome } from './format';
import { STATUS_LABELS } from './labels';
import styles from './HomePage.module.css';

const PROFILE_LABELS: Record<ProfileId, string> = {
  'amazon-oa': 'Amazon OA',
  meta: 'Meta',
};

const RECENT_LIMIT = 5;
const SCENARIOS_NOTE =
  "Practice: the timer won't stop you, and hints and a coach are there on request (recorded, shown to the grader). Test: hard time limit, no help until you submit.";

function ScenarioCard({
  scenario,
  starting,
  onStart,
}: {
  scenario: ScenarioListItem;
  starting: boolean;
  onStart: (mode: 'practice' | 'test') => void;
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
          <div className={styles.actions}>
            <button
              type="button"
              aria-label={`Practice ${scenario.title}`}
              disabled={starting}
              onClick={() => onStart('practice')}
            >
              Practice
            </button>
            <button type="button" aria-label={`Test ${scenario.title}`} disabled={starting} onClick={() => onStart('test')}>
              Test
            </button>
          </div>
        ) : (
          <span className={styles.problem}>Unavailable: {scenario.problem ?? 'invalid scenario'}</span>
        )}
      </div>
    </li>
  );
}

function LearnCard({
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
      </div>
      <p className={styles.summary}>{scenario.summary}</p>
      {scenario.topics && scenario.topics.length > 0 && (
        <ul className={styles.topics} aria-label="Topics">
          {scenario.topics.map((topic) => (
            <li key={topic} className={styles.topic}>
              {topicTitle(topic)}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.cardFoot}>
        {scenario.valid ? (
          <button type="button" aria-label={`Learn ${scenario.title}`} disabled={starting} onClick={onStart}>
            Learn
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
  const [unreliable, setUnreliable] = useState(true);
  const learnId = useId();
  const scenariosId = useId();
  const recentId = useId();
  const recent = sessions.slice(0, RECENT_LIMIT);
  const learning = scenarios.filter((scenario) => scenario.kind === 'learning');
  const practice = scenarios.filter((scenario) => scenario.kind !== 'learning');

  return (
    <div className={styles.page}>
      {learning.length > 0 && (
        <section aria-labelledby={learnId}>
          <h2 id={learnId}>Learn</h2>
          <p className={styles.sectionNote}>
            Guided sessions: a step-by-step playbook, hints and a coach beside you. No timer, no score.
          </p>
          <ul className={styles.cards}>
            {learning.map((scenario) => (
              <LearnCard
                key={scenario.id}
                scenario={scenario}
                starting={starting}
                onStart={() => onStart(scenario.id, { mode: 'learn' })}
              />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby={scenariosId}>
        <h2 id={scenariosId}>Scenarios</h2>
        <p className={styles.sectionNote}>{SCENARIOS_NOTE}</p>
        <fieldset className={styles.options}>
          <legend>Session options</legend>
          <label className={styles.checkbox}>
            <input type="checkbox" checked={unreliable} onChange={(e) => setUnreliable(e.target.checked)} />
            Unreliable junior (plants subtle bugs in some answers)
          </label>
        </fieldset>
        {practice.length === 0 ? (
          <p className={styles.empty}>No scenarios found.</p>
        ) : (
          <ul className={styles.cards}>
            {practice.map((scenario) => (
              <ScenarioCard
                key={scenario.id}
                scenario={scenario}
                starting={starting}
                onStart={(mode) => onStart(scenario.id, { mode, unreliable })}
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
