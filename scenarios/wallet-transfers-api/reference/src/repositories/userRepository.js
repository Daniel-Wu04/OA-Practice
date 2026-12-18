const { buildSeedData } = require('../data/seed');

// In-memory user store. Sign-up and profile edits belong to the accounts
// service; this API only reads users.
let users = [];

function clone(user) {
  return { ...user };
}

// Restores the seed data. Used at startup and between tests.
function reset() {
  users = buildSeedData().users.map(clone);
}

async function findById(id) {
  const user = users.find((candidate) => candidate.id === id);
  return user ? clone(user) : null;
}

// Users whose name contains the term, or whose email is exactly the term.
async function search(term) {
  return users
    .filter((user) => user.name.toLowerCase().includes(term) || user.email === term)
    .map(clone);
}

reset();

module.exports = { reset, findById, search };
