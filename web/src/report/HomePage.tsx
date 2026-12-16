import { useEffect, useId, useState } from 'react';
import type { ProfileId, ScenarioListItem, SessionSummary } from '@lp/shared';
import type { HomePageProps } from '../contracts';
import { cx } from './cx';
import { formatDateTime, formatOutcome } from './format';
import { STATUS_LABELS } from './labels';
import { Roadmap } from './Roadmap';
import { StartDialog } from './StartDialog';
import styles from './HomePage.module.css';

const PROFILE_LABELS: Record<ProfileId, string> = {
  'amazon-oa': 'Amazon OA',
  meta: 'Meta',
};

/** Tracks in display order: Amazon OA, then Meta. */
const TRACKS = Object.keys(PROFILE_LABELS) as ProfileId[];

const RECENT_LIMIT = 5;
/** The status STATUS_LABELS shows as "In progress". */
const IN_PROGRESS: SessionSummary['status'] = 'active';
const SCENARIOS_NOTE =
  "Practice: the timer won't stop you, and hints and a coach are there on request (recorded, shown to the grader). Test: hard time limit, no help until you submit.";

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
        <h4 className={styles.cardTitle}>{scenario.title}</h4>
        <span className="chip">{PROFILE_LABELS[scenario.profile]}</span>
      </div>
      <p className={styles.summary}>{scenario.summary}</p>
      <div className={styles.cardFoot}>
        <span className={styles.meta}>{scenario.timeLimitMinutes} min</span>
        {scenario.valid ? (
          <button
            type="button"
            className="btn btn-primary"
            aria-label={`Start ${scenario.title}`}
            disabled={starting}
            onClick={onStart}
          >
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
        <span className={cx(styles.outcome, !session.outcome && styles.noOutcome)}>{formatOutcome(session.outcome)}</span>
      </button>
    </li>
  );
}

export function HomePage({
  scenarios,
  sessions,
  roadmap,
  starting,
  startError,
  onStart,
  onOpenSession,
}: HomePageProps) {
  const [startingId, setStartingId] = useState<string | null>(null);
  // The error the user has already seen and moved past (by closing a Start dialog, or opening one); it must not show again.
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const scenariosId = useId();
  const recentId = useId();
  const recent = sessions.slice(0, RECENT_LIMIT);
  // Sessions arrive newest first, so the first in-progress one is the most recent.
  const inProgress = sessions.find((session) => session.status === IN_PROGRESS);
  const practice = scenarios.filter((scenario) => scenario.kind !== 'learning');
  const tracks = TRACKS.map((profile) => ({
    profile,
    scenarios: practice.filter((scenario) => scenario.profile === profile),
  })).filter((track) => track.scenarios.length > 0);
  const dialogScenario = scenarios.find((scenario) => scenario.id === startingId);

  // A new start is a new attempt: if it fails with the same message, that message shows again.
  useEffect(() => {
    if (starting) setDismissedError(null);
  }, [starting]);

  // Shown inside the Start dialog while it is open, otherwise as a page-level alert (a failed Learn start).
  const visibleError = startError !== null && startError !== dismissedError ? startError : null;

  function openDialog(scenarioId: string) {
    if (startError !== null) setDismissedError(startError);
    setStartingId(scenarioId);
  }

  function closeDialog() {
    if (startError !== null) setDismissedError(startError);
    setStartingId(null);
  }

  return (
    <div className={styles.page}>
      {/* While the Start dialog is open the error shows inside it (D57); this is a failed Learn start. */}
      {visibleError !== null && !dialogScenario && (
        <p role="alert" className="route-error">
          {visibleError}
        </p>
      )}
      {inProgress && (
        <div className={styles.continue}>
          <p className={styles.continueText}>{`Continue: ${inProgress.scenarioTitle}`}</p>
          <button
            type="button"
            className="btn btn-primary"
            aria-label={`Continue ${inProgress.scenarioTitle}`}
            onClick={() => onOpenSession(inProgress.sessionId)}
          >
            Continue
          </button>
        </div>
      )}
      <Roadmap topics={roadmap} starting={starting} onLearn={(id) => onStart(id, { mode: 'learn' })} />

      <section aria-labelledby={scenariosId}>
        <h2 id={scenariosId}>Practice &amp; Test</h2>
        <p className={styles.sectionNote}>{SCENARIOS_NOTE}</p>
        {tracks.length === 0 ? (
          <p className={styles.empty}>No scenarios found.</p>
        ) : (
          tracks.map((track) => (
            <div key={track.profile}>
              <h3 className={styles.trackTitle}>{PROFILE_LABELS[track.profile]}</h3>
              <ul className={styles.cards}>
                {track.scenarios.map((scenario) => (
                  <ScenarioCard
                    key={scenario.id}
                    scenario={scenario}
                    starting={starting}
                    onStart={() => openDialog(scenario.id)}
                  />
                ))}
              </ul>
            </div>
          ))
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

      {dialogScenario && (
        <StartDialog
          scenario={dialogScenario}
          starting={starting}
          error={visibleError}
          onStart={(settings) => onStart(dialogScenario.id, settings)}
          onCancel={closeDialog}
        />
      )}
    </div>
  );
}
