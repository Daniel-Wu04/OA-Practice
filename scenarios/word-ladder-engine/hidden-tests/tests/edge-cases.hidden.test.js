'use strict';

const path = require('path');
const { Dictionary, solveLadder } = require('../src');

const SMALL_DICTIONARY = path.join(__dirname, '..', 'data', 'small.txt');

let dictionary;

beforeAll(() => {
  dictionary = Dictionary.fromFile(SMALL_DICTIONARY);
});

describe('solveLadder edge cases (hidden)', () => {
  test('returns a one-word ladder when start and target are the same word', () => {
    expect(solveLadder(dictionary, 'cold', 'cold')).toEqual(['cold']);
    expect(solveLadder(dictionary, 'COLD', 'cold')).toEqual(['cold']);
  });

  test('returns null when the target is not in the dictionary', () => {
    expect(solveLadder(dictionary, 'cold', 'cole')).toBeNull();
    expect(solveLadder(dictionary, 'cole', 'cole')).toBeNull();
  });

  test('returns null for words of different lengths', () => {
    expect(solveLadder(dictionary, 'cord', 'colds')).toBeNull();
    expect(solveLadder(dictionary, 'cat', 'cold')).toBeNull();
  });

  test('breaks a tie at a later rung by the first word that differs', () => {
    expect(solveLadder(dictionary, 'cold', 'farm')).toEqual(['cold', 'cord', 'card', 'hard', 'harm', 'farm']);
  });

  test('finds the shortest ladder when a letter has to change more than once', () => {
    expect(solveLadder(dictionary, 'cold', 'mild')).toEqual([
      'cold', 'hold', 'hole', 'pole', 'pale', 'male', 'mile', 'mild',
    ]);
  });
});
