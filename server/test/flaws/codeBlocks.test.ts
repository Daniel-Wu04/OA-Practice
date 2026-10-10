import { describe, expect, it } from 'vitest';
import { extractCodeBlocks } from '../../src/junior/flaws/index';

describe('extractCodeBlocks', () => {
  it('finds blocks with and without a language', () => {
    const text = [
      'Here you go:',
      '```js',
      'const a = 1;',
      'const b = 2;',
      '```',
      'and also',
      '```',
      'plain text',
      '```',
      'done',
    ].join('\n');
    expect(extractCodeBlocks(text)).toEqual([
      { index: 0, lang: 'js', code: 'const a = 1;\nconst b = 2;' },
      { index: 1, lang: '', code: 'plain text' },
    ]);
  });

  it('takes only the first word of the info string as lang', () => {
    const text = '```ts title="x.ts"\nlet a = 1;\n```';
    expect(extractCodeBlocks(text)).toEqual([{ index: 0, lang: 'ts', code: 'let a = 1;' }]);
  });

  it('supports ~~~ fences', () => {
    const text = 'x\n~~~python\nprint(1)\n~~~\ny';
    expect(extractCodeBlocks(text)).toEqual([{ index: 0, lang: 'python', code: 'print(1)' }]);
  });

  it('needs a closing fence of the same character and at least the same length', () => {
    const text = '````md\n```js\ninner\n```\n````\nafter';
    expect(extractCodeBlocks(text)).toEqual([{ index: 0, lang: 'md', code: '```js\ninner\n```' }]);
    expect(extractCodeBlocks('```js\ncode\n~~~')).toEqual([]);
  });

  it('ignores an unclosed fence', () => {
    expect(extractCodeBlocks('intro\n```js\nconst a = 1;\nno end')).toEqual([]);
  });

  it('keeps a closed block that follows an unclosed ~~~ of another kind', () => {
    const text = '~~~\nnever closed\n```js\nok\n```';
    expect(extractCodeBlocks(text)).toEqual([{ index: 0, lang: 'js', code: 'ok' }]);
  });

  it('returns an empty list for prose and an empty code string for an empty block', () => {
    expect(extractCodeBlocks('just words\nand `inline` code')).toEqual([]);
    expect(extractCodeBlocks('```\n```')).toEqual([{ index: 0, lang: '', code: '' }]);
  });

  it('numbers blocks in order', () => {
    const text = '```\na\n```\n```\nb\n```\n```\nc\n```';
    expect(extractCodeBlocks(text).map((b) => [b.index, b.code])).toEqual([
      [0, 'a'],
      [1, 'b'],
      [2, 'c'],
    ]);
  });
});
