const transactionRepository = require('../repositories/transactionRepository');
const walletService = require('./walletService');
const { NotFoundError } = require('../utils/errors');
const { paginate, parsePagination } = require('../utils/pagination');
const { parseId, validateTransactionType } = require('../utils/validation');

// The signed-in user's ledger, newest first, one page at a time.
// Optional filter: ?type=deposit|transfer_in|transfer_out.
async function listTransactions(user, query = {}) {
  const paging = parsePagination(query);
  validateTransactionType(query.type);

  const wallet = await walletService.getWalletForUser(user.id);
  const transactions = await transactionRepository.findAll({ walletId: wallet.id, type: query.type });
  transactions.sort((a, b) => b.id - a.id);
  return paginate(transactions, paging);
}

// One ledger row, for the detail view of the history screen.
async function getTransaction(transactionId, user) {
  const id = parseId(transactionId);
  const transaction = id ? await transactionRepository.findById(id) : null;
  if (!transaction || transaction.userId !== user.id) {
    throw new NotFoundError('Transaction not found');
  }
  return transaction;
}

module.exports = { listTransactions, getTransaction };
