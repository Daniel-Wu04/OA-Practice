const express = require('express');

const booksRouter = require('./routes/books');
const loansRouter = require('./routes/loans');
const membersRouter = require('./routes/members');
const { authenticate } = require('./middleware/auth');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Every API route needs to know who is calling.
app.use('/books', authenticate, booksRouter);
app.use('/members', authenticate, membersRouter);
app.use('/loans', authenticate, loansRouter);

app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`Library loans API listening on port ${port}`);
  });
}

module.exports = app;
