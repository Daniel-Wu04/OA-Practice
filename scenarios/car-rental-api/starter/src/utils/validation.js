const { BadRequestError } = require('./errors');

// Fields an owner may set when listing or editing a car.
const CAR_FIELDS = [
  'make',
  'model',
  'year',
  'city',
  'seats',
  'transmission',
  'dailyRateCents',
  'description',
  'listed',
];

const TRANSMISSIONS = ['automatic', 'manual'];
const BOOKING_STATUSES = ['confirmed', 'cancelled'];
const OLDEST_MODEL_YEAR = 1990;

// Route params, query strings and headers arrive as text. Returns the positive
// whole number the value holds, or null for anything else ('', '0', '1.5', 'abc').
function parsePositiveInt(value) {
  const text = String(value ?? '').trim();
  return /^[1-9]\d*$/.test(text) ? Number(text) : null;
}

// Stored ids are positive whole numbers.
const parseId = parsePositiveInt;

// Copies the listed fields that are present in source.
function pick(source, fields) {
  const result = {};
  for (const field of fields) {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }
  return result;
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function isWholeNumberBetween(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

// Checks a complete car record and throws one 400 that lists every problem.
function validateCar(car) {
  const problems = [];
  const newestYear = new Date().getUTCFullYear() + 1;

  for (const field of ['make', 'model', 'city']) {
    if (!isNonEmptyString(car[field])) {
      problems.push(`${field} is required`);
    }
  }
  if (!isWholeNumberBetween(car.year, OLDEST_MODEL_YEAR, newestYear)) {
    problems.push(`year must be a whole number from ${OLDEST_MODEL_YEAR} to ${newestYear}`);
  }
  if (!isWholeNumberBetween(car.seats, 1, 9)) {
    problems.push('seats must be a whole number from 1 to 9');
  }
  if (!TRANSMISSIONS.includes(car.transmission)) {
    problems.push(`transmission must be one of: ${TRANSMISSIONS.join(', ')}`);
  }
  if (!isWholeNumberBetween(car.dailyRateCents, 1, Number.MAX_SAFE_INTEGER)) {
    problems.push('dailyRateCents must be a positive whole number');
  }
  if (car.description !== undefined && typeof car.description !== 'string') {
    problems.push('description must be text');
  }
  if (typeof car.listed !== 'boolean') {
    problems.push('listed must be true or false');
  }

  if (problems.length > 0) {
    throw new BadRequestError('Invalid car', problems);
  }
}

function validateBookingStatus(status) {
  if (status !== undefined && !BOOKING_STATUSES.includes(status)) {
    throw new BadRequestError(`status must be one of: ${BOOKING_STATUSES.join(', ')}`);
  }
}

module.exports = {
  CAR_FIELDS,
  TRANSMISSIONS,
  parsePositiveInt,
  parseId,
  pick,
  validateCar,
  validateBookingStatus,
};
