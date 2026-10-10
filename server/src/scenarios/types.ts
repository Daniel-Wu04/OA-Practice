import type { ScenarioManifest } from '@lp/shared';

/** A scenario folder whose manifest has already been validated. `dir` is absolute. */
export interface LoadedScenario {
  dir: string;
  manifest: ScenarioManifest;
}
