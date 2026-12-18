const { BadRequestError } = require('./errors');

const ID_PATTERN = /^[1-9]\d*$/;

// Returns `value` as a positive integer id, or null when it is not one.
// Accepts numbers (JSON bodies) and digit strings (route params, headers, query).
function parseId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string' && ID_PATTERN.test(value)) {
    const id = Number(value);
    return Number.isSafeInteger(id) ? id : null;
  }
  return null;
}

function requireId(value, field) {
  const id = parseId(value);
  if (id === null) {
    throw new BadRequestError(`${field} must be a positive integer`);
  }
  return id;
}

function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new BadRequestError(`${field} is required`);
  }
  return value.trim();
}

module.exports = { parseId, requireId, requireText };
