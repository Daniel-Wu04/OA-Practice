const express = require('express');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.use(express.json());
app.use(routes);

// Keep these two last: unmatched routes first, then errors from any handler.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
