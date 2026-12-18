const config = require('../config');
const { BadRequestError } = require('./errors');

const TRANSACTION_TYPES = ['deposit', 'transfer_in', 'transfer_out'];
const TRANSFER_DIRECTIONS = ['sent', 'received'];

// Route params, query values and headers arrive as strings; stored ids are
// positive integers. Returns null for anything that cannot be an id.
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Amounts are whole pence and must be sent as JSON numbers.
function validateAmount(value, max, field = 'amountCents') {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new BadRequestError(`${field} must be a whole number of pence from 1 to ${max}`);
  }
  return value;
}

function validateNote(note) {
  if (note === undefined || note === null) {
    return '';
  }
  if (typeof note !== 'string') {
    throw new BadRequestError('note must be a string');
  }
  const trimmed = note.trim();
  if (trimmed.length > config.maxNoteLength) {
    throw new BadRequestError(`note must be at most ${config.maxNoteLength} characters`);
  }
  return trimmed;
}

// Checks the body of a new transfer and returns its cleaned-up values.
function validateTransferInput(input) {
  const toUserId = parseId(input.toUserId);
  if (!toUserId) {
    throw new BadRequestError('toUserId must be a positive whole number');
  }
  return {
    toUserId,
    amountCents: validateAmount(input.amountCents, config.maxTransferCents),
    note: validateNote(input.note),
  };
}

function validateTransactionType(type) {
  if (type !== undefined && !TRANSACTION_TYPES.includes(type)) {
    throw new BadRequestError(`type must be one of: ${TRANSACTION_TYPES.join(', ')}`);
  }
}

function validateDirection(direction) {
  if (direction !== undefined && !TRANSFER_DIRECTIONS.includes(direction)) {
    throw new BadRequestError(`direction must be one of: ${TRANSFER_DIRECTIONS.join(', ')}`);
  }
}

module.exports = {
  TRANSACTION_TYPES,
  TRANSFER_DIRECTIONS,
  parseId,
  validateAmount,
  validateNote,
  validateTransferInput,
  validateTransactionType,
  validateDirection,
};
