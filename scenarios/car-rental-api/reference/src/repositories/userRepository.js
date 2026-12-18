const { buildSeedData } = require('../data/seed');

// In-memory user store standing in for the accounts table. Records are copied
// on the way in and out, the same way a database driver hands back rows.
let users = [];

function clone(user) {
  return { ...user };
}

// Restores the seed data. Runs at startup; tests call it between cases.
function reset() {
  users = buildSeedData().users.map(clone);
}

async function findById(id) {
  const user = users.find((candidate) => candidate.id === id);
  return user ? clone(user) : null;
}

async function update(id, changes) {
  const index = users.findIndex((user) => user.id === id);
  if (index === -1) {
    return null;
  }
  users[index] = { ...users[index], ...changes };
  return clone(users[index]);
}

reset();

module.exports = { reset, findById, update };
