import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TestCaseResult, TestRunResult } from '@lp/shared';
import { TestPanel } from './TestPanel';

afterEach(cleanup);

function testCase(name: string, status: TestCaseResult['status'], failureMessage?: string): TestCaseResult {
  return {
    id: `src/widget.test.js > ${name}`,
    file: 'src/widget.test.js',
    name,
    status,
    ...(failureMessage ? { failureMessage } : {}),
  };
}

function makeResult(overrides: Partial<TestRunResult> = {}): TestRunResult {
  return {
    completed: true,
    timedOut: false,
    passed: 0,
    failed: 0,
    skipped: 0,
    total: 0,
    durationMs: 1234,
    tests: [],
    suiteErrors: [],
    output: '',
    ...overrides,
  };
}

/** The example from the spec: 3 failed, 1 passed. Input order is deliberately not display order. */
function mixedResult(): TestRunResult {
  return makeResult({
    passed: 1,
    failed: 3,
    total: 4,
    tests: [
      testCase('adds up', 'passed'),
      testCase('handles empty', 'failed', 'Expected 0, received 1'),
      testCase('handles negatives', 'failed', 'Expected -1, received 1'),
      testCase('handles big numbers', 'failed', 'Expected 1e9, received NaN'),
    ],
  });
}

function runButton() {
  return screen.getByRole('button', { name: 'Run tests' });
}

