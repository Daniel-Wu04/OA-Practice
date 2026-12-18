'use strict';

const { normalizeWord, isValidWord } = require('./words');
const { validateMove } = require('./moves');
const { solveLadder } = require('./solver');

/**
 * One round of the word ladder game: the player starts on `start` and
 * changes one letter per move until they reach `target`.
 */
class LadderGame {
  /**
   * @param {import('./dictionary').Dictionary} dictionary
   * @param {string} start
   * @param {string} target
   */
  constructor(dictionary, start, target) {
    const from = normalizeWord(start);
    const to = normalizeWord(target);

    if (!isValidWord(from) || !isValidWord(to)) {
      throw new RangeError('Start and target must be words made of the letters a-z');
    }
    if (from.length !== to.length) {
      throw new RangeError(`"${from}" and "${to}" have different lengths`);
    }
    if (from === to) {
      throw new RangeError('Start and target must be different words');
    }
    if (!dictionary.has(to)) {
      throw new RangeError(`"${to}" is not in the dictionary`);
    }

    this.dictionary = dictionary;
    this.start = from;
    this.target = to;
    this._ladder = [from];
    this._par = undefined;
  }

  /** The word the player is on. */
  get current() {
    return this._ladder[this._ladder.length - 1];
  }

  /** Every word played so far, starting with the start word. */
  get ladder() {
    return this._ladder.slice();
  }

  /** Number of moves made. */
  get moves() {
    return this._ladder.length - 1;
  }

  get solved() {
    return this.current === this.target;
  }

  /**
   * Plays the next word. Invalid moves leave the game unchanged.
   *
   * @param {string} word
   * @returns {{ valid: boolean, reason?: string, solved: boolean }}
   */
  play(word) {
    if (this.solved) {
      return { valid: false, reason: 'game-over', solved: true };
    }
    const result = validateMove(this.dictionary, this.current, word);
    if (result.valid) {
      this._ladder.push(normalizeWord(word));
    }
    return { ...result, solved: this.solved };
  }

  /**
   * Takes back the last move.
   *
   * @returns {string | null}  The word removed, or null at the start.
   */
  undo() {
    if (this._ladder.length === 1) {
      return null;
    }
    return this._ladder.pop();
  }

  /**
   * The fewest moves that solve this puzzle from the start word, or null
   * when it cannot be solved. Computed once per game.
   *
   * @returns {number | null}
   */
  par() {
    if (this._par === undefined) {
      const best = solveLadder(this.dictionary, this.start, this.target);
      this._par = best ? best.length - 1 : null;
    }
    return this._par;
  }

  /**
   * Suggests the next word on a shortest ladder from the current word.
   *
   * @returns {string | null}  null when solved or when no ladder exists.
   */
  hint() {
    if (this.solved) {
      return null;
    }
    const best = solveLadder(this.dictionary, this.current, this.target);
    return best && best.length > 1 ? best[1] : null;
  }

  /**
   * A one-word summary of how the finished game compares with par.
   *
   * @returns {'unsolved' | 'perfect' | 'good' | 'solved'}
   */
  rating() {
    if (!this.solved) {
      return 'unsolved';
    }
    const par = this.par();
    if (par === null || this.moves <= par) {
      return 'perfect';
    }
    return this.moves - par <= 2 ? 'good' : 'solved';
  }
}

module.exports = { LadderGame };
