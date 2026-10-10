import type { ExplainBlock, MetricsInput, ProfileId } from '@lp/shared';
import { selectExplainBlocks } from '../grader/metrics';

function probe(name: string, question: string): ExplainBlock {
  return { blockId: `probe:${name}`, responseId: '', blockIndex: -1, path: '', startLine: 0, endLine: 0, code: '', question };
}

/** Interviewer-style questions a Meta session ends with, after the blocks of AI code. */
const META_PROBES = [
  probe('complexity', 'What are the time and space complexity of your stage-2 solution, and what dominates them?'),
  probe('scale', 'What did you change, or what would you change, to handle the stage-3 input sizes, and why does it help?'),
];

/** The blocks the candidate is asked to explain: the AI-code blocks, then (Meta only) the probes. */
export function explainBlocksFor(profile: ProfileId, input: MetricsInput): ExplainBlock[] {
  const blocks = selectExplainBlocks(input);
  return profile === 'meta' ? [...blocks, ...META_PROBES.map((p) => ({ ...p }))] : blocks;
}
