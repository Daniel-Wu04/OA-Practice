const loanService = require('../services/loanService');
const { BadRequestError } = require('../utils/errors');
const { requireId } = require('../utils/validation');

async function listLoans(req, res) {
  const { status } = req.query;
  if (status !== undefined && !loanService.LOAN_STATUSES.includes(status)) {
    throw new BadRequestError(`status must be one of: ${loanService.LOAN_STATUSES.join(', ')}`);
  }
  const memberId =
    req.query.memberId === undefined ? undefined : requireId(req.query.memberId, 'memberId');

  const loans = await loanService.listLoans(req.member, { memberId, status });
  res.json(loans);
}

async function getLoan(req, res) {
  const id = requireId(req.params.id, 'id');
  const loan = await loanService.getLoan(req.member, id);
  res.json(loan);
}

async function borrowBook(req, res) {
  const body = req.body ?? {};
  const bookId = requireId(body.bookId, 'bookId');
  const loan = await loanService.borrowBook(req.member, bookId);
  res.status(201).json(loan);
}

async function returnLoan(req, res) {
  const id = requireId(req.params.id, 'id');
  const loan = await loanService.returnLoan(req.member, id);
  res.json(loan);
}

module.exports = { listLoans, getLoan, borrowBook, returnLoan };
