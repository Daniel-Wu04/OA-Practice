const seed = require('../data/seed');

// In-memory user store. Accounts are created by a separate sign-up service;
// this API only reads them to identify the caller.
let users = [];

function clone(user) {
  return { ...user };
}

// Restores the seed users. Runs at startup and between tests.
function reset() {
  users = seed.users.map(clone);
}

async function findById(id) {
  const user = users.find((candidate) => candidate.id === id);
  return user ? clone(user) : null;
}

reset();

module.exports = { reset, findById };
