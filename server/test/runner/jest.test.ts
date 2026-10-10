import { describe, expect, it } from 'vitest';
import { mapJestResults, parseJestOutput, relativeTestPath } from '../../src/runner/jest';

const ROOTS = ['/tmp/ws', '/private/tmp/ws'];
const RED = '\u001b[31m';
const RESET = '\u001b[39m';

function assertion(overrides: Record<string, unknown>) {
  return {
    ancestorTitles: ['suite'],
    title: 't',
    fullName: 'suite t',
    status: 'passed',
    duration: 5,
    failureMessages: [],
    ...overrides,
  };
}

const report = {
  numTotalTests: 999, // ignored: counts come from the mapped tests
  testResults: [
    {
      name: '/private/tmp/ws/tests/a.test.js',
      status: 'failed',
      message: 'ignored when there are assertion results',
      assertionResults: [
        assertion({ fullName: 'suite passes', status: 'passed', duration: 12 }),
        assertion({
          fullName: 'suite fails',
          status: 'failed',
          duration: null,
          failureMessages: [`${RED}Expected 1${RESET}\nReceived 2`, 'second message'],
        }),
        assertion({ fullName: 'suite pending', status: 'pending', duration: null }),
        assertion({ fullName: 'suite todo', status: 'todo' }),
        assertion({ fullName: 'suite skipped', status: 'skipped' }),
        assertion({ fullName: 'suite disabled', status: 'disabled' }),
      ],
    },
    {
      name: '/tmp/ws/tests/broken.test.js',
      status: 'failed',
      message: `${RED}Test suite failed to run${RESET}\n\nSyntaxError: Unexpected identifier`,
      assertionResults: [],
    },
    {
      name: '/tmp/ws/tests/exec-error.test.js',
      status: 'failed',
      message: '',
      testExecError: { message: 'Cannot find module' },
      assertionResults: [],
    },
    {
      // No assertions but nothing failed (e.g. an all-skipped file): not a suite error.
      name: '/tmp/ws/tests/empty.test.js',
      status: 'skipped',
      message: '',
      assertionResults: [],
    },
  ],
};

describe('mapJestResults', () => {
  const mapped = mapJestResults(report, ROOTS);
  if (!mapped.ok) throw new Error(mapped.problem);
  const { results } = mapped;
  const byName = (name: string) => results.tests.find((t) => t.name === name);

  it('maps passed tests with id, file and duration', () => {
    expect(byName('suite passes')).toEqual({
      id: 'tests/a.test.js > suite passes',
      file: 'tests/a.test.js',
      name: 'suite passes',
      status: 'passed',
      durationMs: 12,
    });
  });

  it('maps failed tests with the first failure message, ANSI stripped', () => {
    const failed = byName('suite fails');
    expect(failed?.status).toBe('failed');
    expect(failed?.failureMessage).toBe('Expected 1\nReceived 2');
    expect(failed).not.toHaveProperty('durationMs');
  });

  it('maps pending, todo, skipped and disabled to skipped', () => {
    for (const name of ['suite pending', 'suite todo', 'suite skipped', 'suite disabled']) {
      expect(byName(name)?.status).toBe('skipped');
    }
  });

  it('counts from the mapped tests, not from Jest totals', () => {
    expect(results).toMatchObject({ passed: 1, failed: 1, skipped: 4, total: 6 });
  });

  it('turns failed files without assertions into suite errors, ANSI stripped', () => {
    expect(results.suiteErrors).toEqual([
      {
        file: 'tests/broken.test.js',
        message: 'Test suite failed to run\n\nSyntaxError: Unexpected identifier',
      },
      { file: 'tests/exec-error.test.js', message: 'Cannot find module' },
    ]);
  });

  it('truncates failure messages to 4,000 characters', () => {
    const long = mapJestResults(
      {
        testResults: [
          {
            name: '/tmp/ws/t.test.js',
            assertionResults: [assertion({ status: 'failed', failureMessages: [`${RED}${'x'.repeat(5_000)}`] })],
          },
        ],
      },
      ROOTS,
    );
    expect(long.ok && long.results.tests[0]?.failureMessage).toBe('x'.repeat(4_000));
  });

  it('rejects reports without testResults', () => {
    expect(mapJestResults({ numTotalTests: 1 }, ROOTS)).toEqual({
      ok: false,
      problem: 'report has no testResults array',
    });
  });
});

describe('parseJestOutput', () => {
  it('reports invalid JSON as a problem instead of throwing', () => {
    const result = parseJestOutput('{"testResults": [', ROOTS);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.problem).toMatch(/^invalid JSON/);
  });

  it('parses a valid report', () => {
    const result = parseJestOutput(JSON.stringify(report), ROOTS);
    expect(result.ok && result.results.total).toBe(6);
  });
});

describe('relativeTestPath', () => {
  it('uses the first root that contains the file', () => {
    expect(relativeTestPath('/private/tmp/ws/tests/x.test.js', ROOTS)).toBe('tests/x.test.js');
    expect(relativeTestPath('/tmp/ws/tests/x.test.js', ROOTS)).toBe('tests/x.test.js');
  });

  it('keeps files outside every root unchanged', () => {
    expect(relativeTestPath('/elsewhere/x.test.js', ROOTS)).toBe('/elsewhere/x.test.js');
    expect(relativeTestPath('/tmp/wsx/x.test.js', ROOTS)).toBe('/tmp/wsx/x.test.js');
  });
});
