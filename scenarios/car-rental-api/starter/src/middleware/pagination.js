const config = require('../config');
const { BadRequestError } = require('../utils/errors');
const { parsePositiveInt } = require('../utils/validation');

// Reads ?page= (counting from 1) and ?limit= into req.pagination as
// { page, limit, offset }, where offset is how many results to skip.
function paginate(req, res, next) {
  const { page: rawPage, limit: rawLimit } = req.query;
  const page = rawPage === undefined ? 1 : parsePositiveInt(rawPage);
  const limit = rawLimit === undefined ? config.defaultPageSize : parsePositiveInt(rawLimit);

  if (page === null) {
    throw new BadRequestError('page must be a positive whole number');
  }
  if (limit === null || limit > config.maxPageSize) {
    throw new BadRequestError(`limit must be a whole number from 1 to ${config.maxPageSize}`);
  }

  req.pagination = { page, limit, offset: (page - 1) * limit };
  next();
}

module.exports = { paginate };
