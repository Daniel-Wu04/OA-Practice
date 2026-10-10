import fs from 'node:fs/promises';
import path from 'node:path';
import { SCENARIO_LAYOUT } from '@lp/shared';
import { errorCode } from './fsutil';
import type { LoadedScenario } from './types';

/** `destDir` must not exist, or must be an empty directory. */
async function assertDestFree(destDir: string): Promise<void> {
  let stat;
  try {
    stat = await fs.lstat(destDir);
  } catch (err) {
    if (errorCode(err) === 'ENOENT') return;
    throw err;
  }
  if (!stat.isDirectory()) throw new Error(`Destination exists and is not a directory: ${destDir}`);
  if ((await fs.readdir(destDir)).length > 0) throw new Error(`Destination is not empty: ${destDir}`);
}

async function copyWithoutNodeModules(src: string, dest: string): Promise<void> {
  const root = path.resolve(src);
  await fs.mkdir(dest, { recursive: true });
  await fs.cp(root, dest, {
    recursive: true,
    filter: (from) => from === root || path.basename(from) !== 'node_modules',
  });
}

/** Every copy shares the scenario's one installed `node_modules` through a symlink. */
async function linkNodeModules(destDir: string, scenario: LoadedScenario): Promise<void> {
  const target = path.join(path.resolve(scenario.dir), SCENARIO_LAYOUT.starter, 'node_modules');
  await fs.symlink(target, path.join(destDir, 'node_modules'), 'dir');
}

export async function createWorkspace(scenario: LoadedScenario, destDir: string): Promise<void> {
  await assertDestFree(destDir);
  await copyWithoutNodeModules(path.join(scenario.dir, SCENARIO_LAYOUT.starter), destDir);
  await linkNodeModules(destDir, scenario);
}

export async function prepareFinalRun(
  workspaceDir: string,
  scenario: LoadedScenario,
  destDir: string,
): Promise<void> {
  await assertDestFree(destDir);
  await copyWithoutNodeModules(workspaceDir, destDir);
  await fs.cp(path.join(scenario.dir, SCENARIO_LAYOUT.hiddenTests), destDir, { recursive: true, force: true });
  await linkNodeModules(destDir, scenario);
}
