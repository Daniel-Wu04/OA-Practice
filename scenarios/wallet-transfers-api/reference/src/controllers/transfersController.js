const transferService = require('../services/transferService');

async function createTransfer(req, res) {
  const transfer = await transferService.createTransfer(req.body ?? {}, req.user);
  res.status(201).json(transfer);
}

// Transfers the signed-in user sent or received. Optional ?direction=sent|received.
async function listTransfers(req, res) {
  const transfers = await transferService.listTransfers(req.user, { direction: req.query.direction });
  res.json(transfers);
}

async function getTransfer(req, res) {
  const transfer = await transferService.getTransferForUser(req.params.id, req.user);
  res.json(transfer);
}

module.exports = { createTransfer, listTransfers, getTransfer };
