import path from 'node:path';
import type { SuiteError, TestCaseResult, TestStatus } from '@lp/shared';
import { head, MAX_FAILURE_MESSAGE_CHARS, stripAnsi } from './text';

export interface MappedJestResults {
  tests: TestCaseResult[];
  suiteErrors: SuiteError[];
  passed: number;
  failed: number;
  skipped: number;
  total: number;
}

export type JestMapping = { ok: true; results: MappedJestResults } | { ok: false; problem: string };

/** Parses the text of Jest's `--json --outputFile` report. See `mapJestResults` for `roots`. */
export function parseJestOutput(text: string, roots: string[]): JestMapping {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    return { ok: false, problem: `invalid JSON: ${(err as Error).message}` };
  }
  return mapJestResults(json, roots);
}

/**
 * Maps a parsed Jest JSON report to our result types.
 * `roots` are spellings of the run's working directory (as given and symlink-resolved);
 * Jest reports realpaths, so each file is made relative to the first root that contains it.
 */
export function mapJestResults(json: unknown, roots: string[]): JestMapping {
  if (!isRecord(json) || !Array.isArray(json.testResults)) {
    return { ok: false, problem: 'report has no testResults array' };
  }

  const tests: TestCaseResult[] = [];
  const suiteErrors: SuiteError[] = [];

  for (const [i, entry] of json.testResults.entries()) {
    if (!isRecord(entry) || typeof entry.name !== 'string') {
      return { ok: false, problem: `testResults[${i}] has no file name` };
    }
    const file = relativeTestPath(entry.name, roots);
    const assertions = entry.assertionResults ?? [];
    if (!Array.isArray(assertions)) {
      return { ok: false, problem: `testResults[${i}].assertionResults is not an array` };
    }

    if (assertions.length === 0) {
      const suiteError = toSuiteError(entry, file);
      if (suiteError) suiteErrors.push(suiteError);
      continue;
    }

    for (const [j, assertion] of assertions.entries()) {
      if (!isRecord(assertion) || typeof assertion.fullName !== 'string') {
        return { ok: false, problem: `testResults[${i}].assertionResults[${j}] has no fullName` };
      }
      tests.push(toTestCase(assertion, assertion.fullName, file));
    }
  }

  const count = (status: TestStatus) => tests.filter((t) => t.status === status).length;
  return {
    ok: true,
    results: {
      tests,
      suiteErrors,
      passed: count('passed'),
      failed: count('failed'),
      skipped: count('skipped'),
      total: tests.length,
    },
  };
}

/** Forward-slash path of `file` relative to the first root containing it; unchanged otherwise. */
export function relativeTestPath(file: string, roots: string[]): string {
  for (const root of roots) {
    const rel = path.relative(root, file);
    const outside = rel === '' || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);
    if (!outside) return toPosix(rel);
  }
  return toPosix(file);
}

function toTestCase(assertion: Record<string, unknown>, fullName: string, file: string): TestCaseResult {
  const test: TestCaseResult = {
    id: `${file} > ${fullName}`,
    file,
    name: fullName,
    status: toStatus(assertion.status),
  };
  if (typeof assertion.duration === 'number') test.durationMs = assertion.duration;
  const messages = assertion.failureMessages;
  if (Array.isArray(messages) && typeof messages[0] === 'string') {
    test.failureMessage = head(stripAnsi(messages[0]), MAX_FAILURE_MESSAGE_CHARS);
  }
  return test;
}

function toStatus(status: unknown): TestStatus {
  if (status === 'passed') return 'passed';
  if (status === 'failed') return 'failed';
  return 'skipped'; // pending, skipped, todo, disabled
}

/** A file with no assertion results counts as a suite error only if Jest says it failed. */
function toSuiteError(entry: Record<string, unknown>, file: string): SuiteError | null {
  const message = typeof entry.message === 'string' ? entry.message : '';
  const execError = isRecord(entry.testExecError) ? entry.testExecError : null;
  const failed = entry.status === 'failed' || execError !== null || message !== '';
  if (!failed) return null;

  const execMessage = typeof execError?.message === 'string' ? execError.message : '';
  const text = message || execMessage || 'Test suite failed to run';
  return { file, message: stripAnsi(text) };
}

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
