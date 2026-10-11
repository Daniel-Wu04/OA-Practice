import { useEffect, useRef, useState } from 'react';
import type { CodeBlock, HintView, PlantedBugView } from '@lp/shared';
import type { AiBlockRef } from '../contracts';
import { errorMessage } from '../api';
import { PLANTED_HINT_BUTTONS, nextHintLevel } from '../learn/labels';
import { cx } from '../report/cx';
import styles from './JuniorPanel.module.css';

/** What the Learn state knows about the planted bug in this block. */
export interface PlantedInfo {
  flawId: string;
  hints: HintView[];
  status: PlantedBugView['status'];
}

interface CodeCardProps {
  messageId: string;
  block: CodeBlock;
  showApply: boolean;
  onApply: (block: AiBlockRef) => void;
  onCopy: (block: AiBlockRef) => void;
  /** Learn mode only: this block carries a planted bug. */
  planted?: PlantedInfo;
  onOpenPlantedHint?: (flawId: string) => Promise<void>;
}

const COPIED_MS = 1500;
const HINT_LEVELS = [1, 2, 3] as const;
const WARNING_TEXT = '⚠ This answer contains a planted bug. Find it before you apply.';
const CAUGHT_TEXT = '✓ You caught the planted bug.';

/** The 1-based line the deepest opened hint points at, if any hint names one. */
function highlightedLine(hints: HintView[]): number | undefined {
  return hints.findLast((hint) => hint.line !== undefined)?.line;
}

function PlantedStrip({
  planted,
  onOpenHint,
}: {
  planted: PlantedInfo;
  onOpenHint?: (flawId: string) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const caught = planted.status === 'caught';
  const next = nextHintLevel(planted.hints);

  async function open() {
    if (!onOpenHint || pending) return;
    setPending(true);
    setError(null);
    try {
      await onOpenHint(planted.flawId);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={cx(styles.planted, caught && styles.plantedCaught)} data-status={planted.status}>
      <p className={styles.plantedStrip}>{caught ? CAUGHT_TEXT : WARNING_TEXT}</p>
      <div className={styles.plantedActions}>
        {HINT_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            className={styles.smallButton}
            disabled={caught || pending || !onOpenHint || level !== next}
            onClick={() => void open()}
          >
            {PLANTED_HINT_BUTTONS[level]}
          </button>
        ))}
      </div>
      {planted.hints.length > 0 && (
        <ol className={styles.plantedHints} aria-label="Hints for the planted bug">
          {planted.hints.map((hint) => (
            <li key={hint.level}>{hint.text}</li>
          ))}
        </ol>
      )}
      {error !== null && (
        <p className={styles.plantedError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function CodeCard({ messageId, block, showApply, onApply, onCopy, planted, onOpenPlantedHint }: CodeCardProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ref: AiBlockRef = { responseId: messageId, blockIndex: block.index, code: block.code };
  const number = block.index + 1;
  const hitLine = planted ? highlightedLine(planted.hints) : undefined;

  async function copy() {
    try {
      await navigator.clipboard.writeText(block.code);
    } catch {
      return; // nothing reached the clipboard, so don't log a copy
    }
    onCopy(ref);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  // Per-line spans only when a hint points at a line; the text (newlines included) is the same either way.
  const lines = hitLine === undefined ? [] : block.code.split('\n');

  return (
    <div className={styles.codeCard}>
      {planted && <PlantedStrip planted={planted} onOpenHint={onOpenPlantedHint} />}
      <div className={styles.codeBar}>
        <span className={styles.codeLang}>{block.lang || 'code'}</span>
        <div className={styles.codeActions}>
          {showApply && (
            <button
              type="button"
              className={styles.smallButton}
              aria-label={`Apply code block ${number}`}
              onClick={() => onApply(ref)}
            >
              Apply
            </button>
          )}
          <button
            type="button"
            className={styles.smallButton}
            aria-label={`Copy code block ${number}`}
            onClick={copy}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className={styles.codePre} tabIndex={0}>
        {hitLine === undefined ? (
          <code>{block.code}</code>
        ) : (
          <code>
            {lines.map((line, i) => (
              <span
                key={i}
                className={cx(styles.codeLine, i + 1 === hitLine && styles.codeLineHit)}
                data-line={i + 1}
                data-highlighted={i + 1 === hitLine ? 'true' : undefined}
              >
                {i < lines.length - 1 ? `${line}\n` : line}
              </span>
            ))}
          </code>
        )}
      </pre>
    </div>
  );
}
