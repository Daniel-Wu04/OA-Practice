'use strict';

const path = require('path');
const { Dictionary, validateMove } = require('../src');

const SMALL_DICTIONARY = path.join(__dirname, '..', 'data', 'small.txt');

describe('dictionary loader', () => {
  test('loads every word in the small dictionary', () => {
    const dictionary = Dictionary.fromFile(SMALL_DICTIONARY);

    expect(dictionary.size).toBe(107);
    expect(dictionary.skipped).toBe(3);
    expect(dictionary.lengths()).toEqual([3, 4, 5]);
    expect(dictionary.has('cold')).toBe(true);
    expect(dictionary.has('warm')).toBe(true);
  });

  test('ignores comments, blank lines, letter case and surrounding spaces', () => {
    const text = ['# a comment', '', '  Cold  ', 'WARM', 'ice-cream', 'cold'].join('\n');
    const dictionary = Dictionary.fromText(text);

    expect(dictionary.size).toBe(2);
    expect(dictionary.skipped).toBe(1);
    expect(dictionary.has('COLD')).toBe(true);
    expect(dictionary.has(' warm ')).toBe(true);
    expect(dictionary.wordsOfLength(4)).toEqual(['cold', 'warm']);
  });
});

describe('move validator', () => {
  let dictionary;

  beforeAll(() => {
    dictionary = Dictionary.fromFile(SMALL_DICTIONARY);
  });

  test('accepts a move that changes one letter', () => {
    expect(validateMove(dictionary, 'cold', 'bold')).toEqual({ valid: true });
    expect(validateMove(dictionary, 'cold', 'cord')).toEqual({ valid: true });
    expect(validateMove(dictionary, 'cold', 'colt')).toEqual({ valid: true });
  });

  test('rejects a move that changes more than one letter', () => {
    expect(validateMove(dictionary, 'cold', 'card')).toEqual({ valid: false, reason: 'not-one-letter' });
    expect(validateMove(dictionary, 'cord', 'work')).toEqual({ valid: false, reason: 'not-one-letter' });
  });

  test('rejects the same word, a different length and unknown words', () => {
    expect(validateMove(dictionary, 'cold', 'cold')).toEqual({ valid: false, reason: 'same-word' });
    expect(validateMove(dictionary, 'cold', 'colds')).toEqual({ valid: false, reason: 'length-mismatch' });
    expect(validateMove(dictionary, 'cold', 'cole')).toEqual({ valid: false, reason: 'unknown-word' });
  });
});
