const bookRepository = require('../repositories/bookRepository');
const loanRepository = require('../repositories/loanRepository');
const inventoryService = require('./inventoryService');
const memberService = require('./memberService');
const clock = require('../utils/clock');
const { calculateOverdueFee } = require('../utils/fees');
const { ConflictError, NotFoundError } = require('../utils/errors');

const LOAN_PERIOD_DAYS = 14;
const MAX_ACTIVE_LOANS = 3;
const LOAN_STATUSES = ['active', 'overdue', 'returned'];

function isLibrarian(member) {
  return member.role === 'librarian';
}

// Adds the derived `status` field that clients use to tell loans apart.
function toLoanView(loan, now = clock.now()) {
  let status = 'active';
  if (loan.returnedAt !== null) {
    status = 'returned';
  } else if (now > new Date(loan.dueAt)) {
    status = 'overdue';
  }
  return { ...loan, status };
}

// Librarians can list every loan, optionally for one member. Members only
// ever see their own loans.
async function listLoans(member, { memberId, status } = {}) {
  const ownerId = isLibrarian(member) ? memberId : member.id;
  const loans = await loanRepository.findAll({ memberId: ownerId });
  const now = clock.now();
  const views = loans.map((loan) => toLoanView(loan, now));
  return status ? views.filter((loan) => loan.status === status) : views;
}

async function getLoan(member, loanId) {
  const loan = await loanRepository.findById(loanId);
  if (!loan || (!isLibrarian(member) && loan.memberId !== member.id)) {
    throw new NotFoundError('Loan not found');
  }
  return toLoanView(loan);
}

async function borrowBook(member, bookId) {
  const book = await bookRepository.findById(bookId);
  if (!book) {
    throw new NotFoundError('Book not found');
  }

  const activeLoans = await loanRepository.countActiveByMember(member.id);
  if (activeLoans >= MAX_ACTIVE_LOANS) {
    throw new ConflictError(`Members can have at most ${MAX_ACTIVE_LOANS} active loans`);
  }

  const copy = await inventoryService.checkOutCopy(book.id);
  const borrowedAt = clock.now();
  const loan = await loanRepository.create({
    memberId: member.id,
    bookId: book.id,
    copyId: copy.id,
    borrowedAt: borrowedAt.toISOString(),
    dueAt: clock.addDays(borrowedAt, LOAN_PERIOD_DAYS).toISOString(),
  });
  return toLoanView(loan, borrowedAt);
}

async function returnLoan(member, loanId) {
  const loan = await getLoan(member, loanId);
  if (loan.returnedAt !== null) {
    throw new ConflictError('Loan has already been returned');
  }

  const returnedAt = clock.now();
  const feeCents = calculateOverdueFee(new Date(loan.dueAt), returnedAt);
  const updated = await loanRepository.update(loan.id, {
    returnedAt: returnedAt.toISOString(),
    feeCents,
  });
  await inventoryService.checkInCopy(loan.copyId);
  if (feeCents > 0) {
    await memberService.chargeFee(loan.memberId, feeCents);
  }
  return toLoanView(updated, returnedAt);
}

module.exports = { LOAN_STATUSES, listLoans, getLoan, borrowBook, returnLoan };
