import type { MetricsInput } from '@lp/shared';
import { readFiles, type LoadedScenario } from '../scenarios';
import { readTaskText, referenceDir, starterDir } from './scenario';
import type { PracticeServices } from './services';
import { workspaceDir } from './session';

/** Everything the metrics need, read fresh from the session and its scenario. Final files = the workspace now. */
export async function buildMetricsInput(
  services: PracticeServices,
  sessionId: string,
  scenario: LoadedScenario,
): Promise<MetricsInput> {
  const [events, flaws, taskText, starterFiles, finalFiles, referenceFiles] = await Promise.all([
    services.store.readEvents(sessionId),
    services.store.readFlaws(sessionId),
    readTaskText(scenario),
    readFiles(starterDir(scenario)),
    readFiles(workspaceDir(services, sessionId)),
    readFiles(referenceDir(scenario)),
  ]);
  return { events, flaws, manifest: scenario.manifest, taskText, starterFiles, finalFiles, referenceFiles };
}
