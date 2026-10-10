import { describe, expect, it } from 'vitest';
import { JS_KEYWORDS, jaccard, lines, mentionsIdentifier, repoIdentifiers, tokens, wordCount } from '../../src/grader/metrics/text';

describe('tokens / jaccard', () => {
  it('lowercases, splits on non [a-z0-9_], keeps length >= 3, as a set', () => {
    // `a_b` stays one token (underscore is in the class) and is exactly 3 long; `of`, `c`, `42`, `go` are too short.
    expect([...tokens('Fix the FIX of a_b-c  my_var 42 go')].sort()).toEqual(['a_b', 'fix', 'my_var', 'the']);
  });

  it('is |intersection| / |union|, and 0 when both are empty', () => {
    expect(jaccard('alpha beta gamma', 'beta gamma delta')).toBe(2 / 4);
    expect(jaccard('alpha', 'alpha')).toBe(1);
    expect(jaccard('alpha', 'bravo')).toBe(0);
    expect(jaccard('a b', 'c d')).toBe(0);
    expect(jaccard('', 'alpha')).toBe(0);
  });
});

describe('lines / wordCount', () => {
  it('drops exactly one trailing empty element', () => {
    expect(lines('a\nb')).toEqual(['a', 'b']);
    expect(lines('a\nb\n')).toEqual(['a', 'b']);
    expect(lines('a\nb\n\n')).toEqual(['a', 'b', '']);
    expect(lines('')).toEqual(['']);
  });

  it('counts whitespace-separated words', () => {
    expect(wordCount('  one two\tthree\nfour  ')).toBe(4);
    expect(wordCount('   ')).toBe(0);
  });
});

describe('repo identifiers', () => {
  const starter = {
    'src/app.js': [
      'function handleRequest(req) {}',
      'async function loadAll() {}',
      'class Widget {}',
      'const repoStore = 1;',
      'let counter = 0;',
      'var legacyValue = 2;',
      'const { destructured } = obj;',
      'const abc = 3;',
      'const classic = {',
      '  methodName(a, b) {',
      '  },',
      '  async fetchThing() {',
      '  },',
      '  static build() {',
      '  },',
      '};',
      'while (running) {',
      '}',
    ].join('\n'),
    'src/types.ts': 'function notJavascript() {}',
    'README.md': 'function inDocs() {}',
  };
  const ids = repoIdentifiers(starter);

  it('includes every starter path', () => {
    expect(ids.paths.sort()).toEqual(['README.md', 'src/app.js', 'src/types.ts']);
  });

  it('collects declared names from .js files only, length >= 4, no keywords', () => {
    expect([...ids.names].sort()).toEqual(
      ['Widget', 'build', 'classic', 'counter', 'fetchThing', 'handleRequest', 'legacyValue', 'loadAll', 'methodName', 'repoStore'].sort(),
    );
  });

  it('has a reserved-word list covering the usual suspects', () => {
    for (const word of ['while', 'switch', 'return', 'class', 'function', 'const', 'catch', 'static', 'await', 'typeof']) {
      expect(JS_KEYWORDS.has(word), word).toBe(true);
    }
  });

  it('matches paths as substrings and names as case-sensitive whole words', () => {
    expect(mentionsIdentifier('look at src/app.js please', ids)).toBe(true);
    expect(mentionsIdentifier('does handleRequest throw?', ids)).toBe(true);
    expect(mentionsIdentifier('(handleRequest)', ids)).toBe(true);
    expect(mentionsIdentifier('handleRequestAsync is not it', ids)).toBe(false);
    expect(mentionsIdentifier('my_handleRequest', ids)).toBe(false);
    expect(mentionsIdentifier('handlerequest', ids)).toBe(false);
    expect(mentionsIdentifier('fix the bug', ids)).toBe(false);
  });
});
