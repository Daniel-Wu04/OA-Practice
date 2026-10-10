import fs from 'node:fs/promises';
import type { FileContentResponse, SaveFileResponse } from '@lp/shared';
import { isReadOnly } from '../scenarios';
import { badRequest, isRecord, PracticeError } from './errors';
import { resolveFile } from './paths';
import { loadScenarioById, starterDir } from './scenario';
import type { PracticeServices } from './services';
import { requireActive, workspaceDir } from './session';

const MAX_FILE_BYTES = 1024 * 1024;

export async function readSessionFile(
  services: PracticeServices,
  sessionId: string,
  relPath: unknown,
  from: 'workspace' | 'starter',
): Promise<FileContentResponse> {
  const summary = await services.store.readSummary(sessionId);
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const root = from === 'workspace' ? workspaceDir(services, sessionId) : starterDir(scenario);
  const file = await resolveFile(root, relPath);
  return {
    path: file.rel,
    content: await fs.readFile(file.abs, 'utf8'),
    readOnly: isReadOnly(file.rel, scenario.manifest),
  };
}

/** Overwrites an existing workspace file. A read-only path is refused (403) and logged as readonly_violation. */
export async function saveSessionFile(
  services: PracticeServices,
  sessionId: string,
  body: unknown,
): Promise<SaveFileResponse> {
  const summary = await requireActive(services, sessionId);
  const input = isRecord(body) ? body : {};
  if (typeof input.content !== 'string') throw badRequest('content must be a string');
  if (Buffer.byteLength(input.content, 'utf8') > MAX_FILE_BYTES) {
    throw new PracticeError(413, 'content must be at most 1 MB');
  }
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const file = await resolveFile(workspaceDir(services, sessionId), input.path);
  if (isReadOnly(file.rel, scenario.manifest)) {
    await services.store.appendClient(sessionId, [
      { type: 'readonly_violation', path: file.rel, at: services.now().toISOString() },
    ]);
    throw new PracticeError(403, `${file.rel} is read-only`);
  }
  await fs.writeFile(file.abs, input.content);
  return { ok: true };
}
