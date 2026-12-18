const { buildSeedData } = require('../data/seed');

// In-memory order store standing in for a database table.
let orders = [];
let nextId = 1;

function clone(order) {
  return { ...order };
}

// Restores the seed data. Used at startup and between tests.
function reset() {
  orders = buildSeedData().orders.map(clone);
  nextId = orders.reduce((max, order) => Math.max(max, order.id), 0) + 1;
}

// Every field in the filter must match exactly; undefined values are ignored.
function matches(order, filter) {
  return Object.entries(filter).every(
    ([field, value]) => value === undefined || order[field] === value,
  );
}

async function findAll(filter = {}) {
  return orders.filter((order) => matches(order, filter)).map(clone);
}

async function findById(id) {
  const order = orders.find((candidate) => candidate.id === id);
  return order ? clone(order) : null;
}

// Number of tickets held by confirmed orders for one event.
async function countTickets(eventId) {
  return orders
    .filter((order) => order.eventId === eventId && order.status === 'confirmed')
    .reduce((total, order) => total + order.quantity, 0);
}

async function create(data) {
  const now = new Date().toISOString();
  const order = { id: nextId++, ...data, createdAt: now, updatedAt: now };
  orders.push(order);
  return clone(order);
}

async function update(id, changes) {
  const index = orders.findIndex((order) => order.id === id);
  if (index === -1) {
    return null;
  }
  orders[index] = { ...orders[index], ...changes, updatedAt: new Date().toISOString() };
  return clone(orders[index]);
}

reset();

module.exports = { reset, findAll, findById, countTickets, create, update };
