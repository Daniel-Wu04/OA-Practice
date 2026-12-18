const transactionService = require('../services/transactionService');

// Responds with { items, page, limit, total, totalPages }.
async function listTransactions(req, res) {
  const page = await transactionService.listTransactions(req.user, req.query);
  res.json(page);
}

async function getTransaction(req, res) {
  const transaction = await transactionService.getTransaction(req.params.id, req.user);
  res.json(transaction);
}

module.exports = { listTransactions, getTransaction };
