import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runTests } from '../../src/runner';

const TOY = fileURLToPath(new URL('../../../fixtures/scenarios/toy/', import.meta.url));
const TOY_MODULES = path.join(TOY, 'starter', 'node_modules');
const RUN_TIMEOUT = 30_000;
const SPIN_TEST = "test('spin', () => { while (true) {} });\n";

const tempDirs: string[] = [];

async function freshDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-runner-test-'));
  tempDirs.push(dir);
  return dir;
}

/** Copies toy folders (later ones overlay earlier ones) and symlinks node_modules, like a real workspace. */
async function toyCopy(
  parts: ('starter' | 'reference' | 'hidden-tests')[],
  extraFiles: Record<string, string> = {},
): Promise<string> {
  const dir = await freshDir();
  for (const part of parts) {
    await fs.cp(path.join(TOY, part), dir, {
      recursive: true,
      filter: (src) => !src.split(path.sep).includes('node_modules'),
    });
  }
  await fs.symlink(TOY_MODULES, path.join(dir, 'node_modules'));
  for (const [rel, content] of Object.entries(extraFiles)) {
    await fs.mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await fs.writeFile(path.join(dir, rel), content);
  }
  return dir;
}

/** pids of processes whose command line contains `text` (empty string when none). */
function processesMentioning(text: string): string {
  if (process.platform === 'win32') {
    // Only node.exe: everything these tests start is Node (Jest, the straggler), whereas a shell or PowerShell
    // that merely has `text` in its own command line (this query included, hence $PID) must never match,
    // because the straggler test kills every pid found.
    const quoted = text.replace(/'/g, "''");
    const script =
      `Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -and ` +
      `$_.CommandLine.Contains('${quoted}') -and $_.ProcessId -ne $PID } | ForEach-Object { $_.ProcessId }`;
    const out = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8',
      windowsHide: true,
    }).stdout;
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '')
      .join('\n');
  }
  const pattern = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return spawnSync('pgrep', ['-f', pattern], { encoding: 'utf8' }).stdout.trim();
}

beforeAll(async () => {
  const installed = await fs.stat(path.join(TOY_MODULES, 'jest', 'bin', 'jest.js')).then(
    () => true,
    () => false,
  );
  if (!installed) throw new Error('Toy scenario dependencies are missing: run pnpm fixtures:install');
});

afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('runTests on the toy scenario', () => {
  it(
    'reports the starter: 1 of 4 visible tests pass',
    async () => {
      const result = await runTests({ cwd: await toyCopy(['starter']), testRunner: 'jest' });
      expect(result.error).toBeUndefined();
      expect(result).toMatchObject({ completed: true, timedOut: false, total: 4, passed: 1, failed: 3, skipped: 0 });
      expect(result.suiteErrors).toEqual([]);
      for (const test of result.tests) {
        expect(test.id.startsWith('tests/tasks.test.js > tasks API ')).toBe(true);
        expect(test.file).toBe('tests/tasks.test.js');
      }
      const failed = result.tests.filter((t) => t.status === 'failed');
      expect(failed).toHaveLength(3);
      for (const test of failed) expect(test.failureMessage).toBeTruthy();
      expect(result.durationMs).toBeGreaterThan(0);
    },
    RUN_TIMEOUT,
  );

  it(
    'passes all 7 tests on the reference with hidden tests overlaid',
    async () => {
      const result = await runTests({ cwd: await toyCopy(['reference', 'hidden-tests']), testRunner: 'jest' });
      expect(result).toMatchObject({ completed: true, passed: 7, failed: 0, total: 7 });
      expect(result.suiteErrors).toEqual([]);
    },
    RUN_TIMEOUT,
  );

  it(
    'runs only the given testPaths',
    async () => {
      const result = await runTests({
        cwd: await toyCopy(['reference', 'hidden-tests']),
        testRunner: 'jest',
        testPaths: ['tests/tasks.test.js'],
      });
      expect(result).toMatchObject({ completed: true, total: 4, passed: 4 });
      expect(new Set(result.tests.map((t) => t.file))).toEqual(new Set(['tests/tasks.test.js']));
    },
    RUN_TIMEOUT,
  );

  it(
    'reports a file that fails to load as a suite error and still runs the others',
    async () => {
      const cwd = await toyCopy(['starter'], { 'tests/broken.test.js': 'this is not javascript\n' });
      const result = await runTests({ cwd, testRunner: 'jest' });
      expect(result.completed).toBe(true);
      expect(result.suiteErrors.map((e) => e.file)).toContain('tests/broken.test.js');
      expect(result.suiteErrors[0]?.message).toBeTruthy();
      expect(result.total).toBe(4);
    },
    RUN_TIMEOUT,
  );
});

