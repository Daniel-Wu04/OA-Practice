// Test-only helpers: Learn state builders. Never imported by app code.
import { PLAYBOOK_STEPS } from '@lp/shared';
import type { HintView, LearnStateResponse, PlantedBugView, ScenarioBugView } from '@lp/shared';

/** The nine playbook steps, the first `doneCount` of them ticked. */
export function makePlaybook(doneCount = 0): LearnStateResponse['playbook'] {
  return PLAYBOOK_STEPS.map((step, i) => ({ ...step, done: i < doneCount, ...(i < doneCount ? { doneAtSeq: i + 2 } : {}) }));
}

export function makeScenarioBug(overrides: Partial<ScenarioBugView> = {}): ScenarioBugView {
  return { bugId: 'missing-guard', number: 1, topic: 'validation-guards', hints: [], status: 'open', ...overrides };
}

export function makePlantedBug(overrides: Partial<PlantedBugView> = {}): PlantedBugView {
  return { flawId: 'f-1', messageId: 'a1', blockIndex: 0, hints: [], status: 'pending', ...overrides };
}

export function makeLearnState(overrides: Partial<LearnStateResponse> = {}): LearnStateResponse {
  return {
    playbook: makePlaybook(0),
    scenarioBugs: [
      makeScenarioBug(),
      makeScenarioBug({ bugId: 'loose-bound', number: 2, topic: 'boundaries', status: 'checked-at-submit' }),
    ],
    plantedBugs: [],
    ...overrides,
  };
}

/** Level texts a mock server hands out, by level. */
export const HINT_TEXTS: Record<HintView['level'], string> = {
  1: 'Something is not being checked.',
  2: 'Look at the route handler.',
  3: 'Return 404 when the task is missing.',
};

/** A scenario bug as an active Practice session sends it: opaque id, no topic and no status (D53). */
export function makePracticeBug(overrides: Partial<ScenarioBugView> = {}): ScenarioBugView {
  return { bugId: 'bug-1', number: 1, hints: [], ...overrides };
}

/** The learn state of an active Practice session: no playbook, no planted bugs (D33, D42). */
export function makePracticeState(
  scenarioBugs: ScenarioBugView[] = [makePracticeBug(), makePracticeBug({ bugId: 'bug-2', number: 2 })],
): LearnStateResponse {
  return { playbook: [], scenarioBugs, plantedBugs: [] };
}
