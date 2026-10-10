import { describe, expect, it } from 'vitest';
import { languageForPath } from './editorAdapter';

describe('languageForPath', () => {
  it.each([
    ['src/index.js', 'javascript'],
    ['lib/a.cjs', 'javascript'],
    ['lib/a.mjs', 'javascript'],
    ['package.json', 'json'],
    ['README.md', 'markdown'],
    ['notes.txt', 'plaintext'],
    ['Makefile', 'plaintext'],
    ['src.v2/Makefile', 'plaintext'],
    ['UPPER.JS', 'javascript'],
  ])('%s -> %s', (path, language) => {
    expect(languageForPath(path)).toBe(language);
  });
});
