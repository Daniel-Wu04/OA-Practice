import type { AnswerKey as AnswerKeyData } from '@lp/shared';
import { MarkdownText } from './MarkdownText';
import { cx } from './cx';
import styles from './ReportPage.module.css';

type DiffLineKind = 'added' | 'removed' | 'hunk' | 'meta' | 'context';

const DIFF_CLASS: Record<DiffLineKind, string | undefined> = {
  added: styles.refAdded,
  removed: styles.refRemoved,
  hunk: styles.refHunk,
  meta: styles.refMeta,
  context: undefined,
};

function diffLineKind(line: string): DiffLineKind {
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) {
    return 'meta';
  }
  if (line.startsWith('@@')) return 'hunk';
  if (line.startsWith('+')) return 'added';
  if (line.startsWith('-')) return 'removed';
  return 'context';
}

/** A unified diff with added and removed lines coloured; the `+` and `-` stay in the text. */
function ReferenceDiff({ diff }: { diff: string }) {
  const lines = diff.split('\n');
  // A diff ends with a newline, which would otherwise show as an empty last line.
  if (lines.at(-1) === '') lines.pop();
  return (
    <pre className={styles.refDiff} tabIndex={0} aria-label="Reference diff">
      <code>
        {lines.map((line, i) => {
          const kind = diffLineKind(line);
          return (
            <span key={i} className={cx(styles.refLine, DIFF_CLASS[kind])} data-kind={kind}>
              {`${line}\n`}
            </span>
          );
        })}
      </code>
    </pre>
  );
}

/** Hidden behind a closed <details> so the candidate chooses when to see the spoilers. */
export function AnswerKey({ answerKey }: { answerKey: AnswerKeyData }) {
  return (
    <details className={styles.answerKey}>
      <summary>Show the answer key (spoilers)</summary>
      <div className={styles.answerKeyBody}>
        <div className={styles.answerNotes}>
          <MarkdownText>{answerKey.notes}</MarkdownText>
        </div>
        <h3>Reference diff</h3>
        <ReferenceDiff diff={answerKey.referenceDiff} />
      </div>
    </details>
  );
}
