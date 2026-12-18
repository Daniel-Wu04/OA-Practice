const bookRepository = require('../repositories/bookRepository');
const inventoryService = require('./inventoryService');
const { NotFoundError } = require('../utils/errors');

// Books are always returned together with how many copies the library owns
// and how many are on the shelf right now.
async function withAvailability(book) {
  const availability = await inventoryService.getAvailability(book.id);
  return { ...book, ...availability };
}

function matchesSearch(book, term) {
  return [book.title, book.author].some((field) => field.toLowerCase().includes(term));
}

async function listBooks({ search } = {}) {
  const books = await bookRepository.findAll();
  const term = typeof search === 'string' ? search.trim().toLowerCase() : '';
  const matches = term ? books.filter((book) => matchesSearch(book, term)) : books;
  return Promise.all(matches.map(withAvailability));
}

async function getBook(id) {
  const book = await bookRepository.findById(id);
  if (!book) {
    throw new NotFoundError('Book not found');
  }
  return withAvailability(book);
}

async function addBook({ title, author, publishedYear, copies }) {
  const book = await bookRepository.create({ title, author, publishedYear });
  await inventoryService.addCopies(book.id, copies);
  return withAvailability(book);
}

module.exports = { listBooks, getBook, addBook };
