import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { TestRunResult, ValidationReport } from '@lp/shared';
import { validateScenario } from '../../src/scenarios/index';
import type { ValidationRunFn } from '../../src/scenarios/validate';
import { makeFakeRun, makeToyRoot, removeTmpDirs, runResult } from './helpers';

afterEach(removeTmpDirs);

const NAMES = ['manifest', 'layout', 'deps', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes', 'hints'];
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
  it('passes all 8 checks on the toy scenario', async () => {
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

  it('fails manifest on an id mismatch and skips checks 4-8', async () => {
    const { toyDir } = await makeToyRoot();
    const file = path.join(toyDir, 'scenario.json');
    const json = JSON.parse(await fs.readFile(file, 'utf8'));
    await fs.writeFile(file, JSON.stringify({ ...json, id: 'other' }));
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(report.ok).toBe(false);
    expect(check(report, 'manifest').detail).toMatch(/"id"/);
    expect(failedNames(report)).toEqual(['manifest', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes', 'hints']);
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

  it('fails layout without reference/ and skips checks 4-8', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.rm(path.join(toyDir, 'reference'), { recursive: true });
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(failedNames(report)).toEqual(['layout', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes', 'hints']);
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

  it('fails deps without starter/node_modules/jest and skips checks 4-8', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.rm(path.join(toyDir, 'starter', 'node_modules'), { recursive: true });
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(failedNames(report)).toEqual(['deps', 'tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes', 'hints']);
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

// ---------------------------------------------------------------- check 8: hints

/** The ids the real jest runner gives the toy's seven reference tests. */
const TOY_TEST_IDS = [
  'tests/tasks.test.js > tasks API GET /tasks returns an empty list at first',
  'tests/tasks.test.js > tasks API POST /tasks creates a task and returns 201',
  'tests/tasks.test.js > tasks API GET /tasks/:id returns the task',
  'tests/tasks.test.js > tasks API GET /tasks/:id returns 404 for a missing task',
  'tests/tasks.hidden.test.js > tasks API (hidden) POST /tasks without a title returns 400',
  'tests/tasks.hidden.test.js > tasks API (hidden) GET /tasks?completed=false returns only open tasks',
  'tests/tasks.hidden.test.js > tasks API (hidden) GET /tasks/abc returns 404',
];

/** The fake runner, with the toy's real test ids instead of "test N". */
function makeToyIdRun(): ValidationRunFn {
  const { run } = makeFakeRun();
  return async (o) => {
    const r = await run(o);
    return { ...r, tests: r.tests.map((t, i) => ({ ...t, id: TOY_TEST_IDS[i] ?? t.id })) };
  };
}

function bug(id: string, topic: string, tests: string[]) {
  return { id, topic, hints: ['Nudge.', 'Where.', 'Fix.'], tests };
}

async function writeHints(toyDir: string, bugs: unknown[]) {
  await fs.writeFile(path.join(toyDir, 'hints.json'), JSON.stringify({ schemaVersion: 1, bugs }));
}

async function makeLearning(toyDir: string) {
  const file = path.join(toyDir, 'scenario.json');
  const json = JSON.parse(await fs.readFile(file, 'utf8'));
  await fs.writeFile(file, JSON.stringify({ ...json, kind: 'learning', topics: ['rest-contracts', 'validation-guards'] }));
}

const TWO_BUGS = [
  bug('wrong-status', 'rest-contracts', [TOY_TEST_IDS[1] as string]),
  bug('missing-title', 'validation-guards', [TOY_TEST_IDS[4] as string, TOY_TEST_IDS[2] as string]),
];

describe('validateScenario check 8: hints', () => {
  it('is ok for a practice scenario without hints.json', async () => {
    const { toyDir } = await makeToyRoot();
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(check(report, 'hints')).toEqual({ name: 'hints', ok: true, detail: 'No hints.json (optional for practice scenarios).' });
    expect(report.ok).toBe(true);
  });

  it('is ok for a practice scenario with a valid hints.json of one bug', async () => {
    const { toyDir } = await makeToyRoot();
    await writeHints(toyDir, [bug('wrong-status', 'rest-contracts', [TOY_TEST_IDS[1] as string])]);
    const report = await validateScenario(toyDir, makeToyIdRun());
    expect(check(report, 'hints')).toEqual({ name: 'hints', ok: true, detail: '1 bug with 3 hint levels each; all 1 listed test exists.' });
  });

  it('is bad for a learning scenario without hints.json', async () => {
    const { toyDir } = await makeToyRoot();
    await makeLearning(toyDir);
    const report = await validateScenario(toyDir, makeFakeRun().run);
    expect(failedNames(report)).toEqual(['hints']);
    expect(check(report, 'hints').detail).toBe('A learning scenario needs hints.json.');
    expect(report.ok).toBe(false);
  });

  it('is ok for a learning scenario with two valid bugs whose tests are real toy test ids', async () => {
    const { toyDir } = await makeToyRoot();
    await makeLearning(toyDir);
    await writeHints(toyDir, TWO_BUGS);
    const report = await validateScenario(toyDir, makeToyIdRun());
    expect(report.checks.filter((c) => !c.ok)).toEqual([]);
    expect(check(report, 'hints').detail).toBe('2 bugs with 3 hint levels each; all 3 listed tests exist.');
    expect(report.ok).toBe(true);
  });

  it('is bad for a learning scenario with one bug', async () => {
    const { toyDir } = await makeToyRoot();
    await makeLearning(toyDir);
    await writeHints(toyDir, TWO_BUGS.slice(0, 1));
    const report = await validateScenario(toyDir, makeToyIdRun());
    expect(failedNames(report)).toEqual(['hints']);
    expect(check(report, 'hints').detail).toBe('A learning scenario needs 2–3 bugs in hints.json (found 1).');
  });

  it('is bad for a learning scenario with four bugs', async () => {
    const { toyDir } = await makeToyRoot();
    await makeLearning(toyDir);
    await writeHints(toyDir, [
      bug('one', 'rest-contracts', [TOY_TEST_IDS[1] as string]),
      bug('two', 'validation-guards', [TOY_TEST_IDS[4] as string]),
      bug('three', 'types-coercion', [TOY_TEST_IDS[2] as string]),
      bug('four', 'logic-slips', [TOY_TEST_IDS[3] as string]),
    ]);
    const report = await validateScenario(toyDir, makeToyIdRun());
    expect(failedNames(report)).toEqual(['hints']);
    expect(check(report, 'hints').detail).toBe('A learning scenario needs 2–3 bugs in hints.json (found 4).');
  });

  it('is bad when a listed test id is not in the reference run', async () => {
    const { toyDir } = await makeToyRoot();
    await writeHints(toyDir, [bug('wrong-status', 'rest-contracts', [TOY_TEST_IDS[1] as string, 'tests/tasks.test.js > nope'])]);
    const report = await validateScenario(toyDir, makeToyIdRun());
    expect(failedNames(report)).toEqual(['hints']);
    expect(check(report, 'hints').detail).toBe('Unknown test ids in hints.json: tests/tasks.test.js > nope.');
  });

  it('lists at most 3 unknown test ids', async () => {
    const { toyDir } = await makeToyRoot();
    await writeHints(toyDir, [bug('wrong-status', 'rest-contracts', ['u1', 'u2', 'u3', 'u4', 'u5'])]);
    const report = await validateScenario(toyDir, makeToyIdRun());
    const detail = check(report, 'hints').detail;
    expect(detail).toBe('Unknown test ids in hints.json: u1, u2, u3 and 2 more.');
    expect(detail).not.toContain('u4');
  });

  it('is bad with the parse problem when hints.json is invalid', async () => {
    const { toyDir } = await makeToyRoot();
    await writeHints(toyDir, [{ ...bug('wrong-status', 'workflow', ['x > y']) }]);
    const report = await validateScenario(toyDir, makeToyIdRun());
    expect(failedNames(report)).toEqual(['hints']);
    expect(check(report, 'hints').detail).toMatch(/bugs\[0\] \("wrong-status"\).*workflow/);
  });

  it('is bad when hints.json is not valid JSON', async () => {
    const { toyDir } = await makeToyRoot();
    await fs.writeFile(path.join(toyDir, 'hints.json'), '{ not json');
    const report = await validateScenario(toyDir, makeToyIdRun());
    expect(failedNames(report)).toEqual(['hints']);
    expect(check(report, 'hints').detail).toMatch(/hints\.json is not valid JSON/);
  });

  it('cannot check hint tests when the reference run did not complete', async () => {
    const { toyDir } = await makeToyRoot();
    await writeHints(toyDir, [bug('wrong-status', 'rest-contracts', [TOY_TEST_IDS[1] as string])]);
    const run = makeToyIdRun();
    const report = await validateScenario(toyDir, async (o) => {
      const r = await run(o);
      if (path.basename(o.cwd) !== 'reference') return r;
      return { ...r, completed: false, error: 'jest missing' } satisfies TestRunResult;
    });
    expect(check(report, 'hints').detail).toBe('Cannot check hint tests: the reference run did not complete.');
    expect(check(report, 'hints').ok).toBe(false);
  });

  it('cannot check hint tests when the reference run could not be started', async () => {
    const { toyDir } = await makeToyRoot();
    await writeHints(toyDir, [bug('wrong-status', 'rest-contracts', [TOY_TEST_IDS[1] as string])]);
    const run = makeToyIdRun();
    const report = await validateScenario(toyDir, async (o) => {
      if (path.basename(o.cwd) === 'reference') throw new Error('boom');
      return run(o);
    });
    expect(check(report, 'hints').detail).toBe('Cannot check hint tests: the reference run did not complete.');
  });

  it('is skipped, not run, when check 1 fails', async () => {
    const { toyDir } = await makeToyRoot();
    // A learning manifest with no topics fails check 1 even though hints.json is fine.
    const file = path.join(toyDir, 'scenario.json');
    const json = JSON.parse(await fs.readFile(file, 'utf8'));
    await fs.writeFile(file, JSON.stringify({ ...json, kind: 'learning' }));
    await writeHints(toyDir, TWO_BUGS);
    const { run, cwds } = makeFakeRun();
    const report = await validateScenario(toyDir, run);
    expect(check(report, 'manifest').detail).toBe('A learning scenario must list at least one topic.');
    expect(check(report, 'hints')).toEqual({ name: 'hints', ok: false, detail: SKIPPED });
    expect(cwds).toEqual([]);
  });
});
