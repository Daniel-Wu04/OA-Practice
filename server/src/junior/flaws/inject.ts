import type { CodeBlock, InjectedFlaw } from '@lp/shared';
import { findFencedBlocks } from './codeBlocks';
import { mutateCode } from './mutate';

export interface InjectOptions {
  rate: number;
  rng: () => number;
  responseMessageId: string;
  flawId: string;
  /** Text of the files the junior saw; the mutator avoids names and lines that already appear in them. */
  knownCode?: readonly string[];
}

export interface InjectResult {
  text: string;
  codeBlocks: CodeBlock[];
  flaw: InjectedFlaw | null;
}

const plain = ({ index, lang, code }: CodeBlock): CodeBlock => ({ index, lang, code });

export function maybeInjectFlaw(text: string, opts: InjectOptions): InjectResult {
  const blocks = findFencedBlocks(text);
  const codeBlocks = blocks.map(plain);
  if (blocks.length === 0) return { text, codeBlocks, flaw: null };
  if (opts.rng() >= opts.rate) return { text, codeBlocks, flaw: null };

  // Largest block by line count; the strict `>` keeps the first on ties.
  let target = blocks[0];
  for (const b of blocks) {
    if (target && b.code.split('\n').length > target.code.split('\n').length) target = b;
  }
  if (!target) return { text, codeBlocks, flaw: null };

  const mutation = mutateCode(target.code, opts.rng, opts.knownCode);
  if (!mutation) return { text, codeBlocks, flaw: null };

  const mutatedText = text.slice(0, target.start) + mutation.code + text.slice(target.end);
  return {
    text: mutatedText,
    codeBlocks: findFencedBlocks(mutatedText).map(plain),
    flaw: {
      id: opts.flawId,
      responseMessageId: opts.responseMessageId,
      blockIndex: target.index,
      operator: mutation.operator,
      originalLine: mutation.originalLine,
      mutatedLine: mutation.mutatedLine,
      description: mutation.description,
    },
  };
}
