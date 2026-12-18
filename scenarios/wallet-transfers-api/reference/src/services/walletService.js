const config = require('../config');
const transactionRepository = require('../repositories/transactionRepository');
const walletRepository = require('../repositories/walletRepository');
const { NotFoundError } = require('../utils/errors');
const { validateAmount } = require('../utils/validation');

// The fields a client sees for a wallet.
function toWalletView(wallet) {
  return {
    id: wallet.id,
    userId: wallet.userId,
    currency: wallet.currency,
    balanceCents: wallet.balanceCents,
    updatedAt: wallet.updatedAt,
  };
}

async function getWalletForUser(userId) {
  const wallet = await walletRepository.findByUserId(userId);
  if (!wallet) {
    throw new NotFoundError('Wallet not found');
  }
  return wallet;
}

async function getMyWallet(user) {
  const wallet = await getWalletForUser(user.id);
  return toWalletView(wallet);
}

// Moves money in or out of a wallet and writes the matching ledger row.
// Outgoing transfers take money out; every other entry type adds it.
async function applyEntry(wallet, entry) {
  const deltaCents = entry.type === 'transfer_out' ? -entry.amountCents : entry.amountCents;
  const updated = await walletRepository.adjustBalance(wallet.id, deltaCents);
  return transactionRepository.create({
    walletId: wallet.id,
    userId: wallet.userId,
    ...entry,
    balanceAfterCents: updated.balanceCents,
  });
}

// A card top-up. Card payments are settled by the payment provider before
// this is called, so the money is available straight away.
async function deposit(input, user) {
  const amountCents = validateAmount(input.amountCents, config.maxDepositCents);
  const wallet = await getWalletForUser(user.id);
  return applyEntry(wallet, { type: 'deposit', amountCents, description: 'Card top-up' });
}

module.exports = {
  toWalletView,
  getWalletForUser,
  getMyWallet,
  applyEntry,
  deposit,
};