describe('TestPanel', () => {
  it('shows the no-result state and an enabled Run tests button', () => {
    render(<TestPanel onRun={vi.fn()} lastResult={null} />);
    expect(screen.getByText('No test run yet')).toBeInTheDocument();
    expect(runButton()).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Show output' })).not.toBeInTheDocument();
  });

  it('calls onRun, shows Running… and disables the button while pending', async () => {
    const user = userEvent.setup();
    let resolveRun: (value: TestRunResult) => void = () => {};
    const onRun = vi.fn(() => new Promise<TestRunResult>((resolve) => (resolveRun = resolve)));
    render(<TestPanel onRun={onRun} lastResult={null} />);

    await user.click(runButton());
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Running…')).toBeInTheDocument();
    expect(screen.queryByText('No test run yet')).not.toBeInTheDocument();
    expect(runButton()).toBeDisabled();

    resolveRun(makeResult());
    await waitFor(() => expect(screen.queryByText('Running…')).not.toBeInTheDocument());
    expect(runButton()).toBeEnabled();
  });

  it('shows the error message when the run rejects, then clears it on the next run', async () => {
    const user = userEvent.setup();
    const onRun = vi.fn().mockRejectedValueOnce(new Error('Server exploded')).mockResolvedValueOnce(makeResult());
    render(<TestPanel onRun={onRun} lastResult={null} />);

    await user.click(runButton());
    expect(await screen.findByText('Server exploded')).toBeInTheDocument();
    expect(runButton()).toBeEnabled();

    await user.click(runButton());
    await waitFor(() => expect(screen.queryByText('Server exploded')).not.toBeInTheDocument());
  });

  it('shows the summary counts and duration in a polite live region', () => {
    render(<TestPanel onRun={vi.fn()} lastResult={mixedResult()} />);
    const counts = screen.getByText('3 failed · 1 passed · 4 total');
    expect(counts).toBeInTheDocument();
    expect(screen.getByText('1.2 s')).toBeInTheDocument();
    expect(counts.closest('[aria-live]')).toHaveAttribute('aria-live', 'polite');
    expect(counts.closest('[aria-live]')).toHaveAttribute('data-state', 'fail');
  });

  it('includes skipped tests in the summary and shows milliseconds under a second', () => {
    render(
      <TestPanel
        onRun={vi.fn()}
        lastResult={makeResult({ passed: 2, skipped: 1, total: 3, durationMs: 420, tests: [] })}
      />,
    );
    expect(screen.getByText('2 passed · 1 skipped · 3 total')).toBeInTheDocument();
    expect(screen.getByText('420 ms')).toBeInTheDocument();
  });

  it('uses the green state when everything passes', () => {
    render(
      <TestPanel
        onRun={vi.fn()}
        lastResult={makeResult({ passed: 2, total: 2, tests: [testCase('a', 'passed'), testCase('b', 'passed')] })}
      />,
    );
    const counts = screen.getByText('2 passed · 2 total');
    expect(counts.closest('[aria-live]')).toHaveAttribute('data-state', 'pass');
  });

  it('is not green when there are suite errors even though no test failed', () => {
    render(
      <TestPanel
        onRun={vi.fn()}
        lastResult={makeResult({
          passed: 2,
          total: 2,
          tests: [testCase('a', 'passed'), testCase('b', 'passed')],
          suiteErrors: [{ file: 'src/broken.test.js', message: 'SyntaxError' }],
        })}
      />,
    );
    expect(screen.getByText('2 passed · 2 total').closest('[aria-live]')).toHaveAttribute('data-state', 'fail');
  });

  it('lists failing tests first, then passed, then skipped, each with name and file', () => {
    const result = makeResult({
      passed: 2,
      failed: 2,
      skipped: 1,
      total: 5,
      tests: [
        testCase('skipped one', 'skipped'),
        testCase('passed one', 'passed'),
        testCase('failed one', 'failed', 'boom 1'),
        testCase('passed two', 'passed'),
        testCase('failed two', 'failed', 'boom 2'),
      ],
    });
    render(<TestPanel onRun={vi.fn()} lastResult={result} />);

    const rows = within(screen.getByRole('list', { name: 'Test results' })).getAllByRole('listitem');
    const names = rows.map((row) => /(failed|passed|skipped) (one|two)/.exec(row.textContent ?? '')?.[0]);
    expect(names).toEqual(['failed one', 'failed two', 'passed one', 'passed two', 'skipped one']);
    for (const row of rows) expect(row).toHaveTextContent('src/widget.test.js');
    expect(rows[0]).toHaveTextContent('Failed');
    expect(rows[2]).toHaveTextContent('Passed');
    expect(rows[4]).toHaveTextContent('Skipped');
  });

  it('expands a failed row to show its failure message and collapses it again', async () => {
    const user = userEvent.setup();
    render(<TestPanel onRun={vi.fn()} lastResult={mixedResult()} />);

    expect(screen.queryByText('Expected 0, received 1')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /handles empty/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    const message = screen.getByText('Expected 0, received 1');
    expect(message.tagName).toBe('PRE');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByText('Expected -1, received 1')).not.toBeInTheDocument();

    await user.click(toggle);
    expect(screen.queryByText('Expected 0, received 1')).not.toBeInTheDocument();
  });

  it('does not offer expansion for passed or skipped rows', () => {
    render(
      <TestPanel
        onRun={vi.fn()}
        lastResult={makeResult({
          passed: 1,
          skipped: 1,
          total: 2,
          tests: [testCase('ok', 'passed'), testCase('later', 'skipped')],
        })}
      />,
    );
    expect(screen.queryByRole('button', { name: /ok|later/ })).not.toBeInTheDocument();
  });

  it('shows a banner with file and message for a suite error', () => {
    render(
      <TestPanel
        onRun={vi.fn()}
        lastResult={makeResult({
          suiteErrors: [{ file: 'src/broken.test.js', message: 'Cannot find module ./missing' }],
        })}
      />,
    );
    expect(screen.getByText('src/broken.test.js')).toBeInTheDocument();
    const message = screen.getByText('Cannot find module ./missing');
    expect(message.tagName).toBe('PRE');
  });

  it('shows banners for a timeout and a runner error', () => {
    render(
      <TestPanel
        onRun={vi.fn()}
        lastResult={makeResult({ completed: false, timedOut: true, error: 'jest was killed after 60s' })}
      />,
    );
    expect(screen.getByText(/timed out/i)).toBeInTheDocument();
    expect(screen.getByText(/jest was killed after 60s/)).toBeInTheDocument();
  });

  it('toggles the output', async () => {
    const user = userEvent.setup();
    render(<TestPanel onRun={vi.fn()} lastResult={makeResult({ output: 'PASS src/widget.test.js\nline two' })} />);

    expect(screen.queryByText(/PASS src\/widget/)).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Show output' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    const output = screen.getByText(/PASS src\/widget\.test\.js/);
    expect(output.tagName).toBe('PRE');
    expect(output).toHaveTextContent('line two');
    expect(screen.getByRole('button', { name: 'Hide output' })).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: 'Hide output' }));
    expect(screen.queryByText(/PASS src\/widget/)).not.toBeInTheDocument();
  });

  it('disables Run tests when disabled', async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    render(<TestPanel onRun={onRun} lastResult={null} disabled />);
    expect(runButton()).toBeDisabled();
    await user.click(runButton());
    expect(onRun).not.toHaveBeenCalled();
  });
});
