const { buildSeedData } = require('../data/seed');

// In-memory booking store standing in for a database table.
let bookings = [];
let nextId = 1;

function clone(booking) {
  return { ...booking };
}

// Restores the seed data. Runs at startup; tests call it between cases.
function reset() {
  bookings = buildSeedData().bookings.map(clone);
  nextId = Math.max(0, ...bookings.map((booking) => booking.id)) + 1;
}

// Supported filters: carIds (a list), renterId and status. A filter left
// undefined matches every booking.
function matches(booking, filter) {
  if (filter.carIds !== undefined && !filter.carIds.includes(booking.carId)) {
    return false;
  }
  if (filter.renterId !== undefined && booking.renterId !== filter.renterId) {
    return false;
  }
  if (filter.status !== undefined && booking.status !== filter.status) {
    return false;
  }
  return true;
}

async function findAll(filter = {}) {
  return bookings.filter((booking) => matches(booking, filter)).map(clone);
}

async function findById(id) {
  const booking = bookings.find((candidate) => candidate.id === id);
  return booking ? clone(booking) : null;
}

// Confirmed bookings of one car that share at least one day with the range
// [startDate, endDate). YYYY-MM-DD strings sort in date order, so comparing
// them as strings is enough.
async function findOverlapping(carId, startDate, endDate) {
  return bookings
    .filter((booking) => booking.carId === carId && booking.status === 'confirmed')
    .filter((booking) => booking.startDate < endDate && startDate < booking.endDate)
    .map(clone);
}

async function create(data) {
  const now = new Date().toISOString();
  const booking = { id: nextId++, ...data, createdAt: now, updatedAt: now };
  bookings.push(booking);
  return clone(booking);
}

async function update(id, changes) {
  const index = bookings.findIndex((booking) => booking.id === id);
  if (index === -1) {
    return null;
  }
  bookings[index] = { ...bookings[index], ...changes, updatedAt: new Date().toISOString() };
  return clone(bookings[index]);
}

reset();

module.exports = { reset, findAll, findById, findOverlapping, create, update };
