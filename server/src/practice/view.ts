import type { SessionView } from '@lp/shared';
import { listFiles } from '../scenarios';
import { loadScenarioById, readTaskText } from './scenario';
import type { PracticeServices } from './services';
import { currentStageId, eventsOf, workspaceDir } from './session';

/** The candidate's view of a session. Never includes notes.md, hidden tests or reference files. */
export async function getSessionView(services: PracticeServices, sessionId: string): Promise<SessionView> {
  const summary = await services.store.readSummary(sessionId);
  const scenario = await loadScenarioById(services.scenariosDir, summary.scenarioId);
  const manifest = scenario.manifest;
  const [events, taskText, files] = await Promise.all([
    services.store.readEvents(sessionId),
    readTaskText(scenario),
    listFiles(workspaceDir(services, sessionId), manifest),
  ]);
  // A practice scenario's topics hint at its bugs, so only a learning scenario sends them (D47, D53).
  const visibleManifest = manifest.kind === 'learning' ? manifest : { ...manifest, topics: [] };
  return {
    summary,
    manifest: visibleManifest,
    taskText,
    files,
    currentStageId: currentStageId(events, manifest),
    notes: eventsOf(events, 'note').map((note) => ({ at: note.at, text: note.text })),
  };
}
