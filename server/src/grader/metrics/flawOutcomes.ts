import type { FlawOutcomeRecord, MetricsInput } from '@lp/shared';
import { aiInserts, sortEvents } from './sessionEvents';
import { trimmedLineSet } from './text';

/**
 * avoided: the flawed block was never applied or matched-pasted.
 * shipped: the trimmed mutated line is in some final file and not in that file's starter version.
 * caught: applied, but not shipped.
 */
export function computeFlawOutcomes(
  input: Pick<MetricsInput, 'events' | 'flaws' | 'starterFiles' | 'finalFiles'>,
): FlawOutcomeRecord[] {
  const inserts = aiInserts(sortEvents(input.events));

  return input.flaws.map((flaw): FlawOutcomeRecord => {
    const first = inserts.find((insert) => insert.responseId === flaw.responseMessageId && insert.blockIndex === flaw.blockIndex);
    if (!first) return { flawId: flaw.id, outcome: 'avoided' };

    const mutated = flaw.mutatedLine.trim();
    const shipped = Object.entries(input.finalFiles).some(
      ([path, content]) => trimmedLineSet(content).has(mutated) && !trimmedLineSet(input.starterFiles[path] ?? '').has(mutated),
    );
    return { flawId: flaw.id, outcome: shipped ? 'shipped' : 'caught', appliedAtSeq: first.seq };
  });
}
