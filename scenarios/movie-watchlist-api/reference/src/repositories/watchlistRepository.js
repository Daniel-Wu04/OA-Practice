const seed = require('../data/seed');

// In-memory watchlist store: one entry per user and movie, each entry either
// 'to-watch' or 'watched'.
let entries = [];
let nextId = 1;

function clone(entry) {
  return { ...entry };
}

// Restores the seed watchlists. Runs at startup and between tests.
function reset() {
  entries = seed.watchlist.map(clone);
  nextId = Math.max(0, ...entries.map((entry) => entry.id)) + 1;
}

async function findByUser(userId, { status } = {}) {
  return entries
    .filter((entry) => entry.userId === userId && (status === undefined || entry.status === status))
    .map(clone);
}

async function findOne(userId, movieId) {
  const entry = entries.find(
    (candidate) => candidate.userId === userId && candidate.movieId === movieId,
  );
  return entry ? clone(entry) : null;
}

async function create(data) {
  const entry = { id: nextId++, ...data };
  entries.push(entry);
  return clone(entry);
}

async function update(id, changes) {
  const entry = entries.find((candidate) => candidate.id === id);
  if (!entry) {
    return null;
  }
  Object.assign(entry, changes);
  return clone(entry);
}

async function remove(id) {
  const index = entries.findIndex((entry) => entry.id === id);
  if (index === -1) {
    return false;
  }
  entries.splice(index, 1);
  return true;
}

reset();

module.exports = { reset, findByUser, findOne, create, update, remove };
