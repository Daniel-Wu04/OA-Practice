const walletService = require('../services/walletService');

async function getWallet(req, res) {
  const wallet = await walletService.getMyWallet(req.user);
  res.json(wallet);
}

// Responds with the ledger row the deposit created.
async function deposit(req, res) {
  const transaction = await walletService.deposit(req.body ?? {}, req.user);
  res.status(201).json(transaction);
}

module.exports = { getWallet, deposit };
