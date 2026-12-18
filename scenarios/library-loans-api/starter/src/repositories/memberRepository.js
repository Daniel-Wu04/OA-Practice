const seed = require('../data/seed');

// In-memory store for members. Reads return snapshots of the stored records,
// so callers cannot change stored data by accident.
let members = [];

function reset() {
  members = seed.members.map((member) => ({ ...member }));
}

async function findAll() {
  return members.map((member) => ({ ...member }));
}

async function findById(id) {
  const found = members.find((member) => member.id === id);
  return found ? { ...found } : null;
}

async function update(id, changes) {
  const index = members.findIndex((member) => member.id === id);
  if (index === -1) {
    return null;
  }
  members[index] = { ...members[index], ...changes, id };
  return { ...members[index] };
}

reset();

module.exports = { reset, findAll, findById, update };
