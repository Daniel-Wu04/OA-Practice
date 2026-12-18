const carService = require('../services/carService');
const { NotFoundError } = require('../utils/errors');

// Controllers turn HTTP requests into service calls. Ids from the URL are
// resolved to records at this edge (here or in middleware), so the services
// work with loaded records. In Express 5 anything thrown here, or in a service,
// reaches the error handler on its own.

async function searchCars(req, res) {
  const result = await carService.searchCars(req.query, req.pagination);
  res.json(result);
}

// Unlisted cars stay private; their owner sees them under /owner/cars.
async function getCar(req, res) {
  const car = await carService.findCar(req.params.id);
  if (!car || !car.listed) {
    throw new NotFoundError('Car not found');
  }
  res.json(car);
}

async function createCar(req, res) {
  const car = await carService.createCar(req.body ?? {}, req.user);
  res.status(201).json(car);
}

// requireCarOwner has already loaded the car into req.car.
async function updateCar(req, res) {
  const car = await carService.updateCar(req.car, req.body ?? {});
  res.json(car);
}

module.exports = { searchCars, getCar, createCar, updateCar };
