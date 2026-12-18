'use strict';

const { normalizeWord, countLetterDifferences } = require('./words');

/** Why a move was rejected. */
const MoveError = Object.freeze({
  SAME_WORD: 'same-word',
  LENGTH_MISMATCH: 'length-mismatch',
  UNKNOWN_WORD: 'unknown-word',
  NOT_ONE_LETTER: 'not-one-letter',
  EMPTY_LADDER: 'empty-ladder',
});

function rejected(reason) {
  return { valid: false, reason };
}

/**
 * Checks a single move of the game: from one word to the next.
 *
 * A move is valid when the next word is in the dictionary, has the same
 * length as the current word and differs from it in exactly one position.
 * The current word itself does not have to be in the dictionary (a puzzle
 * may start from any word).
 *
 * @param {import('./dictionary').Dictionary} dictionary
 * @param {string} from  The current word.
 * @param {string} to    The proposed next word.
 * @returns {{ valid: true } | { valid: false, reason: string }}
 */
function validateMove(dictionary, from, to) {
  const current = normalizeWord(from);
  const next = normalizeWord(to);

  if (current === next) {
    return rejected(MoveError.SAME_WORD);
  }
  if (current.length !== next.length) {
    return rejected(MoveError.LENGTH_MISMATCH);
  }
  if (!dictionary.has(next)) {
    return rejected(MoveError.UNKNOWN_WORD);
  }
  if (countLetterDifferences(current, next) !== 1) {
    return rejected(MoveError.NOT_ONE_LETTER);
  }
  return { valid: true };
}

/**
 * Checks a whole ladder: every consecutive pair must be a valid move.
 * A ladder of a single word is valid.
 *
 * @param {import('./dictionary').Dictionary} dictionary
 * @param {string[]} ladder
 * @returns {{ valid: true } | { valid: false, reason: string, step: number }}
 *   `step` is the index of the first word that could not be reached.
 */
function validateLadder(dictionary, ladder) {
  if (!Array.isArray(ladder) || ladder.length === 0) {
    return { ...rejected(MoveError.EMPTY_LADDER), step: 0 };
  }
  for (let step = 1; step < ladder.length; step += 1) {
    const result = validateMove(dictionary, ladder[step - 1], ladder[step]);
    if (!result.valid) {
      return { ...result, step };
    }
  }
  return { valid: true };
}

module.exports = { MoveError, validateMove, validateLadder };
