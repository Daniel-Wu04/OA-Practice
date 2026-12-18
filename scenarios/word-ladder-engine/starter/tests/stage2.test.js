'use strict';

const path = require('path');
const { Dictionary, solveLadder, validateLadder } = require('../src');

const SMALL_DICTIONARY = path.join(__dirname, '..', 'data', 'small.txt');

let dictionary;

beforeAll(() => {
  dictionary = Dictionary.fromFile(SMALL_DICTIONARY);
});

describe('solveLadder', () => {
  test('finds the shortest ladder from cold to warm', () => {
    expect(solveLadder(dictionary, 'cold', 'warm')).toEqual(['cold', 'cord', 'card', 'ward', 'warm']);
  });

  test('returns ladders in which every step is a valid move', () => {
    // [start, target, moves in the shortest ladder]
    const cases = [
      ['cold', 'sulk', 10],
      ['cat', 'dip', 5],
      ['holds', 'parts', 5],
    ];
    for (const [start, target, moves] of cases) {
      const ladder = solveLadder(dictionary, start, target);

      expect(ladder).toHaveLength(moves + 1);
      expect(ladder[0]).toBe(start);
      expect(ladder[ladder.length - 1]).toBe(target);
      expect(validateLadder(dictionary, ladder)).toEqual({ valid: true });
    }
  });

  test('ignores letter case in the start and target', () => {
    expect(solveLadder(dictionary, 'Cold', 'WARM')).toEqual(['cold', 'cord', 'card', 'ward', 'warm']);
  });

  test('picks the alphabetically first of several shortest ladders', () => {
    // cat -> cot -> dot -> dog is just as short.
    expect(solveLadder(dictionary, 'cat', 'dog')).toEqual(['cat', 'cot', 'cog', 'dog']);
  });

  test('allows a start word that is not in the dictionary', () => {
    expect(dictionary.has('bolt')).toBe(false);
    expect(solveLadder(dictionary, 'bolt', 'cord')).toEqual(['bolt', 'bold', 'cold', 'cord']);
  });

  test('returns null when no ladder connects the words', () => {
    expect(solveLadder(dictionary, 'cold', 'jazz')).toBeNull();
  });
});
