const { buildSeedData } = require('../data/seed');

// In-memory wallet store standing in for a database table. Every user has
// exactly one wallet. Records are copied on the way in and out, the same way
// a database driver returns rows.
let wallets = [];

function clone(wallet) {
  return { ...wallet };
}

// Restores the seed data. Used at startup and between tests.
function reset() {
  wallets = buildSeedData().wallets.map(clone);
}

async function findByUserId(userId) {
  const wallet = wallets.find((candidate) => candidate.userId === userId);
  return wallet ? clone(wallet) : null;
}

// Adds deltaCents to the stored balance (a negative delta takes money out)
// and returns the updated wallet. The change is applied to the stored row, so
// it never depends on a copy the caller read earlier.
async function adjustBalance(id, deltaCents) {
  const wallet = wallets.find((candidate) => candidate.id === id);
  if (!wallet) {
    return null;
  }
  wallet.balanceCents += deltaCents;
  wallet.updatedAt = new Date().toISOString();
  return clone(wallet);
}

reset();

module.exports = { reset, findByUserId, adjustBalance };
