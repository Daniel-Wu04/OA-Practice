const config = require('../config');
const transactionRepository = require('../repositories/transactionRepository');
const transferRepository = require('../repositories/transferRepository');
const userRepository = require('../repositories/userRepository');
const walletService = require('./walletService');
const { BadRequestError, ConflictError, NotFoundError, UnprocessableError } = require('../utils/errors');
const { parseId, validateDirection, validateTransferInput } = require('../utils/validation');

const DAY_MS = 24 * 60 * 60 * 1000;

// Total sent from a wallet in the 24 hours before `now`, in pence.
async function sentInLastDay(walletId, now) {
  const since = now - DAY_MS;
  const outgoing = await transactionRepository.findAll({ walletId, type: 'transfer_out' });
  return outgoing
    .filter((entry) => Date.parse(entry.createdAt) > since)
    .reduce((total, entry) => total + entry.amountCents, 0);
}

async function createTransfer(input, sender) {
  const { toUserId, amountCents, note } = validateTransferInput(input);
  if (toUserId === sender.id) {
    throw new BadRequestError('You cannot send money to yourself');
  }

  const recipient = await userRepository.findById(toUserId);
  if (!recipient) {
    throw new NotFoundError('Recipient not found');
  }
  if (recipient.status !== 'active') {
    throw new ConflictError(`${recipient.name} cannot receive payments right now`);
  }

  const fromWallet = await walletService.getWalletForUser(sender.id);
  const toWallet = await walletService.getWalletForUser(recipient.id);
  if (amountCents > fromWallet.balanceCents) {
    throw new UnprocessableError('Insufficient funds');
  }
  const alreadySent = await sentInLastDay(fromWallet.id, Date.now());
  if (alreadySent + amountCents > config.dailyTransferLimitCents) {
    throw new UnprocessableError('This transfer would take you over your daily sending limit');
  }

  const transfer = await transferRepository.create({
    fromUserId: sender.id,
    toUserId: recipient.id,
    amountCents,
    currency: fromWallet.currency,
    note,
    status: 'completed',
  });

  // Both sides of the payment, each with its own ledger row.
  await walletService.applyEntry(fromWallet, {
    type: 'transfer_out',
    amountCents,
    transferId: transfer.id,
    counterpartyId: recipient.id,
    description: note || `Payment to ${recipient.name}`,
  });
  await walletService.applyEntry(toWallet, {
    type: 'transfer_in',
    amountCents,
    transferId: transfer.id,
    counterpartyId: sender.id,
    description: note || `Payment from ${sender.name}`,
  });

  return transfer;
}

// Newest first.
async function listTransfers(user, { direction } = {}) {
  validateDirection(direction);
  const transfers = await transferRepository.findForUser(user.id, direction);
  return transfers.sort((a, b) => b.id - a.id);
}

// A transfer the caller took no part in is reported as missing rather than
// forbidden, so transfer ids cannot be probed.
async function getTransferForUser(transferId, user) {
  const id = parseId(transferId);
  const transfer = id ? await transferRepository.findById(id) : null;
  if (!transfer || (transfer.fromUserId !== user.id && transfer.toUserId !== user.id)) {
    throw new NotFoundError('Transfer not found');
  }
  return transfer;
}

module.exports = {
  createTransfer,
  listTransfers,
  getTransferForUser,
};
