const express = require('express');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use(routes);

// Registered last: requests no route matched, then errors thrown by any handler.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
