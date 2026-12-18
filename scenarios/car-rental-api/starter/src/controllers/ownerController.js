const bookingService = require('../services/bookingService');
const carService = require('../services/carService');

// Every handler here acts for the signed-in owner in req.user.

async function listMyCars(req, res) {
  const cars = await carService.listOwnerCars(req.user);
  res.json(cars);
}

async function listMyBookings(req, res) {
  const bookings = await bookingService.listOwnerBookings(req.user, {
    carId: req.query.carId,
    status: req.query.status,
  });
  res.json(bookings);
}

module.exports = { listMyCars, listMyBookings };
