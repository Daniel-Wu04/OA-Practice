'use strict';

const { MoveError } = require('./moves');

const DEFAULT_SEPARATOR = ' -> ';

/**
 * Renders a ladder on one line, e.g. "cold -> cord -> card".
 *
 * @param {string[] | null} ladder
 * @param {string} [separator]
 * @returns {string}
 */
function formatLadder(ladder, separator = DEFAULT_SEPARATOR) {
  if (!ladder || ladder.length === 0) {
    return '(no ladder)';
  }
  return ladder.join(separator);
}

/**
 * Explains a rejected move in words a player understands.
 *
 * @param {string} reason  One of the MoveError values.
 * @param {string} from
 * @param {string} to
 * @returns {string}
 */
function describeMoveError(reason, from, to) {
  switch (reason) {
    case MoveError.SAME_WORD:
      return `"${to}" is the word you are already on.`;
    case MoveError.LENGTH_MISMATCH:
      return `"${to}" has ${to.length} letters; "${from}" has ${from.length}.`;
    case MoveError.UNKNOWN_WORD:
      return `"${to}" is not in the dictionary.`;
    case MoveError.NOT_ONE_LETTER:
      return `"${from}" to "${to}" must change exactly one letter.`;
    case 'game-over':
      return 'The puzzle is already solved.';
    default:
      return `"${to}" is not a valid move (${reason}).`;
  }
}

/**
 * A short status block for a game in progress.
 *
 * @param {import('./game').LadderGame} game
 * @returns {string}
 */
function formatGameStatus(game) {
  const lines = [
    `Target: ${game.target}`,
    `Ladder: ${formatLadder(game.ladder)}`,
    `Moves:  ${game.moves}`,
  ];
  if (game.solved) {
    lines.push(`Solved! Rating: ${game.rating()}`);
  }
  return lines.join('\n');
}

module.exports = { formatLadder, describeMoveError, formatGameStatus };
