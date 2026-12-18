'use strict';

const { ALPHABET, normalizeWord } = require('./words');

/**
 * The words that differ from `word` in exactly one position and are in
 * `words`, in alphabetical order.
 *
 * Trying every letter at every position costs 25 lookups per letter of the
 * word, however many words the dictionary holds.
 *
 * @param {string} word
 * @param {Set<string>} words
 * @returns {string[]}
 */
function neighboursOf(word, words) {
  const found = [];
  for (let i = 0; i < word.length; i += 1) {
    const before = word.slice(0, i);
    const after = word.slice(i + 1);
    for (const letter of ALPHABET) {
      if (letter === word[i]) {
        continue;
      }
      const candidate = before + letter + after;
      if (words.has(candidate)) {
        found.push(candidate);
      }
    }
  }
  return found.sort();
}

/**
 * Follows the parent links back from `end` to the start of the search.
 *
 * @param {Map<string, string | null>} parents
 * @param {string} end
 * @returns {string[]}
 */
function buildLadder(parents, end) {
  const ladder = [];
  for (let word = end; word !== null; word = parents.get(word)) {
    ladder.push(word);
  }
  return ladder.reverse();
}

/**
 * Finds the shortest word ladder from `start` to `target`, using the words
 * in `dictionary` as rungs.
 *
 * The full rules (what counts as a ladder, when there is none and how ties
 * between equally short ladders are broken) are in the stage description.
 *
 * Breadth-first search: every word is reached first by a shortest ladder.
 * Visiting neighbours in alphabetical order, and keeping the first parent
 * found for each word, makes that ladder the alphabetically first one.
 *
 * @param {import('./dictionary').Dictionary} dictionary
 * @param {string} start
 * @param {string} target
 * @returns {string[] | null}  The ladder from start to target in lower case,
 *   or null when there is no ladder.
 */
function solveLadder(dictionary, start, target) {
  const from = normalizeWord(start);
  const to = normalizeWord(target);

  if (!dictionary.has(to)) {
    return null;
  }
  if (from.length !== to.length) {
    return null;
  }
  if (from === to) {
    return [to];
  }

  const words = new Set(dictionary.wordsOfLength(to.length));
  const parents = new Map([[from, null]]);
  const queue = [from];

  for (let head = 0; head < queue.length; head += 1) {
    for (const next of neighboursOf(queue[head], words)) {
      if (parents.has(next)) {
        continue;
      }
      parents.set(next, queue[head]);
      if (next === to) {
        return buildLadder(parents, to);
      }
      queue.push(next);
    }
  }
  return null;
}

module.exports = { solveLadder };
