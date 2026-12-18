const carService = require('../services/carService');
const { ForbiddenError, NotFoundError } = require('../utils/errors');

// Use after authenticate on routes that manage one car (/cars/:id/...).
// Loads the car into req.car for the controller.
async function requireCarOwner(req, res, next) {
  const car = await carService.findCar(req.params.id);
  if (!car) {
    throw new NotFoundError('Car not found');
  }
  if (car.ownerId !== req.user.id) {
    throw new ForbiddenError('You can only manage your own cars');
  }
  req.car = car;
  next();
}

module.exports = { requireCarOwner };
