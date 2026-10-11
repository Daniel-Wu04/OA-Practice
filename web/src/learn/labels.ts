import { TOPICS } from '@lp/shared';
import type { HintView, TopicId } from '@lp/shared';

type HintLevel = HintView['level'];

/** The roadmap title for a topic id (falls back to the id for one this build does not know). */
export function topicTitle(id: TopicId): string {
  return TOPICS.find((topic) => topic.id === id)?.title ?? id;
}

export const HINT_LEVEL_LABELS: Record<HintLevel, string> = {
  1: 'Nudge',
  2: 'Where to look',
  3: 'The fix',
};

/** The button that opens a scenario bug's next level, by the level it opens. */
export const SCENARIO_HINT_BUTTONS: Record<HintLevel, string> = {
  1: 'Show a nudge',
  2: 'Show where to look',
  3: 'Show the fix',
};

/** The button that opens a planted bug's next level, by the level it opens. */
export const PLANTED_HINT_BUTTONS: Record<HintLevel, string> = {
  1: 'What kind of bug?',
  2: 'Which line?',
  3: 'Show the original line',
};

/** The level the next hint click opens, or null once all three are open. */
export function nextHintLevel(opened: readonly HintView[]): HintLevel | null {
  const next = opened.length + 1;
  return next === 1 || next === 2 || next === 3 ? next : null;
}
