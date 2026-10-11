import type { MutationOperator } from './flaws';

export type ScenarioKind = 'learning' | 'practice';

/**
 * The fixed topic roadmap (PLAN.md D34), in teaching order. `step` is the roadmap row: topics that
 * share a step can be learned in either order. Scenario manifests and `hints.json` entries may only
 * name ids from this list.
 */
export const TOPICS = [
  { id: 'workflow', title: 'The AI-assisted workflow', blurb: 'Orient, plan, ask scoped questions, read AI code before applying, test after each change, narrate.', step: 0 },
  { id: 'validation-guards', title: 'Validation & guards', blurb: 'Missing input, existence and ownership checks.', step: 1 },
  { id: 'types-coercion', title: 'Types & coercion', blurb: 'String ids vs numbers, parsing and conversion.', step: 2 },
  { id: 'rest-contracts', title: 'REST contracts', blurb: 'Status codes and response shapes that clients rely on.', step: 2 },
  { id: 'boundaries', title: 'Boundaries', blurb: 'Off-by-one and < vs <= at the edges.', step: 3 },
  { id: 'logic-slips', title: 'Logic slips', blurb: 'Inverted or mis-combined conditions.', step: 3 },
  { id: 'tests-that-lie', title: 'Tests that lie', blurb: 'Weak or missing tests that pass on wrong code.', step: 4 },
  { id: 'invented-apis', title: 'Invented APIs', blurb: 'Calls to methods that do not exist.', step: 5 },
  { id: 'async', title: 'Async', blurb: 'Missing await and ordering mistakes.', step: 5 },
] as const;
export type TopicId = (typeof TOPICS)[number]['id'];
export const TOPIC_IDS: readonly TopicId[] = TOPICS.map((t) => t.id);
export function isTopicId(x: unknown): x is TopicId {
  return typeof x === 'string' && (TOPIC_IDS as readonly string[]).includes(x);
}
/** Bug topics: every topic except 'workflow' (a process topic, taught by the playbook). */
export type BugTopicId = Exclude<TopicId, 'workflow'>;

/** Which topic each planted-bug operator trains (D34). */
export const OPERATOR_TOPIC: Record<MutationOperator, BugTopicId> = {
  'flip-comparison': 'boundaries',
  'off-by-one': 'boundaries',
  'swap-status-code': 'rest-contracts',
  'drop-await': 'async',
  'invert-condition': 'logic-slips',
  'swap-logical': 'logic-slips',
  'drop-guard': 'validation-guards',
  'weaken-assertion': 'tests-that-lie',
  'hallucinated-method': 'invented-apis',
};

/** `hints.json` at the scenario root (D32). Never in `starter/`; never sent to the client by this step. */
export interface HintBug {
  /** Kebab-case, unique within the file. */
  id: string;
  topic: BugTopicId;
  /** Exactly three levels: nudge → where → fix. */
  hints: [string, string, string];
  /** Test ids (`${file} > ${name}`, as in TestCaseResult.id) that pass only once this bug is fixed. ≥ 1. */
  tests: string[];
}
export interface HintsFile {
  schemaVersion: 1;
  bugs: HintBug[];
}
