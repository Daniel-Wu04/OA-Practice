import { useEffect, useId, useRef, useState } from 'react';
import type { StartDialogProps } from '../contracts';
import { cx } from './cx';
import styles from './StartDialog.module.css';

type Mode = 'practice' | 'test';

const MODES: { value: Mode; label: string; hint: string }[] = [
  {
    value: 'practice',
    label: 'Practice',
    hint: "The timer won't stop you; hints and a coach on request, recorded and shown to the grader.",
  },
  { value: 'test', label: 'Test', hint: 'Hard time limit; no help until you submit.' },
];

/** The Start dialog for a practice scenario (D46, D57): Practice (pre-selected) or Test, the unreliable junior toggle, the time limit. */
export function StartDialog({ scenario, starting, error, onStart, onCancel }: StartDialogProps) {
  const [mode, setMode] = useState<Mode>('practice');
  const [unreliable, setUnreliable] = useState(true);
  const titleId = useId();
  const groupId = useId();
  const selectedRadio = useRef<HTMLInputElement | null>(null);

  // On open the selected radio (Practice) takes focus.
  useEffect(() => {
    selectedRadio.current?.focus();
  }, []);

  // Escape is Cancel, so it is off while a start is in flight, like the Cancel button.
  useEffect(() => {
    if (starting) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [starting, onCancel]);

  return (
    <div className={styles.overlay}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId} className={styles.title}>
          Start {scenario.title}
        </h2>
        <p className={styles.limit}>Time limit: {scenario.timeLimitMinutes} min</p>
        <fieldset className={styles.modes}>
          <legend>Mode</legend>
          {MODES.map((option) => {
            const hintId = `${groupId}-${option.value}-hint`;
            return (
              <div key={option.value} className={cx(styles.option, mode === option.value && styles.selected)}>
                <label className={styles.choice}>
                  <input
                    ref={option.value === mode ? selectedRadio : undefined}
                    type="radio"
                    name={`${groupId}-mode`}
                    value={option.value}
                    checked={mode === option.value}
                    aria-describedby={hintId}
                    onChange={() => setMode(option.value)}
                  />
                  {option.label}
                </label>
                <p id={hintId} className={styles.hint}>
                  {option.hint}
                </p>
              </div>
            );
          })}
        </fieldset>
        <label className={`${styles.choice} ${styles.toggle}`}>
          <input type="checkbox" checked={unreliable} onChange={(e) => setUnreliable(e.target.checked)} />
          Unreliable junior (plants subtle bugs in some answers)
        </label>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={starting}
            onClick={() => onStart({ mode, unreliable })}
          >
            Start
          </button>
          <button type="button" className="btn btn-quiet" disabled={starting} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
