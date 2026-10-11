import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  SCENARIO_LAYOUT,
  type ScenarioManifest,
  type TestRunResult,
  type ValidationCheck,
  type ValidationReport,
} from '@lp/shared';
import { readManifestFile } from './catalog';
import { walkFiles } from './files';
import { errorCode, errorMessage, exists, isDirectory, isFile } from './fsutil';
import { readHintsFile } from './hints';
import { safeJoin } from './paths';
import type { LoadedScenario } from './types';
import { createWorkspace, prepareFinalRun } from './workspace';

/** Structurally the same as the runner's `RunTestsOptions`; declared here so Track 2 never imports the runner. */
export interface ValidationRunOptions {
  cwd: string;
  testRunner: 'jest';
  testPaths?: string[];
  timeoutMs?: number;
  cpuSeconds?: number;
}
export type ValidationRunFn = (o: ValidationRunOptions) => Promise<TestRunResult>;

const SKIPPED = 'skipped: earlier check failed';
const LATER_CHECKS = ['tests-unchanged', 'hidden-not-in-starter', 'starter-fails', 'reference-passes', 'hints'] as const;

const ok = (name: string, detail: string): ValidationCheck => ({ name, ok: true, detail });
const bad = (name: string, detail: string): ValidationCheck => ({ name, ok: false, detail });
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
const listSome = (items: string[]) =>
  items.length > 5 ? `${items.slice(0, 5).join(', ')} and ${items.length - 5} more` : items.join(', ');

async function checkManifest(dir: string): Promise<{ check: ValidationCheck; manifest?: ScenarioManifest }> {
  const parsed = await readManifestFile(dir);
  if (!parsed.ok) return { check: bad('manifest', parsed.problem) };
  const manifest = parsed.manifest;
  let taskPath: string;
  try {
    taskPath = safeJoin(path.join(dir, SCENARIO_LAYOUT.starter), manifest.taskFile);
  } catch {
    return { check: bad('manifest', `taskFile "${manifest.taskFile}" is not a valid relative path.`), manifest };
  }
  if (!(await isFile(taskPath))) {
    return { check: bad('manifest', `taskFile "${manifest.taskFile}" does not exist in starter/.`), manifest };
  }
  const detail = `Manifest "${manifest.id}" is valid (${manifest.profile}, ${count(manifest.stages.length, 'stage')}, ${manifest.timeLimitMinutes} min).`;
  return { check: ok('manifest', detail), manifest };
}

async function checkLayout(dir: string): Promise<ValidationCheck> {
  const L = SCENARIO_LAYOUT;
  const missing: string[] = [];
  if (!(await isDirectory(path.join(dir, L.starter)))) missing.push(`${L.starter}/`);
  if (!(await isDirectory(path.join(dir, L.reference)))) missing.push(`${L.reference}/`);
  const hiddenDir = path.join(dir, L.hiddenTests);
  const hiddenExists = await isDirectory(hiddenDir);
  if (!hiddenExists) missing.push(`${L.hiddenTests}/`);
  if (!(await isFile(path.join(dir, L.notes)))) missing.push(L.notes);
  if (missing.length > 0) return bad('layout', `Missing ${missing.join(', ')}.`);

  const hiddenTests = (await walkFiles(hiddenDir)).filter((f) => f.endsWith('.test.js'));
  if (hiddenTests.length === 0) return bad('layout', `${L.hiddenTests}/ holds no *.test.js file.`);
  return ok('layout', `starter/, reference/, ${L.hiddenTests}/ (${count(hiddenTests.length, 'test file')}) and ${L.notes} are present.`);
}

async function checkDeps(dir: string): Promise<ValidationCheck> {
  const jest = path.join(dir, SCENARIO_LAYOUT.starter, 'node_modules', 'jest');
  if (await exists(jest)) return ok('deps', 'starter/node_modules/jest is installed.');
  return bad('deps', 'starter/node_modules/jest is missing; run npm install in starter/.');
}

async function readOrNull(p: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(p);
  } catch (err) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(errorCode(err) ?? '')) return null;
    throw err;
  }
}

