const express = require('express');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(express.json());
app.use(routes);

// Keep these two last: first requests no route matched, then errors from any handler.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
