const config = require('../config');
const { BadRequestError } = require('./errors');

function readPositiveInt(value, name, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new BadRequestError(`${name} must be a positive whole number`);
  }
  return number;
}

// Reads ?page= and ?pageSize= from a query string. Pages are numbered from 1.
function parsePagination(query) {
  const page = readPositiveInt(query.page, 'page', 1);
  const pageSize = readPositiveInt(query.pageSize, 'pageSize', config.defaultPageSize);
  if (pageSize > config.maxPageSize) {
    throw new BadRequestError(`pageSize must be at most ${config.maxPageSize}`);
  }
  return { page, pageSize };
}

// Cuts one page out of an already sorted list and says where that page sits.
// A page past the end is not an error: it simply has no results.
function paginate(items, { page, pageSize }) {
  const firstIndex = (page - 1) * pageSize;
  const lastIndex = firstIndex + pageSize - 1;

  return {
    results: items.slice(firstIndex, lastIndex + 1),
    page,
    pageSize,
    total: items.length,
    totalPages: Math.ceil(items.length / pageSize),
  };
}

module.exports = { parsePagination, paginate };
