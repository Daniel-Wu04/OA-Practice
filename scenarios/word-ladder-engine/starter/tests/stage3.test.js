'use strict';

const path = require('path');
const { Dictionary, solveLadder, validateLadder } = require('../src');

const LARGE_DICTIONARY = path.join(__dirname, '..', 'data', 'large.txt');

// Each test must finish all of its queries within this many milliseconds.
const TIME_LIMIT_MS = 2000;

// Jest's own timeout cannot stop a synchronous search, so every test checks
// the clock after each query. The Jest timeout is only a backstop.
const JEST_TIMEOUT_MS = 20000;

let dictionary;

beforeAll(() => {
  dictionary = Dictionary.fromFile(LARGE_DICTIONARY);
});

/**
 * Solves each [start, target] query in order and throws as soon as the
 * test's time limit is used up.
 */
function solveWithinTimeLimit(queries) {
  const startedAt = performance.now();
  const ladders = [];
  for (const [start, target] of queries) {
    ladders.push(solveLadder(dictionary, start, target));
    const elapsed = Math.round(performance.now() - startedAt);
    if (elapsed > TIME_LIMIT_MS) {
      throw new Error(
        `Time limit of ${TIME_LIMIT_MS} ms used up: ${elapsed} ms after ${ladders.length} of ${queries.length} queries`,
      );
    }
  }
  return ladders;
}

describe('large dictionary', () => {
  test('finds long shortest ladders in time', () => {
    const expected = [
      ['fadur', 'fatur', 'fater', 'later', 'lateg', 'latig', 'letig', 'lekig', 'lekia', 'lekba', 'legba', 'yegba', 'yegia', 'pegia'],
      ['later', 'latea', 'tatea', 'tatna', 'totna', 'sotna', 'sotpa', 'botpa', 'botra', 'butra', 'buwra', 'buwea'],
      ['deter', 'deher', 'dehor', 'tehor', 'tuhor', 'tuhoh', 'tuyoh', 'muyoh', 'muyor', 'fuyor', 'fudor', 'fudow'],
    ];
    const queries = expected.map((ladder) => [ladder[0], ladder[ladder.length - 1]]);

    expect(solveWithinTimeLimit(queries)).toEqual(expected);
  }, JEST_TIMEOUT_MS);

  test('reports in time that words are not connected', () => {
    const queries = [
      ['later', 'order'],
      ['toner', 'ender'],
      ['fadur', 'inter'],
    ];

    expect(solveWithinTimeLimit(queries)).toEqual([null, null, null]);
  }, JEST_TIMEOUT_MS);

  test('answers a batch of queries in time', () => {
    // [start, target, moves in the shortest ladder]
    const batch = [
      ['nist', 'logh', 5],
      ['nadt', 'gere', 5],
      ['sisa', 'nion', 3],
      ['faon', 'laph', 4],
      ['roac', 'wiet', 4],
      ['raol', 'tuir', 5],
      ['nics', 'noef', 4],
      ['tese', 'nopu', 6],
      ['coho', 'noer', 3],
      ['luan', 'riol', 5],
      ['lipf', 'legi', 6],
      ['goeg', 'cedd', 4],
      ['lerep', 'meser', 3],
      ['dotuo', 'dogap', 5],
      ['fener', 'resom', 4],
      ['nutin', 'telot', 5],
      ['risef', 'tosou', 5],
      ['weniv', 'netof', 5],
      ['nican', 'nosec', 4],
      ['hesor', 'nimof', 5],
      ['rerib', 'rehiv', 3],
      ['libas', 'viraf', 3],
      ['tihda', 'rerei', 5],
      ['pecir', 'nesin', 4],
    ];
    const ladders = solveWithinTimeLimit(batch.map(([start, target]) => [start, target]));

    batch.forEach(([start, target, moves], i) => {
      const ladder = ladders[i];
      expect(ladder).toHaveLength(moves + 1);
      expect(ladder[0]).toBe(start);
      expect(ladder[ladder.length - 1]).toBe(target);
      expect(validateLadder(dictionary, ladder)).toEqual({ valid: true });
    });
  }, JEST_TIMEOUT_MS);
});
