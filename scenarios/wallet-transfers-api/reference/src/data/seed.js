// Sample data loaded into the in-memory repositories at startup and by reset().
// Timestamps are relative to the current time, so the rolling 24-hour
// transfer limit behaves the same whenever the data is loaded.
const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days) {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

const USERS = [
  { id: 1, name: 'Alice Morgan', email: 'alice.morgan@example.com', status: 'active' },
  { id: 2, name: 'Ben Carter', email: 'ben.carter@example.com', status: 'active' },
  { id: 3, name: 'Mei Lin', email: 'mei.lin@example.com', status: 'active' },
  { id: 4, name: 'Omar Haddad', email: 'omar.haddad@example.com', status: 'suspended' },
  { id: 5, name: 'Sam Okoro', email: 'sam.okoro@example.com', status: 'active' },
];

function buildSeedData() {
  const openedAt = daysAgo(60);
  const users = USERS.map((user) => ({ ...user, createdAt: openedAt }));
  const wallets = users.map((user) => ({
    id: user.id,
    userId: user.id,
    currency: 'GBP',
    balanceCents: 0,
    createdAt: openedAt,
    updatedAt: openedAt,
  }));
  const transactions = [];
  const transfers = [];

  // Applies one ledger entry to a wallet, the same way the wallet service does,
  // so every seeded balance matches its history.
  function record(userId, entry, createdAt) {
    const wallet = wallets.find((candidate) => candidate.userId === userId);
    wallet.balanceCents += entry.type === 'transfer_out' ? -entry.amountCents : entry.amountCents;
    wallet.updatedAt = createdAt;
    transactions.push({
      id: transactions.length + 1,
      walletId: wallet.id,
      userId,
      transferId: null,
      counterpartyId: null,
      ...entry,
      balanceAfterCents: wallet.balanceCents,
      createdAt,
    });
  }

  function deposit(userId, amountCents, days) {
    record(userId, { type: 'deposit', amountCents, description: 'Card top-up' }, daysAgo(days));
  }

  function transfer(fromUserId, toUserId, amountCents, note, days) {
    const createdAt = daysAgo(days);
    const id = transfers.length + 1;
    transfers.push({ id, fromUserId, toUserId, amountCents, currency: 'GBP', note, status: 'completed', createdAt });
    const shared = { amountCents, transferId: id, description: note };
    record(fromUserId, { type: 'transfer_out', counterpartyId: toUserId, ...shared }, createdAt);
    record(toUserId, { type: 'transfer_in', counterpartyId: fromUserId, ...shared }, createdAt);
  }

  deposit(1, 10000, 30);
  deposit(3, 40000, 29);
  deposit(2, 5000, 28);
  transfer(1, 2, 2500, 'Concert tickets', 20);
  transfer(3, 1, 6000, 'Rent share', 15);
  deposit(1, 2000, 10);
  transfer(2, 3, 3500, 'Groceries', 8);
  transfer(1, 3, 4000, 'Weekend in Brighton', 5);
  deposit(4, 1000, 4);
  transfer(3, 1, 1000, 'Coffee', 2);
  deposit(1, 500, 1);

  return { users, wallets, transactions, transfers };
}

module.exports = { buildSeedData };
