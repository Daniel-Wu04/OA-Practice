const seed = require('../data/seed');

// In-memory store for books. Reads return snapshots of the stored records, so
// callers cannot change stored data by accident.
let books = [];
let nextId = 1;

function reset() {
  books = seed.books.map((book) => ({ ...book }));
  nextId = books.length + 1;
}

async function findAll() {
  return books.map((book) => ({ ...book }));
}

async function findById(id) {
  const found = books.find((book) => book.id === id);
  return found ? { ...found } : null;
}

async function create({ title, author, publishedYear }) {
  const book = { id: nextId, title, author, publishedYear };
  nextId += 1;
  books.push(book);
  return { ...book };
}

reset();

module.exports = { reset, findAll, findById, create };
