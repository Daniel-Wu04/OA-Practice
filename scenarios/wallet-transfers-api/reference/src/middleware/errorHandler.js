const { HttpError } = require('../utils/errors');

// Runs when no route matched the request.
function notFound(req, res) {
  res.status(404).json({ error: `Cannot ${req.method} ${req.path}` });
}

// Express recognises an error handler by its four parameters, so `next`
// stays in the signature even though it is never called.
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.details) {
      body.details = err.details;
    }
    return res.status(err.status).json(body);
  }

  // Raised by express.json() for a body that is not valid JSON or is too big.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error(err);
  }
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = { notFound, errorHandler };
