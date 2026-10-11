import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_SESSION_SETTINGS,
  type CreateSessionResponse,
  type ScenarioKind,
  type SessionMode,
  type SessionSettings,
} from '@lp/shared';
import { createWorkspace } from '../scenarios';
import { badRequest, conflict, isRecord } from './errors';
import { loadScenarioById, starterDir } from './scenario';
import type { PracticeServices } from './services';
import { workspaceDir } from './session';
import { getSessionView } from './view';

const MAX_MODEL_CHARS = 100;
const MODES: readonly SessionMode[] = ['learn', 'practice', 'test'];
/** D33: Learn mode always has the unreliable junior, at this flaw rate. */
const LEARN_FLAW_RATE = 0.5;

/** `defaults` (DEFAULT_SESSION_SETTINGS unless given) with the known, valid fields of `raw` merged over it. */
export function parseSettings(raw: unknown, defaults: SessionSettings = DEFAULT_SESSION_SETTINGS): SessionSettings {
  const settings = { ...defaults };
  if (raw === undefined) return settings;
  if (!isRecord(raw)) throw badRequest('settings must be an object');
  const { mode, juniorModel, unreliable, flawRate } = raw;
  if (mode !== undefined) {
    const known = MODES.find((m) => m === mode);
    if (known === undefined) throw badRequest(`settings.mode must be one of ${MODES.join(', ')}`);
    settings.mode = known;
  }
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

/**
 * The mode rules (PLAN.md D30, D31, D33, D54): learning scenarios run only in Learn mode, which forces the
 * unreliable junior at LEARN_FLAW_RATE; practice scenarios run in Practice or Test mode (Test by default),
 * keeping the client's `unreliable` / `flawRate`.
 */
function settingsForMode(settings: SessionSettings, kind: ScenarioKind): SessionSettings {
  if (kind === 'learning') {
    if (settings.mode !== undefined && settings.mode !== 'learn') throw badRequest('Learning scenarios run in Learn mode.');
    return { ...settings, mode: 'learn', unreliable: true, flawRate: LEARN_FLAW_RATE };
  }
  if (settings.mode === 'learn') throw badRequest('Learn mode needs a learning scenario.');
  return { ...settings, mode: settings.mode ?? 'test' };
}

export async function createSession(services: PracticeServices, body: unknown): Promise<CreateSessionResponse> {
  const input = isRecord(body) ? body : {};
  // A real provider needs a real model id; the fake one keeps `fake-junior`.
  const defaults =
    services.provider.name === 'fake'
      ? DEFAULT_SESSION_SETTINGS
      : { ...DEFAULT_SESSION_SETTINGS, juniorModel: services.juniorModel };
  const parsed = parseSettings(input.settings, defaults);
  const scenario = await loadScenarioById(services.scenariosDir, input.scenarioId);
  const settings = settingsForMode(parsed, scenario.manifest.kind);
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
    // Learn mode has no timer; Practice and Test have a deadline (only Test ends the session at it, D41).
    timed: settings.mode !== 'learn',
  });
  await createWorkspace(scenario, workspaceDir(services, summary.sessionId));
  return { session: await getSessionView(services, summary.sessionId) };
}
