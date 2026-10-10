import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_SESSION_SETTINGS, type CreateSessionResponse, type SessionSettings } from '@lp/shared';
import { createWorkspace } from '../scenarios';
import { badRequest, conflict, isRecord } from './errors';
import { loadScenarioById, starterDir } from './scenario';
import type { PracticeServices } from './services';
import { workspaceDir } from './session';
import { getSessionView } from './view';

const MAX_MODEL_CHARS = 100;

/** `defaults` (DEFAULT_SESSION_SETTINGS unless given) with the known, valid fields of `raw` merged over it. */
export function parseSettings(raw: unknown, defaults: SessionSettings = DEFAULT_SESSION_SETTINGS): SessionSettings {
  const settings = { ...defaults };
  if (raw === undefined) return settings;
  if (!isRecord(raw)) throw badRequest('settings must be an object');
  const { juniorModel, unreliable, flawRate } = raw;
  if (juniorModel !== undefined) {
    if (typeof juniorModel !== 'string' || juniorModel.trim() === '' || juniorModel.length > MAX_MODEL_CHARS) {
      throw badRequest(`settings.juniorModel must be a non-empty string of at most ${MAX_MODEL_CHARS} characters`);
    }
    settings.juniorModel = juniorModel;
  }
  if (unreliable !== undefined) {
    if (typeof unreliable !== 'boolean') throw badRequest('settings.unreliable must be a boolean');
    settings.unreliable = unreliable;
  }
  if (flawRate !== undefined) {
    if (typeof flawRate !== 'number' || !Number.isFinite(flawRate) || flawRate < 0 || flawRate > 1) {
      throw badRequest('settings.flawRate must be a number between 0 and 1');
    }
    settings.flawRate = flawRate;
  }
  return settings;
}

export async function createSession(services: PracticeServices, body: unknown): Promise<CreateSessionResponse> {
  const input = isRecord(body) ? body : {};
  // A real provider needs a real model id; the fake one keeps `fake-junior`.
  const defaults =
    services.provider.name === 'fake'
      ? DEFAULT_SESSION_SETTINGS
      : { ...DEFAULT_SESSION_SETTINGS, juniorModel: services.juniorModel };
  const settings = parseSettings(input.settings, defaults);
  const scenario = await loadScenarioById(services.scenariosDir, input.scenarioId);
  const starter = starterDir(scenario);
  const jest = await fs.stat(path.join(starter, 'node_modules', 'jest')).catch(() => null);
  if (!jest) throw conflict(`Dependencies missing: run npm install in ${starter}`);

  const { manifest } = scenario;
  const firstStage = manifest.stages[0];
  if (!firstStage) throw badRequest(`Scenario "${manifest.id}" has no stages`);
  const summary = await services.store.create({
    scenarioId: manifest.id,
    scenarioTitle: manifest.title,
    profile: manifest.profile,
    timeLimitMinutes: manifest.timeLimitMinutes,
    firstStageId: firstStage.id,
    settings,
    now: services.now(),
  });
  await createWorkspace(scenario, workspaceDir(services, summary.sessionId));
  return { session: await getSessionView(services, summary.sessionId) };
}
