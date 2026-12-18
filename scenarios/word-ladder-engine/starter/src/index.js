'use strict';

const words = require('./words');
const { Dictionary, parseDictionaryText } = require('./dictionary');
const { MoveError, validateMove, validateLadder } = require('./moves');
const { solveLadder } = require('./solver');
const { LadderGame } = require('./game');
const { formatLadder, describeMoveError, formatGameStatus } = require('./format');
const { resolveDictionaryPath } = require('./config');

module.exports = {
  ...words,
  Dictionary,
  parseDictionaryText,
  MoveError,
  validateMove,
  validateLadder,
  solveLadder,
  LadderGame,
  formatLadder,
  describeMoveError,
  formatGameStatus,
  resolveDictionaryPath,
};
