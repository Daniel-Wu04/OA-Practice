import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestRunResult } from '@lp/shared';
import type { ValidationRunOptions } from '../../src/scenarios/validate';

export const TOY_DIR = fileURLToPath(new URL('../../../fixtures/scenarios/toy', import.meta.url));

const tmpDirs: string[] = [];

export async function makeTmp(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-scenarios-test-'));
  tmpDirs.push(dir);
  return dir;
}

export async function removeTmpDirs(): Promise<void> {
  await Promise.all(tmpDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
}

/** Copies the toy scenario to `<tmp>/scenarios/toy` without node_modules and adds a placeholder jest. */
export async function makeToyRoot(): Promise<{ tmp: string; scenariosDir: string; toyDir: string }> {
  const tmp = await makeTmp();
  const scenariosDir = path.join(tmp, 'scenarios');
  const toyDir = path.join(scenariosDir, 'toy');
  await fs.cp(TOY_DIR, toyDir, { recursive: true, filter: (src) => path.basename(src) !== 'node_modules' });
  const placeholder = path.join(toyDir, 'starter', 'node_modules', 'jest', 'bin', 'jest.js');
  await fs.mkdir(path.dirname(placeholder), { recursive: true });
  await fs.writeFile(placeholder, '');
  return { tmp, scenariosDir, toyDir };
}

export function runResult(passed: number, failed: number): TestRunResult {
  const total = passed + failed;
  const tests = Array.from({ length: total }, (_, i) => ({
    id: `tests/tasks.test.js > test ${i + 1}`,
    file: 'tests/tasks.test.js',
    name: `test ${i + 1}`,
    status: i < passed ? ('passed' as const) : ('failed' as const),
  }));
  return { completed: true, timedOut: false, passed, failed, skipped: 0, total, durationMs: 5, tests, suiteErrors: [], output: '' };
}

/**
 * A stand-in for the real runner that looks at the copy it was given.
 * Hidden tests present: 7 pass if the app is fixed, else 5 pass and 2 fail.
 * No hidden tests: 4 pass if the app is fixed, else 1 passes and 3 fail.
 */
export function makeFakeRun() {
  const cwds: string[] = [];
  const run = async (o: ValidationRunOptions): Promise<TestRunResult> => {
    cwds.push(o.cwd);
    const hidden = await fs.stat(path.join(o.cwd, 'tests', 'tasks.hidden.test.js')).then(
      () => true,
      () => false,
    );
    const app = await fs.readFile(path.join(o.cwd, 'src', 'app.js'), 'utf8');
    const fixed = app.includes('Number(req.params.id)');
    if (hidden) return fixed ? runResult(7, 0) : runResult(5, 2);
    return fixed ? runResult(4, 0) : runResult(1, 3);
  };
  return { run, cwds };
}
