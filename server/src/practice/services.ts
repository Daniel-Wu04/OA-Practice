import path from 'node:path';
import type { LLMProvider, TestRunResult } from '@lp/shared';
import { createCardStore, type CardStore } from '../cards/store';
import type { Config } from '../config';
import { createProvider } from '../providers';
import { runTests, type RunTestsOptions } from '../runner';
import { createSessionStore, type SessionStore } from '../sessions';

/** Everything the routes share. Built once per app; tests override pieces (provider, rng, …). */
export interface PracticeServices {
  scenariosDir: string;
  sessionsDir: string;
  /** The one store for `sessionsDir`: two stores on one directory could hand out the same seq. */
  store: SessionStore;
  /** Where the cards progress file lives (`<dataDir>/cards`). */
  cardsDir: string;
  /** The one store for `cardsDir` (the cards section's latest answer per card). */
  cards: CardStore;
  provider: LLMProvider;
  /** Junior model for new sessions when the provider is a real one (config.juniorModel). */
  juniorModel: string;
  /** Model for grading calls (config.graderModel). */
  graderModel: string;
  /** Model for post-session coach calls (config.coachModel). */
  coachModel: string;
  runTests: (opts: RunTestsOptions) => Promise<TestRunResult>;
  rng: () => number;
  now: () => Date;
}

export function createServices(config: Config, overrides: Partial<PracticeServices> = {}): PracticeServices {
  const scenariosDir = overrides.scenariosDir ?? path.join(config.dataDir, 'scenarios');
  const sessionsDir = overrides.sessionsDir ?? path.join(config.dataDir, 'sessions');
  const cardsDir = overrides.cardsDir ?? path.join(config.dataDir, 'cards');
  return {
    scenariosDir,
    sessionsDir,
    store: overrides.store ?? createSessionStore(sessionsDir),
    cardsDir,
    cards: overrides.cards ?? createCardStore(cardsDir),
    provider: overrides.provider ?? createProvider(config),
    juniorModel: overrides.juniorModel ?? config.juniorModel,
    graderModel: overrides.graderModel ?? config.graderModel,
    coachModel: overrides.coachModel ?? config.coachModel,
    runTests: overrides.runTests ?? runTests,
    rng: overrides.rng ?? Math.random,
    now: overrides.now ?? (() => new Date()),
  };
}