async function checkTestsUnchanged(scenario: LoadedScenario): Promise<ValidationCheck> {
  const starter = path.join(scenario.dir, SCENARIO_LAYOUT.starter);
  const reference = path.join(scenario.dir, SCENARIO_LAYOUT.reference);
  const entries = [...new Set([...scenario.manifest.visibleTestPaths, ...scenario.manifest.readOnlyPaths])];
  const files = new Set<string>();
  try {
    for (const entry of entries) {
      if (!entry.endsWith('/')) {
        safeJoin(starter, entry);
        files.add(entry);
        continue;
      }
      const sub = entry.slice(0, -1);
      for (const side of [starter, reference]) {
        const abs = safeJoin(side, sub);
        if (await isDirectory(abs)) for (const f of await walkFiles(abs)) files.add(`${sub}/${f}`);
      }
    }
    const differing: string[] = [];
    let compared = 0;
    for (const f of [...files].sort()) {
      const [a, b] = await Promise.all([readOrNull(safeJoin(starter, f)), readOrNull(safeJoin(reference, f))]);
      if (a === null && b === null) continue;
      compared += 1;
      if (a === null || b === null || !a.equals(b)) differing.push(f);
    }
    if (differing.length > 0) {
      return bad(
        'tests-unchanged',
        `${count(differing.length, 'protected file')} differ between starter and reference: ${listSome(differing)}.`,
      );
    }
    return ok('tests-unchanged', `${count(compared, 'protected file')} are byte-identical in starter and reference.`);
  } catch (err) {
    return bad('tests-unchanged', `Could not compare the protected files: ${errorMessage(err)}`);
  }
}

async function checkHiddenNotInStarter(dir: string): Promise<ValidationCheck> {
  const hiddenDir = path.join(dir, SCENARIO_LAYOUT.hiddenTests);
  const starter = path.join(dir, SCENARIO_LAYOUT.starter);
  const clashes: string[] = [];
  const hidden = await walkFiles(hiddenDir);
  for (const rel of hidden) {
    if (await exists(safeJoin(starter, rel))) clashes.push(rel);
  }
  if (clashes.length > 0) {
    return bad('hidden-not-in-starter', `${count(clashes.length, 'hidden test path')} already exist in starter/: ${listSome(clashes)}.`);
  }
  return ok('hidden-not-in-starter', `None of the ${count(hidden.length, 'hidden test file')} exist in starter/.`);
}

type RunOutcome = { result: TestRunResult } | { error: string };

