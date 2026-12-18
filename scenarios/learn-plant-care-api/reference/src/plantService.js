const plantRepository = require('./plantRepository');
const { NotFoundError, ValidationError } = require('./errors');

const DAY_MS = 24 * 60 * 60 * 1000;

// Dates are plain `YYYY-MM-DD` strings in UTC.
function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date, days) {
  const time = Date.parse(`${date}T00:00:00Z`) + days * DAY_MS;
  return new Date(time).toISOString().slice(0, 10);
}

// What the API sends back: the stored plant plus the date it next needs water.
function toView(plant) {
  const nextWatering = plant.lastWatered ? addDays(plant.lastWatered, plant.waterEveryDays) : null;
  return { ...plant, nextWatering };
}

function validateNewPlant(input) {
  if (typeof input.name !== 'string' || input.name.trim() === '') {
    throw new ValidationError('name is required');
  }
  if (!Number.isInteger(input.waterEveryDays) || input.waterEveryDays < 1) {
    throw new ValidationError('waterEveryDays must be a whole number of days, at least 1');
  }
  if (input.room !== undefined && typeof input.room !== 'string') {
    throw new ValidationError('room must be a string');
  }
}

async function listPlants({ room } = {}) {
  const plants = await plantRepository.findAll({ room });
  return plants.map(toView);
}

async function getPlant(id) {
  const plant = await plantRepository.findById(id);
  if (!plant) {
    throw new NotFoundError(`Plant ${id} not found`);
  }
  return toView(plant);
}

async function addPlant(input) {
  validateNewPlant(input);
  const plant = await plantRepository.create({
    name: input.name.trim(),
    room: input.room === undefined ? null : input.room.trim(),
    waterEveryDays: input.waterEveryDays,
    lastWatered: null,
  });
  return toView(plant);
}

// Records that the plant was watered today.
async function waterPlant(id) {
  const plant = await plantRepository.findById(id);
  if (!plant) {
    throw new NotFoundError(`Plant ${id} not found`);
  }
  const updated = await plantRepository.update(plant.id, { lastWatered: today() });
  return toView(updated);
}

module.exports = { listPlants, getPlant, addPlant, waterPlant };
