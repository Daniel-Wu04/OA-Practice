import type { AiBlockRef } from '../contracts';

/** Trim each line, drop blank lines, join with "\n". */
export function normalize(code: string): string {
  return code
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');
}

/** The latest AI block (last in the array) whose code equals the pasted text, whitespace-normalised. */
export function matchPaste(text: string, aiBlocks: AiBlockRef[]): AiBlockRef | null {
  const wanted = normalize(text);
  for (let i = aiBlocks.length - 1; i >= 0; i--) {
    const block = aiBlocks[i];
    if (block && normalize(block.code) === wanted) return block;
  }
  return null;
}
