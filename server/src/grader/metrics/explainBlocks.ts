import type { ExplainBlock, MetricsInput } from '@lp/shared';
import { aiInserts, sortEvents } from './sessionEvents';
import { lines } from './text';

const MIN_SURVIVING_LINES = 3;
const MIN_ANCHOR_CHARS = 8;
const MAX_BLOCK_LINES = 20;

interface Candidate {
  seq: number;
  surviving: number;
  block: ExplainBlock;
}

/** The 5-step rule of docs/contracts.md "Metrics and explain blocks". Chosen by code, not a model. */
export function selectExplainBlocks(input: MetricsInput, max = 2): ExplainBlock[] {
  const seen = new Set<string>();
  const candidates: Candidate[] = [];

  // 1. Candidates: the first AI insert of each (responseId, blockIndex).
  for (const insert of aiInserts(sortEvents(input.events))) {
    if (insert.blockIndex === undefined) continue;
    const blockId = `${insert.responseId}:${insert.blockIndex}`;
    if (seen.has(blockId)) continue;
    seen.add(blockId);

    const finalText = input.finalFiles[insert.path];
    if (finalText === undefined) continue;
    const finalLines = lines(finalText);
    const firstLineOf = new Map<string, number>();
    finalLines.forEach((line, i) => {
      const trimmed = line.trim();
      if (trimmed !== '' && !firstLineOf.has(trimmed)) firstLineOf.set(trimmed, i + 1);
    });

    // 2. Surviving lines: non-blank insert lines that still appear in the final file.
    const surviving = lines(insert.text)
      .map((line) => line.trim())
      .filter((trimmed) => trimmed !== '' && firstLineOf.has(trimmed));
    if (surviving.length < MIN_SURVIVING_LINES) continue;

    // 3. startLine: the first final-file line matching the first long-enough surviving line.
    const anchor = surviving.find((trimmed) => trimmed.replace(/\s/g, '').length >= MIN_ANCHOR_CHARS);
    const startLine = anchor === undefined ? undefined : firstLineOf.get(anchor);
    if (startLine === undefined) continue;

    // 4. endLine: capped at the insert's length, 20 lines, and the end of the file.
    const endLine = Math.min(startLine + lines(insert.text).length - 1, startLine + MAX_BLOCK_LINES - 1, finalLines.length);
    candidates.push({
      seq: insert.seq,
      surviving: surviving.length,
      block: {
        blockId,
        responseId: insert.responseId,
        blockIndex: insert.blockIndex,
        path: insert.path,
        startLine,
        endLine,
        code: finalLines.slice(startLine - 1, endLine).join('\n'),
      },
    });
  }

  // 5. Rank by surviving-line count, then by later insert seq.
  candidates.sort((a, b) => b.surviving - a.surviving || b.seq - a.seq);
  return candidates.slice(0, Math.max(0, max)).map((candidate) => candidate.block);
}
