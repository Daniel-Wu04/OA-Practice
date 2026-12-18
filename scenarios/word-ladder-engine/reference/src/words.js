'use strict';

/** The letters a ladder word may contain, in alphabetical order. */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

const WORD_PATTERN = /^[a-z]+$/;

/**
 * Puts a word in the form the engine stores and compares:
 * surrounding whitespace removed, lower case.
 *
 * @param {string} word
 * @returns {string}
 */
function normalizeWord(word) {
  if (typeof word !== 'string') {
    throw new TypeError(`Expected a word as a string, got ${typeof word}`);
  }
  return word.trim().toLowerCase();
}

/**
 * True when a normalised word is non-empty and made only of the letters a-z.
 *
 * @param {string} word
 * @returns {boolean}
 */
function isValidWord(word) {
  return WORD_PATTERN.test(word);
}

/**
 * Counts the positions at which two words have different letters.
 * Only the positions present in both words are compared.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function countLetterDifferences(a, b) {
  const shared = a.length < b.length ? a.length : b.length;
  const last = shared - 1;
  let differences = 0;
  for (let i = 0; i <= last; i += 1) {
    if (a[i] !== b[i]) {
      differences += 1;
    }
  }
  return differences;
}

/**
 * True when two words have the same length and differ in exactly one position.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function isOneLetterApart(a, b) {
  return a.length === b.length && countLetterDifferences(a, b) === 1;
}

module.exports = {
  ALPHABET,
  normalizeWord,
  isValidWord,
  countLetterDifferences,
  isOneLetterApart,
};
