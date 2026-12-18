const config = require('../config');
const { BadRequestError } = require('./errors');

function readPositiveInteger(value, fallback, field) {
  if (value === undefined) {
    return fallback;
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new BadRequestError(`${field} must be a whole number of at least 1`);
  }
  return number;
}

// Reads ?page= and ?limit= from a query string. Pages are numbered from 1.
function parsePagination(query = {}) {
  const page = readPositiveInteger(query.page, 1, 'page');
  const limit = readPositiveInteger(query.limit, config.defaultPageSize, 'limit');
  if (limit > config.maxPageSize) {
    throw new BadRequestError(`limit must be at most ${config.maxPageSize}`);
  }
  return { page, limit };
}

// Cuts one page out of a list that is already sorted. A page past the end
// comes back with no items rather than an error.
function paginate(items, { page, limit }) {
  const start = (page - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    page,
    limit,
    total: items.length,
    totalPages: Math.ceil(items.length / limit),
  };
}

module.exports = { parsePagination, paginate };
