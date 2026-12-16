import { useId, useState } from 'react';
import type { TestCaseResult, TestRunResult, TestStatus } from '@lp/shared';
import type { TestPanelProps } from '../contracts';
import styles from './TestPanel.module.css';

const STATUS_ORDER: Record<TestStatus, number> = { failed: 0, passed: 1, skipped: 2 };
const STATUS_LABEL: Record<TestStatus, string> = { failed: 'Failed', passed: 'Passed', skipped: 'Skipped' };
/** The status chip's colour; the status word is always in the chip. */
const STATUS_CHIP: Record<TestStatus, string> = { failed: 'chip-danger', passed: 'chip-success', skipped: '' };

function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

function formatCounts(result: TestRunResult): string {
  const parts: string[] = [];
  if (result.failed > 0) parts.push(`${result.failed} failed`);
  parts.push(`${result.passed} passed`);
  if (result.skipped > 0) parts.push(`${result.skipped} skipped`);
  parts.push(`${result.total} total`);
  return parts.join(' · ');
}

function isAllPassing(result: TestRunResult): boolean {
  return (
    result.completed &&
    !result.timedOut &&
    !result.error &&
    result.failed === 0 &&
    result.suiteErrors.length === 0 &&
    result.passed > 0
  );
}

function TestRow({ test }: { test: TestCaseResult }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const expandable = test.status === 'failed' && Boolean(test.failureMessage);

  // Explicit spaces: adjacent inline spans would otherwise run together in the button's accessible name.
  const head = (
    <>
      <span className={`chip ${STATUS_CHIP[test.status]} ${styles.status}`} data-status={test.status}>
        {STATUS_LABEL[test.status]}
      </span>{' '}
      <span className={styles.testName}>{test.name}</span>{' '}
      <span className={styles.testFile}>{test.file}</span>
    </>
  );

  return (
    <li className={styles.row}>
      {expandable ? (
        <button
          type="button"
          className={styles.rowButton}
          aria-expanded={open}
          aria-controls={detailId}
          onClick={() => setOpen((value) => !value)}
        >
          {head}
        </button>
      ) : (
        <div className={styles.rowStatic}>{head}</div>
      )}
      {expandable && open && (
        <pre id={detailId} className={styles.failure} tabIndex={0}>
          {test.failureMessage}
        </pre>
      )}
    </li>
  );
}

export function TestPanel({ onRun, lastResult, disabled = false }: TestPanelProps) {
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [showOutput, setShowOutput] = useState(false);
  const outputId = useId();

  async function handleRun() {
    setRunning(true);
    setRunError(null);
    try {
      await onRun();
    } catch (err) {
      setRunError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  const sortedTests = lastResult
    ? [...lastResult.tests].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
    : [];

  let summaryState: 'idle' | 'running' | 'pass' | 'fail' = 'idle';
  if (running) summaryState = 'running';
  else if (lastResult) summaryState = isAllPassing(lastResult) ? 'pass' : 'fail';

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <button type="button" className="btn btn-sm" onClick={handleRun} disabled={disabled || running}>
          Run tests
        </button>
        <div className={styles.summary} aria-live="polite" data-state={summaryState}>
          {running ? (
            'Running…'
          ) : lastResult ? (
            <>
              <span>{formatCounts(lastResult)}</span> <span className={styles.duration}>{formatDuration(lastResult.durationMs)}</span>
            </>
          ) : (
            'No test run yet'
          )}
        </div>
      </div>

      {runError && (
        <div role="alert" className={styles.banner}>
          {runError}
        </div>
      )}

      {lastResult && (
        <>
          {lastResult.timedOut && (
            <div role="alert" className={styles.banner}>
              The test run timed out.
            </div>
          )}
          {lastResult.error && (
            <div role="alert" className={styles.banner}>
              {`Runner error: ${lastResult.error}`}
            </div>
          )}
          {lastResult.suiteErrors.map((suiteError, index) => (
            <div key={`${suiteError.file}#${index}`} className={styles.banner}>
              <div>
                Test file could not run: <code>{suiteError.file}</code>
              </div>
              <pre className={styles.suiteMessage} tabIndex={0}>
                {suiteError.message}
              </pre>
            </div>
          ))}

          {sortedTests.length > 0 && (
            <ul className={styles.list} aria-label="Test results">
              {sortedTests.map((test) => (
                <TestRow key={test.id} test={test} />
              ))}
            </ul>
          )}

          <div className={styles.outputBlock}>
            <button
              type="button"
              className={styles.linkButton}
              aria-expanded={showOutput}
              aria-controls={outputId}
              onClick={() => setShowOutput((value) => !value)}
            >
              {showOutput ? 'Hide output' : 'Show output'}
            </button>
            {showOutput && (
              <pre id={outputId} className={styles.output} tabIndex={0}>
                {lastResult.output}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
