const { buildSeedData } = require('../data/seed');

// In-memory event store standing in for a database table. Records are copied
// on the way in and out, the same way a database driver returns rows.
let events = [];
let nextId = 1;

function clone(event) {
  return { ...event };
}

// Restores the seed data. Used at startup and between tests.
function reset() {
  events = buildSeedData().events.map(clone);
  nextId = events.reduce((max, event) => Math.max(max, event.id), 0) + 1;
}

// Supported filters: organiserId, city, startsAfter (ISO date).
function matches(event, filter) {
  if (filter.organiserId !== undefined && event.organiserId !== filter.organiserId) {
    return false;
  }
  if (filter.city !== undefined && event.city.toLowerCase() !== filter.city.toLowerCase()) {
    return false;
  }
  if (filter.startsAfter !== undefined && Date.parse(event.startsAt) <= Date.parse(filter.startsAfter)) {
    return false;
  }
  return true;
}

async function findAll(filter = {}) {
  return events.filter((event) => matches(event, filter)).map(clone);
}

async function findById(id) {
  const event = events.find((candidate) => candidate.id === id);
  return event ? clone(event) : null;
}

async function create(data) {
  const now = new Date().toISOString();
  const event = { id: nextId++, ...data, createdAt: now, updatedAt: now };
  events.push(event);
  return clone(event);
}

async function update(id, changes) {
  const index = events.findIndex((event) => event.id === id);
  if (index === -1) {
    return null;
  }
  events[index] = { ...events[index], ...changes, updatedAt: new Date().toISOString() };
  return clone(events[index]);
}

reset();

module.exports = { reset, findAll, findById, create, update };
