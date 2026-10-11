import fs from 'node:fs/promises';
import path from 'node:path';
import { SCENARIO_LAYOUT, type ScenarioListItem } from '@lp/shared';
import { errorCode, errorMessage, isDirectory } from './fsutil';
import { parseManifest, type ParseResult } from './manifest';
import type { LoadedScenario } from './types';

/** Reads and validates `<scenarioDir>/scenario.json`; the folder name is the expected id. */
export async function readManifestFile(scenarioDir: string): Promise<ParseResult> {
  const dir = path.resolve(scenarioDir);
  let raw: string;
  try {
    raw = await fs.readFile(path.join(dir, SCENARIO_LAYOUT.manifest), 'utf8');
  } catch (err) {
    if (errorCode(err) === 'ENOENT') return { ok: false, problem: `${SCENARIO_LAYOUT.manifest} is missing.` };
    return { ok: false, problem: `${SCENARIO_LAYOUT.manifest} could not be read: ${errorMessage(err)}` };
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    return { ok: false, problem: `${SCENARIO_LAYOUT.manifest} is not valid JSON: ${errorMessage(err)}` };
  }
  return parseManifest(json, path.basename(dir));
}

export async function loadScenario(scenarioDir: string): Promise<LoadedScenario> {
  const dir = path.resolve(scenarioDir);
  const parsed = await readManifestFile(dir);
  if (!parsed.ok) throw new Error(parsed.problem);
  return { dir, manifest: parsed.manifest };
}

async function toListItem(scenariosDir: string, folderName: string): Promise<ScenarioListItem> {
  const parsed = await readManifestFile(path.join(scenariosDir, folderName));
  if (!parsed.ok) {
    // `profile` is required by the type; the UI must look at `valid` before trusting it.
    return {
      id: folderName,
      title: folderName,
      profile: 'amazon-oa',
      summary: '',
      timeLimitMinutes: 0,
      stageCount: 0,
      kind: 'practice',
      valid: false,
      problem: parsed.problem,
    };
  }
  const m = parsed.manifest;
  return {
    id: m.id,
    title: m.title,
    profile: m.profile,
    summary: m.summary,
    timeLimitMinutes: m.timeLimitMinutes,
    stageCount: m.stages.length,
    kind: m.kind,
    // Topics are shown only on learning cards: on a practice card they would hint at the bugs.
    ...(m.kind === 'learning' ? { topics: m.topics } : {}),
    valid: true,
  };
}

export async function listScenarios(scenariosDir: string): Promise<ScenarioListItem[]> {
  let entries;
  try {
    entries = await fs.readdir(scenariosDir, { withFileTypes: true });
  } catch (err) {
    if (errorCode(err) === 'ENOENT' || errorCode(err) === 'ENOTDIR') return [];
    throw err;
  }
  const folders: string[] = [];
  for (const entry of entries) {
    const isDir =
      entry.isDirectory() || (entry.isSymbolicLink() && (await isDirectory(path.join(scenariosDir, entry.name))));
    if (isDir) folders.push(entry.name);
  }
  const items = await Promise.all(folders.map((name) => toListItem(scenariosDir, name)));
  return items.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
