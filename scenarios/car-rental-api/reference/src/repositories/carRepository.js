const { buildSeedData } = require('../data/seed');

// In-memory car store standing in for a database table. Records are copied on
// the way in and out, the same way a database driver hands back rows.
let cars = [];
let nextId = 1;

function clone(car) {
  return { ...car };
}

// Restores the seed data. Runs at startup; tests call it between cases.
function reset() {
  cars = buildSeedData().cars.map(clone);
  nextId = Math.max(0, ...cars.map((car) => car.id)) + 1;
}

// Supported filters: ownerId, listed, city (any letter case), minSeats,
// maxDailyRateCents and transmission. A filter left undefined matches every car.
function matches(car, filter) {
  if (filter.ownerId !== undefined && car.ownerId !== filter.ownerId) {
    return false;
  }
  if (filter.listed !== undefined && car.listed !== filter.listed) {
    return false;
  }
  if (filter.city !== undefined && car.city.toLowerCase() !== filter.city.toLowerCase()) {
    return false;
  }
  if (filter.minSeats !== undefined && car.seats < filter.minSeats) {
    return false;
  }
  if (filter.maxDailyRateCents !== undefined && car.dailyRateCents > filter.maxDailyRateCents) {
    return false;
  }
  if (filter.transmission !== undefined && car.transmission !== filter.transmission) {
    return false;
  }
  return true;
}

// Cheapest first; cars with the same rate in id order.
function byDailyRate(a, b) {
  return a.dailyRateCents - b.dailyRateCents || a.id - b.id;
}

async function findAll(filter = {}) {
  return cars.filter((car) => matches(car, filter)).map(clone);
}

// One page of matching cars, cheapest first, and how many cars match in total.
async function search(filter, { offset, limit }) {
  const matching = cars.filter((car) => matches(car, filter)).sort(byDailyRate);
  return {
    items: matching.slice(offset, offset + limit).map(clone),
    total: matching.length,
  };
}

async function findById(id) {
  const car = cars.find((candidate) => candidate.id === id);
  return car ? clone(car) : null;
}

async function create(data) {
  const now = new Date().toISOString();
  const car = { id: nextId++, ...data, createdAt: now, updatedAt: now };
  cars.push(car);
  return clone(car);
}

async function update(id, changes) {
  const index = cars.findIndex((car) => car.id === id);
  if (index === -1) {
    return null;
  }
  cars[index] = { ...cars[index], ...changes, updatedAt: new Date().toISOString() };
  return clone(cars[index]);
}

reset();

module.exports = { reset, findAll, search, findById, create, update };
