const { buildSeedData } = require('../data/seed');

// In-memory ledger. One row per balance change: a deposit, or one side of a
// transfer. Rows are never edited or deleted once written.
let transactions = [];
let nextId = 1;

function clone(transaction) {
  return { ...transaction };
}

// Restores the seed data. Used at startup and between tests.
function reset() {
  transactions = buildSeedData().transactions.map(clone);
  nextId = transactions.reduce((max, transaction) => Math.max(max, transaction.id), 0) + 1;
}

// Every field in the filter must match exactly; undefined values are ignored.
function matches(transaction, filter) {
  return Object.entries(filter).every(
    ([field, value]) => value === undefined || transaction[field] === value,
  );
}

async function findAll(filter = {}) {
  return transactions.filter((transaction) => matches(transaction, filter)).map(clone);
}

async function findById(id) {
  const transaction = transactions.find((candidate) => candidate.id === id);
  return transaction ? clone(transaction) : null;
}

async function create(data) {
  const transaction = {
    id: nextId++,
    transferId: null,
    counterpartyId: null,
    ...data,
    createdAt: new Date().toISOString(),
  };
  transactions.push(transaction);
  return clone(transaction);
}

reset();

module.exports = { reset, findAll, findById, create };
