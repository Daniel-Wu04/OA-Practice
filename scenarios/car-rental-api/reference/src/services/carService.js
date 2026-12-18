const carRepository = require('../repositories/carRepository');
const { BadRequestError } = require('../utils/errors');
const {
  CAR_FIELDS,
  TRANSMISSIONS,
  parseId,
  parsePositiveInt,
  pick,
  validateCar,
} = require('../utils/validation');

const TEXT_FIELDS = ['make', 'model', 'city', 'description'];

function trimText(data) {
  const result = { ...data };
  for (const field of TEXT_FIELDS) {
    if (typeof result[field] === 'string') {
      result[field] = result[field].trim();
    }
  }
  return result;
}

// Turns the search query string into a repository filter. Only listed cars
// show up in search.
function buildSearchFilter(query) {
  const filter = { listed: true };
  if (typeof query.city === 'string' && query.city.trim() !== '') {
    filter.city = query.city.trim();
  }
  if (query.seats !== undefined) {
    filter.minSeats = parsePositiveInt(query.seats);
    if (filter.minSeats === null) {
      throw new BadRequestError('seats must be a positive whole number');
    }
  }
  if (query.maxRate !== undefined) {
    filter.maxDailyRateCents = parsePositiveInt(query.maxRate);
    if (filter.maxDailyRateCents === null) {
      throw new BadRequestError('maxRate must be a positive whole number of cents');
    }
  }
  if (query.transmission !== undefined) {
    if (!TRANSMISSIONS.includes(query.transmission)) {
      throw new BadRequestError(`transmission must be one of: ${TRANSMISSIONS.join(', ')}`);
    }
    filter.transmission = query.transmission;
  }
  return filter;
}

// `pagination` comes from the paginate middleware: { page, limit, offset }.
async function searchCars(query, pagination) {
  const { items, total } = await carRepository.search(buildSearchFilter(query), pagination);
  return { items, page: pagination.page, limit: pagination.limit, total };
}

// Looks a car up by the id in the URL. Returns null when there is no such car.
async function findCar(carId) {
  const id = parseId(carId);
  return id === null ? null : carRepository.findById(id);
}

// Every car the owner has, listed or not, oldest listing first.
async function listOwnerCars(owner) {
  const cars = await carRepository.findAll({ ownerId: owner.id });
  return cars.sort((a, b) => a.id - b.id);
}

async function createCar(input, owner) {
  const data = trimText({ listed: true, ...pick(input, CAR_FIELDS) });
  validateCar(data);
  return carRepository.create({ ...data, ownerId: owner.id });
}

async function updateCar(car, input) {
  const changes = trimText(pick(input, CAR_FIELDS));
  if (Object.keys(changes).length === 0) {
    throw new BadRequestError(`Send at least one of: ${CAR_FIELDS.join(', ')}`);
  }
  validateCar({ ...car, ...changes });
  return carRepository.update(car.id, changes);
}

module.exports = { searchCars, findCar, listOwnerCars, createCar, updateCar };
