const bookService = require('../services/bookService');
const { BadRequestError } = require('../utils/errors');
const { requireId, requireText } = require('../utils/validation');

const MAX_COPIES_PER_REQUEST = 20;

async function listBooks(req, res) {
  const books = await bookService.listBooks({ search: req.query.q });
  res.json(books);
}

async function getBook(req, res) {
  const id = requireId(req.params.id, 'id');
  const book = await bookService.getBook(id);
  res.json(book);
}

async function createBook(req, res) {
  const body = req.body ?? {};
  const title = requireText(body.title, 'title');
  const author = requireText(body.author, 'author');

  const publishedYear = body.publishedYear ?? null;
  if (publishedYear !== null && !Number.isInteger(publishedYear)) {
    throw new BadRequestError('publishedYear must be an integer');
  }

  const copies = body.copies ?? 1;
  if (!Number.isInteger(copies) || copies < 1 || copies > MAX_COPIES_PER_REQUEST) {
    throw new BadRequestError(`copies must be an integer between 1 and ${MAX_COPIES_PER_REQUEST}`);
  }

  const book = await bookService.addBook({ title, author, publishedYear, copies });
  res.status(201).json(book);
}

module.exports = { listBooks, getBook, createBook };
