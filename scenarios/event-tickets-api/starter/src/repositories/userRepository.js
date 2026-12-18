const { buildSeedData } = require('../data/seed');

// In-memory user store. Accounts are managed by another service; this API
// only reads them to identify the caller.
let users = [];

function clone(user) {
  return { ...user };
}

// Restores the seed data. Used at startup and between tests.
function reset() {
  users = buildSeedData().users.map(clone);
}

async function findAll() {
  return users.map(clone);
}

async function findById(id) {
  const user = users.find((candidate) => candidate.id === id);
  return user ? clone(user) : null;
}

reset();

module.exports = { reset, findAll, findById };
