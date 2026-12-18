const { BadRequestError } = require('./errors');

// Fields a client may set when creating or editing an event.
const EVENT_FIELDS = [
  'title',
  'description',
  'venue',
  'city',
  'startsAt',
  'salesStart',
  'salesEnd',
  'capacity',
  'priceCents',
];

const ORDER_STATUSES = ['confirmed', 'cancelled'];

// Route params and headers arrive as strings; stored ids are positive integers.
// Returns null for anything that cannot be an id.
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Copies the listed fields from source, skipping any that are undefined.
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

function isDateString(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

// Checks a complete event record and throws a 400 listing every problem found.
function validateEvent(event) {
  const problems = [];

  for (const field of ['title', 'venue', 'city']) {
    if (!isNonEmptyString(event[field])) {
      problems.push(`${field} is required`);
    }
  }
  if (event.description !== undefined && typeof event.description !== 'string') {
    problems.push('description must be a string');
  }
  for (const field of ['startsAt', 'salesStart', 'salesEnd']) {
    if (!isDateString(event[field])) {
      problems.push(`${field} must be an ISO 8601 date`);
    }
  }
  if (!Number.isInteger(event.capacity) || event.capacity < 1) {
    problems.push('capacity must be a positive integer');
  }
  if (!Number.isInteger(event.priceCents) || event.priceCents < 0) {
    problems.push('priceCents must be a non-negative integer');
  }

  // The date order can only be checked once every date has parsed.
  if (problems.length === 0) {
    if (Date.parse(event.salesStart) >= Date.parse(event.salesEnd)) {
      problems.push('salesStart must be before salesEnd');
    }
    if (Date.parse(event.salesEnd) > Date.parse(event.startsAt)) {
      problems.push('salesEnd must not be after startsAt');
    }
  }

  if (problems.length > 0) {
    throw new BadRequestError('Invalid event', problems);
  }
}

function validateQuantity(quantity, max) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) {
    throw new BadRequestError(`quantity must be a whole number from 1 to ${max}`);
  }
}

function validateOrderStatus(status) {
  if (status !== undefined && !ORDER_STATUSES.includes(status)) {
    throw new BadRequestError(`status must be one of: ${ORDER_STATUSES.join(', ')}`);
  }
}

module.exports = {
  EVENT_FIELDS,
  ORDER_STATUSES,
  parseId,
  pick,
  validateEvent,
  validateQuantity,
  validateOrderStatus,
};
