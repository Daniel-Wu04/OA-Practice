import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ValidationReport } from '@lp/shared';
import { validateScenario } from '../../src/scenarios/index';
import { makeFakeRun, makeToyRoot, removeTmpDirs, runResult } from './helpers';

afterEach(removeTmpDirs);

const NAMES = ['manifest', 'layout', 'deps', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes'];
const SKIPPED = 'skipped: earlier check failed';

function check(report: ValidationReport, name: string) {
  const found = report.checks.find((c) => c.name === name);
  if (!found) throw new Error(`no check named ${name}`);
  return found;
}

function failedNames(report: ValidationReport): string[] {
  return report.checks.filter((c) => !c.ok).map((c) => c.name);
}

describe('validateScenario', () => {
  it('passes all 7 checks on the toy scenario', async () => {
    const { toyDir } = await makeToyRoot();
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(report.checks.map((c) => c.name)).toEqual(NAMES);
    expect(report.checks.filter((c) => !c.ok)).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.scenarioId).toBe('toy');
    expect(check(report, 'starter-fails').detail).toBe('3 of 4 visible tests fail on the starter.');
    expect(report.starterRun).toMatchObject({ total: 4, failed: 3 });
    expect(report.referenceRun).toMatchObject({ total: 7, failed: 0 });
    expect(cwds).toHaveLength(2);
  });

  it('removes its temp copies and leaves the scenario untouched', async () => {
    const { toyDir } = await makeToyRoot();
    const { run, cwds } = makeFakeRun();
    await validateScenario(toyDir, run);
    for (const cwd of cwds) {
      await expect(fs.stat(cwd)).rejects.toThrow();
      await expect(fs.stat(path.dirname(cwd))).rejects.toThrow();
    }
    // The symlinked node_modules must not have been followed during cleanup.
    expect((await fs.stat(path.join(toyDir, 'starter', 'node_modules', 'jest', 'bin', 'jest.js'))).isFile()).toBe(true);
  });

  it('runs against copies, not the scenario folder, and passes testRunner jest', async () => {
    const { toyDir } = await makeToyRoot();
    const seen: unknown[] = [];
    const { run } = makeFakeRun();
    await validateScenario(toyDir, async (o) => {
      seen.push(o);
      return run(o);
    });
    expect(seen).toHaveLength(2);
    for (const o of seen as { cwd: string; testRunner: string }[]) {
      expect(o.testRunner).toBe('jest');
      expect(o.cwd.startsWith(toyDir)).toBe(false);
    }
  });

  it('fails manifest on an id mismatch and skips checks 4-7', async () => {
    const { toyDir } = await makeToyRoot();
    const file = path.join(toyDir, 'scenario.json');
    const json = JSON.parse(await fs.readFile(file, 'utf8'));
    await fs.writeFile(file, JSON.stringify({ ...json, id: 'other' }));
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(report.ok).toBe(false);
    expect(check(report, 'manifest').detail).toMatch(/"id"/);
    expect(failedNames(report)).toEqual(['manifest', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes']);
    for (const name of NAMES.slice(3)) expect(check(report, name)).toEqual({ name, ok: false, detail: SKIPPED });
    expect(cwds).toEqual([]);
    expect(report.starterRun).toBeUndefined();
  });

  it('fails manifest when the task file is missing from starter/', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.rm(path.join(toyDir, 'starter', 'README.md'));
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(check(report, 'manifest')).toMatchObject({ ok: false });
    expect(check(report, 'manifest').detail).toMatch(/README\.md/);
  });

  it('fails layout without reference/ and skips checks 4-7', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.rm(path.join(toyDir, 'reference'), { recursive: true });
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(failedNames(report)).toEqual(['layout', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes']);
    expect(check(report, 'layout').detail).toContain('reference/');
    expect(check(report, 'tests-unchanged').detail).toBe(SKIPPED);
    expect(cwds).toEqual([]);
  });

  it('fails layout when hidden-tests/ holds no test file', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.rm(path.join(toyDir, 'hidden-tests', 'tests', 'tasks.hidden.test.js'));
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(check(report, 'layout')).toMatchObject({ ok: false });
    expect(check(report, 'layout').detail).toMatch(/\*\.test\.js/);
  });

  it('fails deps without starter/node_modules/jest and skips checks 4-7', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.rm(path.join(toyDir, 'starter', 'node_modules'), { recursive: true });
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(failedNames(report)).toEqual(['deps', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes']);
    expect(check(report, 'deps').detail).toMatch(/npm install/);
    expect(cwds).toEqual([]);
  });

  it('fails tests-unchanged when a reference test was edited', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.appendFile(path.join(toyDir, 'reference', 'tests', 'tasks.test.js'), '// tweaked\n');
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(failedNames(report)).toEqual(['tests-unchanged']);
    expect(check(report, 'tests-unchanged').detail).toContain('tests/tasks.test.js');
    expect(report.ok).toBe(false);
  });

  it('fails tests-unchanged when a read-only file differs', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.appendFile(path.join(toyDir, 'reference', 'README.md'), '\nextra\n');
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(failedNames(report)).toEqual(['tests-unchanged']);
    expect(check(report, 'tests-unchanged').detail).toContain('README.md');
  });

  it('fails hidden-not-in-starter when a hidden test path already exists in starter/', async () => {
    const { toyDir } = await makeToyRoot();
    // Outside the protected paths, so only this check is affected.
    const hidden = path.join(toyDir, 'hidden-tests', 'src', 'extra.hidden.test.js');
    await fs.mkdir(path.dirname(hidden), { recursive: true });
    await fs.writeFile(hidden, '// hidden\n');
    await fs.writeFile(path.join(toyDir, 'starter', 'src', 'extra.hidden.test.js'), '// leaked\n');
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(failedNames(report)).toEqual(['hidden-not-in-starter']);
    expect(check(report, 'hidden-not-in-starter').detail).toContain('src/extra.hidden.test.js');
  });

  it('fails starter-fails when the starter already passes', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.copyFile(path.join(toyDir, 'reference', 'src', 'app.js'), path.join(toyDir, 'starter', 'src', 'app.js'));
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(failedNames(report)).toEqual(['starter-fails']);
    expect(check(report, 'starter-fails').detail).toMatch(/already pass/);
  });

  it('fails reference-passes when the reference is still buggy', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.copyFile(path.join(toyDir, 'starter', 'src', 'app.js'), path.join(toyDir, 'reference', 'src', 'app.js'));
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(failedNames(report)).toEqual(['reference-passes']);
    expect(check(report, 'reference-passes').detail).toBe('2 of 7 tests fail on the reference.');
    expect(report.referenceRun).toMatchObject({ failed: 2 });
  });

  it('fails reference-passes when the hidden tests add no tests', async () => {
    const { toyDir } = await makeToyRoot();
    const report = await validateScenario(toyDir, async () => runResult(4, 0));
    // Starter run (4 passed, 0 failed) also fails starter-fails; the reference total equals the visible total.
    expect(failedNames(report)).toEqual(['starter-fails', 'reference-passes']);
    expect(check(report, 'reference-passes').detail).toMatch(/hidden tests did not run/);
  });

  it('reports suite errors, incomplete runs and thrown runs as failures', async () => {
    const { toyDir } = await makeToyRoot();
    const suiteError = { ...runResult(0, 0), suiteErrors: [{ file: 'tests/tasks.test.js', message: 'SyntaxError' }] };
    const r1 = await validateScenario(toyDir, async () => suiteError);
    expect(check(r1, 'starter-fails').detail).toMatch(/failed to load.*tests\/tasks\.test\.js/);

    const incomplete = { ...runResult(0, 0), completed: false, error: 'jest missing' };
    const r2 = await validateScenario(toyDir, async () => incomplete);
    expect(check(r2, 'starter-fails').detail).toMatch(/did not complete.*jest missing/);

    const r3 = await validateScenario(toyDir, async () => {
      throw new Error('boom');
    });
    expect(check(r3, 'starter-fails').detail).toMatch(/boom/);
    expect(check(r3, 'reference-passes')).toMatchObject({ ok: false });
    expect(r3.ok).toBe(false);
  });
});
