const copyRepository = require('../repositories/copyRepository');
const { ConflictError, NotFoundError } = require('../utils/errors');

const { COPY_STATUS } = copyRepository;

async function getAvailability(bookId) {
  const copies = await copyRepository.findByBook(bookId);
  const availableCopies = copies.filter((copy) => copy.status === COPY_STATUS.AVAILABLE).length;
  return { totalCopies: copies.length, availableCopies };
}

async function addCopies(bookId, count) {
  for (let i = 0; i < count; i += 1) {
    await copyRepository.create(bookId);
  }
}

// Takes the first copy on the shelf and marks it as on loan.
async function checkOutCopy(bookId) {
  const copy = await copyRepository.findFirstAvailable(bookId);
  if (!copy) {
    throw new ConflictError('No copies of this book are available');
  }
  return copyRepository.update(copy.id, { status: COPY_STATUS.ON_LOAN });
}

// Puts a returned copy back on the shelf.
async function checkInCopy(copyId) {
  const copy = await copyRepository.findById(copyId);
  if (!copy) {
    throw new NotFoundError('Copy not found');
  }
  return copyRepository.update(copy.id, { status: COPY_STATUS.AVAILABLE });
}

module.exports = { getAvailability, addCopies, checkOutCopy, checkInCopy };