/** Runs the tests in a temp copy and removes the copy afterwards (symlinks are unlinked, never followed). */
async function runInTempCopy(
  label: string,
  prepare: (copyDir: string) => Promise<void>,
  run: ValidationRunFn,
): Promise<RunOutcome> {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'lp-validate-'));
  try {
    const cwd = path.join(tmp, label);
    await prepare(cwd);
    return { result: await run({ cwd, testRunner: 'jest' }) };
  } catch (err) {
    return { error: errorMessage(err) };
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

/** The usable result of a run, or a sentence fragment saying why there is none. */
function usableRun(outcome: RunOutcome, where: string): { result: TestRunResult } | { problem: string } {
  if ('error' in outcome) return { problem: `The test run on ${where} could not be started (${outcome.error}).` };
  const r = outcome.result;
  if (!r.completed) {
    return { problem: `The test run on ${where} did not complete (${r.timedOut ? 'timed out' : (r.error ?? 'no results')}).` };
  }
  if (r.suiteErrors.length > 0) {
    return { problem: `${count(r.suiteErrors.length, 'test file')} failed to load on ${where} (${r.suiteErrors[0]?.file}).` };
  }
  return { result: r };
}

function checkStarterFails(outcome: RunOutcome): ValidationCheck {
  const usable = usableRun(outcome, 'the starter');
  if ('problem' in usable) return bad('starter-fails', usable.problem);
  const r = usable.result;
  if (r.failed === 0) {
    return bad('starter-fails', `All ${count(r.total, 'visible test')} already pass on the starter, so there is nothing to fix.`);
  }
  return ok('starter-fails', `${r.failed} of ${count(r.total, 'visible test')} fail on the starter.`);
}

function checkReferencePasses(outcome: RunOutcome, visibleTotal: number): ValidationCheck {
  const usable = usableRun(outcome, 'the reference');
  if ('problem' in usable) return bad('reference-passes', usable.problem);
  const r = usable.result;
  if (r.failed > 0) return bad('reference-passes', `${r.failed} of ${count(r.total, 'test')} fail on the reference.`);
  if (r.total <= visibleTotal) {
    return bad(
      'reference-passes',
      `The reference run has ${count(r.total, 'test')}, no more than the ${visibleTotal} visible, so the hidden tests did not run.`,
    );
  }
  return ok('reference-passes', `All ${r.total} tests pass on the reference (${visibleTotal} visible, ${r.total - visibleTotal} hidden).`);
}

async function checkHints(dir: string, manifest: ScenarioManifest, referenceRun: TestRunResult | undefined): Promise<ValidationCheck> {
  const file = SCENARIO_LAYOUT.hints;
  const read = await readHintsFile(dir);
  if (!read.present) {
    return manifest.kind === 'learning'
      ? bad('hints', `A learning scenario needs ${file}.`)
      : ok('hints', `No ${file} (optional for practice scenarios).`);
  }
  if (!read.result.ok) return bad('hints', read.result.problem);
  const { bugs } = read.result.hints;
  if (manifest.kind === 'learning' && (bugs.length < 2 || bugs.length > 3)) {
    return bad('hints', `A learning scenario needs 2–3 bugs in ${file} (found ${bugs.length}).`);
  }
  if (!referenceRun?.completed) return bad('hints', 'Cannot check hint tests: the reference run did not complete.');
  const known = new Set(referenceRun.tests.map((t) => t.id));
  const listed = [...new Set(bugs.flatMap((b) => b.tests))];
  const unknown = listed.filter((id) => !known.has(id));
  if (unknown.length > 0) {
    const more = unknown.length > 3 ? ` and ${unknown.length - 3} more` : '';
    return bad('hints', `Unknown test ids in ${file}: ${unknown.slice(0, 3).join(', ')}${more}.`);
  }
  return ok(
    'hints',
    `${count(bugs.length, 'bug')} with 3 hint levels each; all ${listed.length} listed ${listed.length === 1 ? 'test exists' : 'tests exist'}.`,
  );
}

export async function validateScenario(scenarioDir: string, run: ValidationRunFn): Promise<ValidationReport> {
  const dir = path.resolve(scenarioDir);
  // Checks 1-3 always run so the author sees every structural problem at once.
  const manifestResult = await checkManifest(dir);
  const checks: ValidationCheck[] = [manifestResult.check, await checkLayout(dir), await checkDeps(dir)];
  const manifest = manifestResult.manifest;
  const report: ValidationReport = { scenarioId: manifest?.id ?? path.basename(dir), ok: false, checks };

  if (!manifest || checks.some((c) => !c.ok)) {
    for (const name of LATER_CHECKS) checks.push(bad(name, SKIPPED));
    return report;
  }

  const scenario: LoadedScenario = { dir, manifest };
  checks.push(await checkTestsUnchanged(scenario));
  checks.push(await checkHiddenNotInStarter(dir));

  const starterOutcome = await runInTempCopy('starter', (copy) => createWorkspace(scenario, copy), run);
  if ('result' in starterOutcome) report.starterRun = starterOutcome.result;
  checks.push(checkStarterFails(starterOutcome));

  const referenceOutcome = await runInTempCopy(
    'reference',
    (copy) => prepareFinalRun(path.join(dir, SCENARIO_LAYOUT.reference), scenario, copy),
    run,
  );
  if ('result' in referenceOutcome) report.referenceRun = referenceOutcome.result;
  checks.push(checkReferencePasses(referenceOutcome, report.starterRun?.total ?? 0));
  checks.push(await checkHints(dir, manifest, report.referenceRun));

  report.ok = checks.every((c) => c.ok);
  return report;
}
