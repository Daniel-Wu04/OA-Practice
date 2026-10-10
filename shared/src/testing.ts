export type TestStatus = 'passed' | 'failed' | 'skipped';

export interface TestCaseResult {
  /** `${file} > ${name}` — stable across runs; used in events and stage gates. */
  id: string;
  /** Path relative to the run's working directory, forward slashes. */
  file: string;
  /** Jest `fullName`: describe titles and the test title, space-joined. */
  name: string;
  status: TestStatus;
  durationMs?: number;
  /** First failure message, ANSI codes stripped, at most 4,000 characters. */
  failureMessage?: string;
}

/** A test file that could not run at all (syntax error, failed import). */
export interface SuiteError {
  file: string;
  message: string;
}

export interface TestRunResult {
  /** True when the runner produced parseable results, even if tests failed. */
  completed: boolean;
  timedOut: boolean;
  passed: number;
  failed: number;
  skipped: number;
  total: number;
  durationMs: number;
  tests: TestCaseResult[];
  suiteErrors: SuiteError[];
  /** Runner-level failure: jest missing, crash, timeout, unparseable output. */
  error?: string;
  /** stdout + stderr, ANSI stripped, the last 20,000 characters. */
  output: string;
}
