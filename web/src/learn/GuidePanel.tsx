import { useId, useState } from 'react';
import type { LearnStateResponse, OpenHintRequest, PlaybookStep, ScenarioBugView } from '@lp/shared';
import { errorMessage } from '../api';
import { HINT_LEVEL_LABELS, SCENARIO_HINT_BUTTONS, bugLabel, nextHintLevel } from './labels';
import styles from './GuidePanel.module.css';

const STATUS_LABELS: Record<NonNullable<ScenarioBugView['status']>, string> = {
  open: 'Open',
  fixed: 'Fixed ✓',
  'checked-at-submit': 'Checked when you submit',
};

/** The status chip's colour; the status words are always in the chip. */
const STATUS_CHIPS: Record<NonNullable<ScenarioBugView['status']>, string> = {
  open: 'chip-accent',
  fixed: 'chip-success',
  'checked-at-submit': '',
};

/**
 * The playbook as a checklist, in order: done steps ticked and muted. Shared by the Guide and the report's debrief.
 * `compact` (the Guide) is one line per step; the detail moves to the row's hover `title`.
 */
export function PlaybookChecklist({ steps, compact = false }: { steps: PlaybookStep[]; compact?: boolean }) {
  return (
    <ol className={compact ? `${styles.steps} ${styles.stepsCompact}` : styles.steps} aria-label="Playbook">
      {steps.map((step) => (
        <li
          key={step.id}
          className={step.done ? `${styles.step} ${styles.stepDone}` : styles.step}
          data-done={step.done}
          title={compact ? step.detail : undefined}
        >
          <span className={styles.mark} role="img" aria-label={step.done ? 'Done' : 'Not done'}>
            {step.done ? '✓' : '○'}
          </span>
          <span className={styles.stepBody}>
            <strong className={styles.stepTitle}>{step.title}</strong>
            {!compact && <span className={styles.stepDetail}>{step.detail}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function BugItem({
  bug,
  pending,
  error,
  onOpen,
}: {
  bug: ScenarioBugView;
  pending: boolean;
  error: string | undefined;
  onOpen: () => void;
}) {
  const next = nextHintLevel(bug.hints);
  return (
    <li className={styles.bug} data-status={bug.status}>
      <div className={styles.bugHead}>
        <strong>{bugLabel(bug)}</strong>
        {bug.status !== undefined && (
          <span className={`chip ${STATUS_CHIPS[bug.status]}`}>{STATUS_LABELS[bug.status]}</span>
        )}
      </div>
      {bug.hints.length > 0 && (
        <ol className={styles.hints} aria-label={`Hints for bug ${bug.number}`}>
          {bug.hints.map((hint) => (
            <li key={hint.level} className={styles.hint}>
              <span className={styles.hintLevel}>{HINT_LEVEL_LABELS[hint.level]}</span>
              <span className={styles.hintText}>{hint.text}</span>
            </li>
          ))}
        </ol>
      )}
      {next !== null && (
        <button type="button" className={`btn btn-sm ${styles.hintButton}`} disabled={pending} onClick={onOpen}>
          {SCENARIO_HINT_BUTTONS[next]}
        </button>
      )}
      {error !== undefined && (
        <p className={styles.hintError} role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

export interface ScenarioBugListProps {
  bugs: ScenarioBugView[];
  /** Opens the next level for a scenario bug; rejects with the server's message on failure. */
  onOpenHint: (body: OpenHintRequest) => Promise<unknown>;
}

/** The scenario's bugs with their hint ladders, shared by the Learn Guide and the Practice Hints tab. */
export function ScenarioBugList({ bugs, onOpenHint }: ScenarioBugListProps) {
  const [pendingBugId, setPendingBugId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function openHint(bugId: string) {
    if (pendingBugId !== null) return;
    setPendingBugId(bugId);
    setErrors(({ [bugId]: _cleared, ...rest }) => rest);
    try {
      await onOpenHint({ target: 'scenario', bugId });
    } catch (failure) {
      setErrors((current) => ({ ...current, [bugId]: errorMessage(failure) }));
    } finally {
      setPendingBugId(null);
    }
  }

  return (
    <ul className={styles.bugs}>
      {bugs.map((bug) => (
        <BugItem
          key={bug.bugId}
          bug={bug}
          pending={pendingBugId === bug.bugId}
          error={errors[bug.bugId]}
          onOpen={() => void openHint(bug.bugId)}
        />
      ))}
    </ul>
  );
}

export interface GuidePanelProps {
  /** Null until the first load succeeds. */
  state: LearnStateResponse | null;
  /** Set when the latest refresh failed; `state` keeps the last good copy. */
  refreshError: string | null;
  /** Opens the next level for a scenario bug; rejects with the server's message on failure. */
  onOpenHint: (body: OpenHintRequest) => Promise<unknown>;
  /** Switches to the Coach tab. */
  onAskCoach: () => void;
}

/** The Learn mode Guide tab: the scenario's bugs and their hint ladders first, then the playbook. */
export function GuidePanel({ state, refreshError, onOpenHint, onAskCoach }: GuidePanelProps) {
  const playbookId = useId();
  const bugsId = useId();

  const done = state?.playbook.filter((step) => step.done).length ?? 0;

  return (
    <div className={styles.panel}>
      {refreshError !== null && (
        <p className={styles.refreshError} role="status">
          Couldn&apos;t refresh the guide
        </p>
      )}
      {state === null ? (
        refreshError === null && (
          <p className={styles.muted} role="status">
            Loading the guide…
          </p>
        )
      ) : (
        <>
          {state.scenarioBugs.length > 0 && (
            <section aria-labelledby={bugsId}>
              <h3 id={bugsId} className={styles.heading}>
                Bugs to find
              </h3>
              <ScenarioBugList bugs={state.scenarioBugs} onOpenHint={onOpenHint} />
            </section>
          )}

          <section aria-labelledby={playbookId}>
            <h3 id={playbookId} className={styles.heading}>
              {`Playbook ${done} / ${state.playbook.length}`}
            </h3>
            <PlaybookChecklist steps={state.playbook} compact />
          </section>
        </>
      )}

      <p className={styles.footer}>
        Stuck? Ask the coach — it sees your code and the hints you&apos;ve opened.{' '}
        <button type="button" className={styles.link} onClick={onAskCoach}>
          Open the Coach tab
        </button>
      </p>
    </div>
  );
}
