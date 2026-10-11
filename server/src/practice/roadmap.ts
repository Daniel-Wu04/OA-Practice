import path from 'node:path';
import { TOPICS, type RoadmapResponse, type RoadmapTopic, type ScenarioManifest, type SessionMode, type TopicId } from '@lp/shared';
import { listScenarios, loadScenario } from '../scenarios';
import type { PracticeServices } from './services';
import { sessionMode } from './session';

type Marks = RoadmapTopic['marks'];

const MARK_OF_MODE: Record<SessionMode, keyof Marks> = { learn: 'learned', practice: 'practised', test: 'tested' };

/**
 * The home page roadmap (PLAN.md D34, D47): every topic in `TOPICS` order, the learning scenarios that teach it,
 * and which modes have been completed. A practice scenario's topics are read here, on the server, and reach the
 * client only as a lit mark; its id and title never appear.
 */
export async function getRoadmap(services: PracticeServices): Promise<RoadmapResponse> {
  // The scenario list gives the order (title, then id); the full manifests carry the topics of practice scenarios.
  const manifests = new Map<string, ScenarioManifest>();
  const ordered: ScenarioManifest[] = [];
  for (const item of await listScenarios(services.scenariosDir)) {
    if (!item.valid) continue;
    try {
      const { manifest } = await loadScenario(path.join(services.scenariosDir, item.id));
      manifests.set(manifest.id, manifest);
      ordered.push(manifest);
    } catch {
      // Unreadable or invalid since it was listed: skipped like any scenario that fails to load.
    }
  }

  const marks = new Map<TopicId, Marks>();
  for (const summary of await services.store.list()) {
    if (summary.endReason !== 'submitted') continue;
    const manifest = manifests.get(summary.scenarioId);
    if (manifest === undefined) continue;
    const mark = MARK_OF_MODE[sessionMode(summary)];
    for (const topic of manifest.topics) {
      const lit = marks.get(topic) ?? { learned: false, practised: false, tested: false };
      lit[mark] = true;
      marks.set(topic, lit);
    }
  }

  return TOPICS.map(
    ({ id, title, blurb, step }): RoadmapTopic => ({
      id,
      title,
      blurb,
      step,
      learningScenarios: ordered
        .filter((m) => m.kind === 'learning' && m.topics.includes(id))
        .map((m) => ({ scenarioId: m.id, title: m.title })),
      marks: marks.get(id) ?? { learned: false, practised: false, tested: false },
    }),
  );
}
