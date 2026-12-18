const express = require('express');
const plantsRouter = require('./plantsRouter');
const { HttpError } = require('./errors');

const app = express();
app.use(express.json());

app.use('/plants', plantsRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Errors the code throws on purpose carry their own status. Anything else is
// a crash: log it and answer 500 without leaking details to the client.
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'The request body is not valid JSON' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

module.exports = app;
