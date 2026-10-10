import type { CodeBlock } from '@lp/shared';

/** A fenced block plus the character span of its code in the source text (`[start, end)`). */
export interface FencedBlock extends CodeBlock {
  start: number;
  end: number;
}

const OPEN_FENCE = /^(`{3,}|~{3,})(.*)$/;
const CLOSE_FENCE = /^(`{3,}|~{3,})[ \t]*$/;

export function findFencedBlocks(text: string): FencedBlock[] {
  const lines = text.split('\n');
  const offsets: number[] = [];
  let pos = 0;
  for (const line of lines) {
    offsets.push(pos);
    pos += line.length + 1;
  }

  const blocks: FencedBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const open = OPEN_FENCE.exec((lines[i] ?? '').replace(/\r$/, ''));
    if (!open) {
      i++;
      continue;
    }
    const fence = open[1] ?? '';
    let close = -1;
    for (let j = i + 1; j < lines.length; j++) {
      const m = CLOSE_FENCE.exec((lines[j] ?? '').replace(/\r$/, ''));
      const run = m?.[1] ?? '';
      if (run.startsWith(fence[0] ?? '') && run.length >= fence.length) {
        close = j;
        break;
      }
    }
    if (close === -1) {
      i++; // unclosed fence: ignored
      continue;
    }
    const code = lines.slice(i + 1, close).join('\n');
    const start = offsets[i + 1] ?? text.length;
    blocks.push({
      index: blocks.length,
      lang: (open[2] ?? '').trim().split(/\s+/)[0] ?? '',
      code,
      start,
      end: start + code.length,
    });
    i = close + 1;
  }
  return blocks;
}

export function extractCodeBlocks(text: string): CodeBlock[] {
  return findFencedBlocks(text).map(({ index, lang, code }) => ({ index, lang, code }));
}
