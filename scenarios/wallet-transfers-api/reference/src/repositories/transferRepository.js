const { buildSeedData } = require('../data/seed');

// In-memory transfer store. A transfer is the record of one payment between
// two users; the money itself moves through the two ledger rows it creates.
let transfers = [];
let nextId = 1;

function clone(transfer) {
  return { ...transfer };
}

// Restores the seed data. Used at startup and between tests.
function reset() {
  transfers = buildSeedData().transfers.map(clone);
  nextId = transfers.reduce((max, transfer) => Math.max(max, transfer.id), 0) + 1;
}

// direction: 'sent', 'received', or undefined for both.
function involves(transfer, userId, direction) {
  const sent = transfer.fromUserId === userId;
  const received = transfer.toUserId === userId;
  if (direction === 'sent') {
    return sent;
  }
  if (direction === 'received') {
    return received;
  }
  return sent || received;
}

async function findForUser(userId, direction) {
  return transfers.filter((transfer) => involves(transfer, userId, direction)).map(clone);
}

async function findById(id) {
  const transfer = transfers.find((candidate) => candidate.id === id);
  return transfer ? clone(transfer) : null;
}

async function create(data) {
  const transfer = { id: nextId++, ...data, createdAt: new Date().toISOString() };
  transfers.push(transfer);
  return clone(transfer);
}

reset();

module.exports = { reset, findForUser, findById, create };
