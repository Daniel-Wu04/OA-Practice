import fs from 'node:fs/promises';
import path from 'node:path';
import { SCENARIO_LAYOUT } from '@lp/shared';
import { loadScenario, safeJoin, type LoadedScenario } from '../scenarios';
import { badRequest, PracticeError } from './errors';

const SCENARIO_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** 400 for a non-kebab-case id or an invalid manifest, 404 when the folder does not exist. */
export async function loadScenarioById(scenariosDir: string, id: unknown): Promise<LoadedScenario> {
  if (typeof id !== 'string' || !SCENARIO_ID.test(id)) throw badRequest('scenarioId must be a kebab-case id');
  const dir = safeJoin(scenariosDir, id);
  const stat = await fs.stat(dir).catch(() => null);
  if (!stat?.isDirectory()) throw new PracticeError(404, `Scenario not found: ${id}`);
  try {
    return await loadScenario(dir);
  } catch (err) {
    throw badRequest(`Scenario "${id}" is invalid: ${(err as Error).message}`);
  }
}

export function starterDir(scenario: LoadedScenario): string {
  return path.join(scenario.dir, SCENARIO_LAYOUT.starter);
}

export function referenceDir(scenario: LoadedScenario): string {
  return path.join(scenario.dir, SCENARIO_LAYOUT.reference);
}

/** The starter's task file (manifest.taskFile). */
export function readTaskText(scenario: LoadedScenario): Promise<string> {
  return fs.readFile(safeJoin(starterDir(scenario), scenario.manifest.taskFile), 'utf8');
}

/** The author's planted-bug notes (notes.md). For the grader only; never sent to the client. */
export function readNotes(scenario: LoadedScenario): Promise<string> {
  return fs.readFile(path.join(scenario.dir, SCENARIO_LAYOUT.notes), 'utf8');
}