describe('runTests limits', () => {
  it(
    'kills the whole process group on timeout',
    async () => {
      const cwd = await toyCopy(['starter'], { 'tests/spin.test.js': SPIN_TEST });
      const started = Date.now();
      const result = await runTests({ cwd, testRunner: 'jest', testPaths: ['tests/spin.test.js'], timeoutMs: 3000 });
      expect(Date.now() - started).toBeLessThan(8000);
      expect(result).toMatchObject({ completed: false, timedOut: true, error: 'Timed out after 3s' });
      expect(processesMentioning(cwd)).toBe('');
    },
    RUN_TIMEOUT,
  );

  it(
    'does not wait for a never-cleared setInterval (--forceExit)',
    async () => {
      const cwd = await toyCopy(['starter'], {
        'tests/interval.test.js': "setInterval(() => {}, 1000);\ntest('ok', () => { expect(1).toBe(1); });\n",
      });
      const started = Date.now();
      const result = await runTests({ cwd, testRunner: 'jest', testPaths: ['tests/interval.test.js'], timeoutMs: 20_000 });
      expect(Date.now() - started).toBeLessThan(10_000);
      expect(result).toMatchObject({ completed: true, timedOut: false, passed: 1, total: 1 });
      expect(processesMentioning(cwd)).toBe('');
    },
    RUN_TIMEOUT,
  );

  it(
    'reaps a grandchild that a test left running after a normal finish',
    async () => {
      const onWindows = process.platform === 'win32';
      // Windows has no `sleep`: the straggler is a Node process that carries a unique marker in its command line.
      const marker = onWindows ? 'lp-straggler-283' : 'sleep 283';
      const spawnLine = onWindows
        ? "  spawn(process.execPath, ['-e', 'setTimeout(() => {}, 283000) /* lp-straggler-283 */'], { stdio: 'ignore' }).unref();"
        : "  spawn('sleep', ['283'], { stdio: 'ignore' }).unref();";
      const cwd = await toyCopy(['starter'], {
        'tests/straggler.test.js': [
          "const { spawn } = require('child_process');",
          "test('leaves a process behind', () => {",
          spawnLine,
          '});',
          '',
        ].join('\n'),
      });
      try {
        const result = await runTests({ cwd, testRunner: 'jest', testPaths: ['tests/straggler.test.js'] });
        expect(result).toMatchObject({ completed: true, timedOut: false, passed: 1, total: 1 });
        // SIGKILL is delivered at once, but the process table may take a moment to drop the entry.
        let left = processesMentioning(marker);
        for (let i = 0; i < 10 && left !== ''; i += 1) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          left = processesMentioning(marker);
        }
        expect(left).toBe('');
      } finally {
        // never leave it running if the assertion failed
        if (onWindows) {
          for (const pid of processesMentioning(marker).split('\n')) {
            if (pid !== '') spawnSync('taskkill', ['/F', '/PID', pid], { windowsHide: true });
          }
        } else {
          spawnSync('pkill', ['-f', 'sleep 283']);
        }
      }
    },
    RUN_TIMEOUT,
  );

  // Windows has no CPU-time limit (the runner only enforces the wall-clock timeout there).
  it.skipIf(process.platform === 'win32')(
    'kills a busy loop with the CPU limit before the timeout',
    async () => {
      const cwd = await toyCopy(['starter'], { 'tests/spin.test.js': SPIN_TEST });
      const started = Date.now();
      const result = await runTests({
        cwd,
        testRunner: 'jest',
        testPaths: ['tests/spin.test.js'],
        cpuSeconds: 2,
        timeoutMs: 20_000,
      });
      expect(Date.now() - started).toBeLessThan(12_000);
      expect(result).toMatchObject({ completed: false, timedOut: false });
      expect(result.error).toMatch(/CPU time limit/);
      expect(processesMentioning(cwd)).toBe('');
    },
    RUN_TIMEOUT,
  );
});

describe('runTests environment', () => {
  it(
    'passes no PRACTICE_* or ANTHROPIC_* variables to the tests',
    async () => {
      const saved = { PRACTICE_SECRET: process.env.PRACTICE_SECRET, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY };
      process.env.PRACTICE_SECRET = 'x';
      process.env.ANTHROPIC_API_KEY = 'y';
      try {
        const cwd = await toyCopy(['starter'], {
          'tests/env.test.js': [
            "const fs = require('fs');",
            "const path = require('path');",
            "test('records env keys', () => {",
            "  fs.writeFileSync(path.join(process.cwd(), 'env-keys.json'), JSON.stringify(Object.keys(process.env)));",
            '});',
            '',
          ].join('\n'),
        });
        const result = await runTests({ cwd, testRunner: 'jest', testPaths: ['tests/env.test.js'] });
        expect(result).toMatchObject({ completed: true, passed: 1, total: 1 });

        const keys = JSON.parse(await fs.readFile(path.join(cwd, 'env-keys.json'), 'utf8')) as string[];
        expect(keys.filter((k) => k.startsWith('PRACTICE_') || k.startsWith('ANTHROPIC_'))).toEqual([]);
        expect(keys).toEqual(expect.arrayContaining(['CI', 'NODE_ENV']));
      } finally {
        for (const [key, value] of Object.entries(saved)) {
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
        }
      }
    },
    RUN_TIMEOUT,
  );
});

describe('runTests preconditions', () => {
  it('fails fast when jest is not installed', async () => {
    const cwd = await freshDir();
    const started = Date.now();
    const result = await runTests({ cwd, testRunner: 'jest' });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(result).toMatchObject({ completed: false, timedOut: false, total: 0, tests: [] });
    expect(result.error).toMatch(/jest/i);
    expect(result.error).toMatch(/npm install/);
  });

  it('fails fast when cwd does not exist', async () => {
    const cwd = path.join(await freshDir(), 'missing');
    const result = await runTests({ cwd, testRunner: 'jest' });
    expect(result.completed).toBe(false);
    expect(result.error).toContain(cwd);
  });

  it('throws for invalid options', async () => {
    const cwd = await freshDir();
    await expect(runTests({ cwd, testRunner: 'jest', timeoutMs: 0 })).rejects.toThrow(RangeError);
    await expect(runTests({ cwd, testRunner: 'jest', cpuSeconds: -1 })).rejects.toThrow(RangeError);
  });
});
