import fs from 'node:fs/promises';
import path from 'node:path';
import { SCENARIO_LAYOUT } from '@lp/shared';
import { errorCode, isFile } from './fsutil';

export interface BundledInstall {
  id: string;
  action: 'copied' | 'skipped';
}

const TEMP_ROOT_NAME = '.scenarios-installing';

/** Ids of the real, non-hidden folders in `sourceDir` that hold a manifest, in ascending order. */
async function findSourceIds(sourceDir: string): Promise<string[]> {
  let entries;
  try {
    entries = await fs.readdir(sourceDir, { withFileTypes: true });
  } catch (err) {
    if (errorCode(err) === 'ENOENT') throw new Error(`No bundled scenarios found at ${sourceDir}`);
    throw err;
  }
  const ids: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    if (await isFile(path.join(sourceDir, entry.name, SCENARIO_LAYOUT.manifest))) ids.push(entry.name);
  }
  if (ids.length === 0) throw new Error(`No bundled scenarios found at ${sourceDir}`);
  return ids.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

async function pathTaken(p: string): Promise<boolean> {
  try {
    await fs.lstat(p);
    return true;
  } catch {
    return false;
  }
}

async function copyOne(source: string, scenariosDir: string, tempRoot: string, id: string): Promise<void> {
  const dest = path.join(scenariosDir, id);
  const temp = path.join(tempRoot, id);
  const root = path.resolve(source);
  try {
    await fs.mkdir(scenariosDir, { recursive: true });
    await fs.rm(temp, { recursive: true, force: true });
    await fs.cp(root, temp, {
      recursive: true,
      filter: (from) => from === root || path.basename(from) !== 'node_modules',
    });
    await fs.rename(temp, dest);
  } catch (err) {
    await fs.rm(temp, { recursive: true, force: true });
    throw err;
  }
}

/**
 * Copies each bundled scenario `<sourceDir>/<id>/` (without `node_modules`) to `<scenariosDir>/<id>/`.
 * An id that already has anything at its destination is skipped and left untouched.
 * Each copy is built in a folder beside `scenariosDir` and renamed into place, so a failed copy
 * never leaves a half-copied scenario in the folder the server lists.
 */
export async function copyBundledScenarios(sourceDir: string, scenariosDir: string): Promise<BundledInstall[]> {
  const tempRoot = path.join(path.dirname(path.resolve(scenariosDir)), TEMP_ROOT_NAME);
  try {
    const ids = await findSourceIds(sourceDir);
    const results: BundledInstall[] = [];
    for (const id of ids) {
      if (await pathTaken(path.join(scenariosDir, id))) {
        results.push({ id, action: 'skipped' });
        continue;
      }
      await copyOne(path.join(sourceDir, id), scenariosDir, tempRoot, id);
      results.push({ id, action: 'copied' });
    }
    return results;
  } finally {
    try {
      await fs.rmdir(tempRoot);
    } catch (err) {
      if (errorCode(err) !== 'ENOENT' && errorCode(err) !== 'ENOTEMPTY') throw err;
    }
  }
}
