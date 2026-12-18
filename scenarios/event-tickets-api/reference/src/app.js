const express = require('express');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(express.json());
app.use(routes);

// These two must stay last: unmatched routes, then errors from any handler.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
