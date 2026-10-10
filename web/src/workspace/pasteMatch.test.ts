import { describe, expect, it } from 'vitest';
import type { AiBlockRef } from '../contracts';
import { matchPaste, normalize } from './pasteMatch';

const block = (responseId: string, blockIndex: number, code: string): AiBlockRef => ({
  responseId,
  blockIndex,
  code,
});

describe('normalize', () => {
  it('trims each line, drops blank lines and joins with \\n', () => {
    expect(normalize('  a(1);  \n\n\t b(2);\r\n   \nc')).toBe('a(1);\nb(2);\nc');
  });
});

describe('matchPaste', () => {
  const blocks = [block('r1', 0, 'return 1;'), block('r2', 0, 'if (x) {\n  y();\n}'), block('r2', 1, 'other();')];

  it('matches regardless of indentation and blank lines', () => {
    expect(matchPaste('if (x) {\n\ny();\n        }\n', blocks)).toBe(blocks[1]);
  });

  it('is not fooled by different content', () => {
    expect(matchPaste('if (x) { y(); }', blocks)).toBeNull();
    expect(matchPaste('return 2;', blocks)).toBeNull();
  });

  it('prefers the latest block (last in the array) when several match', () => {
    const duplicated = [block('r1', 0, 'same();'), block('r2', 3, '  same();  '), block('r3', 1, 'other();')];
    expect(matchPaste('same();', duplicated)).toBe(duplicated[1]);
  });

  it('returns null with no blocks', () => {
    expect(matchPaste('anything', [])).toBeNull();
  });
});
