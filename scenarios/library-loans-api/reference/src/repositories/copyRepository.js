const seed = require('../data/seed');

const COPY_STATUS = Object.freeze({
  AVAILABLE: 'available',
  ON_LOAN: 'on_loan',
});

// In-memory store for the physical copies of each book. Reads return snapshots
// of the stored records, so callers cannot change stored data by accident.
let copies = [];
let nextId = 1;

function insert(bookId) {
  const copyNumber = copies.filter((copy) => copy.bookId === bookId).length + 1;
  const copy = {
    id: nextId,
    bookId,
    barcode: `LIB-${String(bookId).padStart(4, '0')}-${copyNumber}`,
    status: COPY_STATUS.AVAILABLE,
  };
  nextId += 1;
  copies.push(copy);
  return { ...copy };
}

function reset() {
  copies = [];
  nextId = 1;
  for (const [bookId, count] of Object.entries(seed.copyCounts)) {
    for (let i = 0; i < count; i += 1) {
      insert(Number(bookId));
    }
  }
}

async function findById(id) {
  const found = copies.find((copy) => copy.id === id);
  return found ? { ...found } : null;
}

async function findByBook(bookId) {
  return copies.filter((copy) => copy.bookId === bookId).map((copy) => ({ ...copy }));
}

async function findFirstAvailable(bookId) {
  const found = copies.find(
    (copy) => copy.bookId === bookId && copy.status === COPY_STATUS.AVAILABLE,
  );
  return found ? { ...found } : null;
}

async function create(bookId) {
  return insert(bookId);
}

async function update(id, changes) {
  const index = copies.findIndex((copy) => copy.id === id);
  if (index === -1) {
    return null;
  }
  copies[index] = { ...copies[index], ...changes, id };
  return { ...copies[index] };
}

reset();

module.exports = {
  COPY_STATUS,
  reset,
  findById,
  findByBook,
  findFirstAvailable,
  create,
  update,
};
