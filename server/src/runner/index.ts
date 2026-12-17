import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { TestRunResult } from '@lp/shared';
import { parseJestOutput } from './jest';
import { runDetached, type DetachedResult } from './spawn';
import { MAX_OUTPUT_CHARS, stripAnsi, tail } from './text';

export interface RunTestsOptions {
  cwd: string;                 // a prepared directory with node_modules present (symlink is fine)
  testRunner: 'jest';
  testPaths?: string[];        // relative to cwd; default: all tests
  timeoutMs?: number;          // default 60_000; kill the whole process group (Windows: process tree) when exceeded
  cpuSeconds?: number;         // default 60; enforced with `ulimit -t` via /bin/sh on macOS/Linux; validated but NOT enforced on Windows (no CPU-time limit there, only timeoutMs)
}

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_CPU_SECONDS = 60;
const MAX_TIMER_MS = 2_147_483_647; // setTimeout fires at once above this
const JEST_BIN = path.join('node_modules', 'jest', 'bin', 'jest.js');
// $1 is the CPU limit; the rest is the command to exec under it.
const ULIMIT_SCRIPT = 'ulimit -t "$1"; shift; exec "$@"';

/**
 * Runs a scenario's Jest tests in `cwd` and maps the results.
 * Never rejects for test failures or runner problems; only for invalid options.
 */
export async function runTests(opts: RunTestsOptions): Promise<TestRunResult> {
  const { timeoutMs, cpuSeconds, testPaths } = validateOptions(opts);
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  const cwd = path.resolve(opts.cwd);
  const jestBin = path.join(cwd, JEST_BIN);

  const missing = await findMissing(cwd, jestBin);
  if (missing) return failure(missing, elapsed());

  let tmpDir: string | undefined;
  try {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-runner-'));
    const outputFile = path.join(tmpDir, 'results.json');
    const jestArgs = [
      '--ci',
      '--json',
      `--outputFile=${outputFile}`,
      '--runInBand',
      '--no-watchman',
      // A leftover timer or server in the candidate's code must not hold the run open until the timeout.
      '--forceExit',
      ...(testPaths ? ['--runTestsByPath', ...testPaths] : []),
    ];
    // Windows has no `ulimit` and no /bin/sh: run Jest directly; only the wall-clock timeoutMs limits it there.
    const launch: { command: string; args: string[] } =
      process.platform === 'win32'
        ? { command: process.execPath, args: [jestBin, ...jestArgs] }
        : {
            command: '/bin/sh',
            args: ['-c', ULIMIT_SCRIPT, 'sh', String(cpuSeconds), process.execPath, jestBin, ...jestArgs],
          };
    const run = await runDetached({
      ...launch,
      cwd,
      env: childEnv(),
      timeoutMs,
      maxBufferChars: 10 * MAX_OUTPUT_CHARS,
    });
    const output = tail(stripAnsi(run.stdout + run.stderr), MAX_OUTPUT_CHARS);

    if (run.spawnError) {
      return failure(`Could not start the test runner: ${run.spawnError.message}`, elapsed(), output);
    }
    if (run.timedOut) {
      return failure(`Timed out after ${timeoutMs / 1000}s`, elapsed(), output, true);
    }

    const text = await fs.readFile(outputFile, 'utf8').catch(() => null);
    if (text === null) return failure(describeNoResults(run, cpuSeconds), elapsed(), output);

    const roots = [cwd, await fs.realpath(cwd).catch(() => cwd)];
    const parsed = parseJestOutput(text, roots);
    if (!parsed.ok) {
      return failure(
        `Could not parse Jest results (${describeExit(run)}): ${parsed.problem}`,
        elapsed(),
        output,
      );
    }
    return { completed: true, timedOut: false, ...parsed.results, durationMs: elapsed(), output };
  } catch (err) {
    return failure(`Test runner failed: ${(err as Error).message}`, elapsed());
  } finally {
    if (tmpDir) await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

function validateOptions(opts: RunTestsOptions) {
  if (opts.testRunner !== 'jest') {
    throw new Error(`Unsupported test runner: ${String(opts.testRunner)}`);
  }
  if (typeof opts.cwd !== 'string' || opts.cwd === '') {
    throw new TypeError('cwd must be a non-empty string');
  }
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMER_MS) {
    throw new RangeError(`timeoutMs must be a positive number of milliseconds, got ${timeoutMs}`);
  }
  const cpuSeconds = opts.cpuSeconds ?? DEFAULT_CPU_SECONDS;
  if (!Number.isInteger(cpuSeconds) || cpuSeconds <= 0) {
    throw new RangeError(`cpuSeconds must be a positive integer, got ${cpuSeconds}`);
  }
  const testPaths = opts.testPaths;
  // A path starting with '-' would be read by Jest as a flag.
  if (testPaths?.some((p) => typeof p !== 'string' || p === '' || p.startsWith('-'))) {
    throw new TypeError('testPaths must be non-empty relative paths that do not start with "-"');
  }
  return { timeoutMs, cpuSeconds, testPaths };
}

async function findMissing(cwd: string, jestBin: string): Promise<string | null> {
  const dir = await fs.stat(cwd).catch(() => null);
  if (!dir) return `Working directory does not exist: ${cwd}`;
  if (!dir.isDirectory()) return `Working directory is not a directory: ${cwd}`;
  const bin = await fs.stat(jestBin).catch(() => null);
  if (!bin?.isFile()) {
    return `Jest is not installed: ${jestBin} is missing (run npm install in the scenario's starter/)`;
  }
  return null;
}

/** Only what Jest needs; never the server's own secrets (PRACTICE_*, ANTHROPIC_*). */
function childEnv(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'test',
    CI: 'true',
    FORCE_COLOR: '0',
  };
}

function describeExit(run: DetachedResult): string {
  return run.signal ? `signal ${run.signal}` : `exit code ${run.exitCode}`;
}

function describeNoResults(run: DetachedResult, cpuSeconds: number): string {
  if (run.signal === 'SIGXCPU') {
    return `Killed by the CPU time limit (${cpuSeconds}s, signal SIGXCPU) before Jest wrote results`;
  }
  if (run.signal === 'SIGKILL') {
    return `Killed (signal SIGKILL), most likely by the CPU time limit (${cpuSeconds}s), before Jest wrote results`;
  }
  if (run.signal) return `Terminated by signal ${run.signal} before Jest wrote results`;
  return `Jest exited with code ${run.exitCode} without writing results; see output`;
}

function failure(error: string, durationMs: number, output = '', timedOut = false): TestRunResult {
  return {
    completed: false,
    timedOut,
    passed: 0,
    failed: 0,
    skipped: 0,
    total: 0,
    durationMs,
    tests: [],
    suiteErrors: [],
    error,
    output,
  };
}
