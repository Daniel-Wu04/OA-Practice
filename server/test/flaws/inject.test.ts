import { describe, expect, it } from 'vitest';
import { createRng, extractCodeBlocks, maybeInjectFlaw } from '../../src/junior/flaws/index';

const SMALL = ['```js', 'const ok = a && b;', '```'].join('\n');
const LARGE = [
  '```js',
  'async function load(id) {',
  '  const row = await db.get(id);',
  '  if (!row) {',
  '    return null;',
  '  }',
  '  return row;',
  '}',
  '```',
].join('\n');

const TEXT = ['Intro paragraph.', '', SMALL, '', 'Some words in between.', '', LARGE, '', 'Outro.'].join('\n');
const opts = (rng: () => number, rate = 1) => ({ rate, rng, responseMessageId: 'a1', flawId: 'f-1' });

function countingRng(inner: () => number) {
  const state = { calls: 0 };
  const rng = () => {
    state.calls++;
    return inner();
  };
  return { rng, state };
}

describe('maybeInjectFlaw', () => {
  it('rate 0 never injects and leaves the text alone', () => {
    for (let seed = 0; seed < 50; seed++) {
      const result = maybeInjectFlaw(TEXT, opts(createRng(seed), 0));
      expect(result.flaw).toBeNull();
      expect(result.text).toBe(TEXT);
      expect(result.codeBlocks).toEqual(extractCodeBlocks(TEXT));
    }
  });

  it('rate 1 always injects when a site exists', () => {
    for (let seed = 0; seed < 50; seed++) {
      const result = maybeInjectFlaw(TEXT, opts(createRng(seed), 1));
      expect(result.flaw).not.toBeNull();
      expect(result.text).not.toBe(TEXT);
    }
  });

  it('does not call rng when there are no code blocks', () => {
    const { rng, state } = countingRng(() => 0);
    const prose = 'No code here.\nJust `inline` words.';
    expect(maybeInjectFlaw(prose, opts(rng))).toEqual({ text: prose, codeBlocks: [], flaw: null });
    expect(state.calls).toBe(0);
  });

  it('calls rng once for the rate check, then hands it to mutateCode', () => {
    const { rng, state } = countingRng(() => 0.99);
    const result = maybeInjectFlaw(TEXT, opts(rng, 0.5));
    expect(result.flaw).toBeNull();
    expect(state.calls).toBe(1);
  });

  it('injects only when rng() < rate', () => {
    expect(maybeInjectFlaw(TEXT, opts(() => 0.49, 0.5)).flaw).not.toBeNull();
    expect(maybeInjectFlaw(TEXT, opts(() => 0.5, 0.5)).flaw).toBeNull();
  });

  it('returns no flaw (and the same text) when the largest block has no site', () => {
    const text = 'x\n```js\nconst a = 1;\nconst b = 2;\n```\n';
    const result = maybeInjectFlaw(text, opts(() => 0));
    expect(result).toEqual({ text, codeBlocks: extractCodeBlocks(text), flaw: null });
  });

  it('mutates the largest block and leaves prose and the other block byte-identical', () => {
    for (let seed = 0; seed < 50; seed++) {
      const result = maybeInjectFlaw(TEXT, opts(createRng(seed)));
      const flaw = result.flaw;
      expect(flaw).not.toBeNull();
      if (!flaw) continue;
      expect(flaw.blockIndex).toBe(1);

      const before = TEXT.split('\n');
      const after = result.text.split('\n');
      expect(after).toHaveLength(before.length);
      const changed = before.flatMap((line, i) => (line === after[i] ? [] : [i]));
      expect(changed).toHaveLength(1);
      const at = changed[0] ?? -1;
      // The changed line is inside the large block (code lines 9..15 of TEXT, zero-based).
      expect(at).toBeGreaterThanOrEqual(9);
      expect(at).toBeLessThanOrEqual(15);
      expect(before[at]).toBe(flaw.originalLine);
      expect(after[at]).toBe(flaw.mutatedLine);

      // Everything outside the large block's code is the same string.
      const prefix = TEXT.slice(0, TEXT.indexOf(LARGE));
      expect(result.text.startsWith(prefix)).toBe(true);
      expect(result.text.endsWith('\n\nOutro.')).toBe(true);
      expect(result.codeBlocks[0]).toEqual(extractCodeBlocks(TEXT)[0]);
    }
  });

  it('keeps codeBlocks in step with the mutated text', () => {
    const result = maybeInjectFlaw(TEXT, opts(createRng(3)));
    expect(result.codeBlocks).toEqual(extractCodeBlocks(result.text));
    expect(result.codeBlocks[1]?.code).not.toBe(extractCodeBlocks(TEXT)[1]?.code);
  });

  it('fills in every field of the flaw', () => {
    // Rate check passes (0), then the only sites in LARGE are `await` and `if (!row)`; 0 picks the first.
    const result = maybeInjectFlaw(TEXT, { rate: 1, rng: () => 0, responseMessageId: 'a7', flawId: 'f-3' });
    expect(result.flaw).toEqual({
      id: 'f-3',
      responseMessageId: 'a7',
      blockIndex: 1,
      operator: 'drop-await',
      originalLine: '  const row = await db.get(id);',
      mutatedLine: '  const row = db.get(id);',
      description: 'removed `await`',
    });
    expect(result.text).toContain('  const row = db.get(id);');
    expect(result.text).not.toContain('await');
  });

  it('chooses the first block on a tie in size', () => {
    const text = ['```js', 'const a = x && y;', '```', '', '```js', 'const b = x || y;', '```'].join('\n');
    const result = maybeInjectFlaw(text, opts(() => 0));
    expect(result.flaw?.blockIndex).toBe(0);
    expect(result.codeBlocks[0]?.code).toBe('const a = x || y;');
    expect(result.codeBlocks[1]?.code).toBe('const b = x || y;');
  });

  it('is deterministic: same seed, same result', () => {
    const a = maybeInjectFlaw(TEXT, opts(createRng(11)));
    const b = maybeInjectFlaw(TEXT, opts(createRng(11)));
    expect(a).toEqual(b);
  });

  it('hands knownCode to the mutator: a rename that collides with a known name is not chosen', () => {
    const text = ['```js', 'const task = repo.findById(id);', 'repo.remove(task);', '```'].join('\n');
    const without = maybeInjectFlaw(text, opts(() => 0));
    expect(without.flaw).toMatchObject({
      operator: 'hallucinated-method',
      mutatedLine: 'const task = repo.getById(id);',
    });

    const known = maybeInjectFlaw(text, { ...opts(() => 0), knownCode: ['class Repo { getById(id) {} }'] });
    expect(known.flaw).toMatchObject({ operator: 'hallucinated-method', mutatedLine: 'repo.delete(task);' });
    expect(known.text).toContain('const task = repo.findById(id);');
  });

  it('handles a ~~~ block and a language-less block', () => {
    const text = 'Try:\n~~~\nif (user) {\n  go();\n}\n~~~\n';
    const result = maybeInjectFlaw(text, opts(() => 0));
    expect(result.flaw?.operator).toBe('invert-condition');
    expect(result.text).toBe('Try:\n~~~\nif (!user) {\n  go();\n}\n~~~\n');
    expect(result.codeBlocks).toEqual([{ index: 0, lang: '', code: 'if (!user) {\n  go();\n}' }]);
  });
});
