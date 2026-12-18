const bookingService = require('../services/bookingService');
const carService = require('../services/carService');
const { NotFoundError } = require('../utils/errors');

async function createBooking(req, res) {
  const car = await carService.findCar(req.params.id);
  if (!car) {
    throw new NotFoundError('Car not found');
  }
  const booking = await bookingService.createBooking(car, req.body ?? {}, req.user);
  res.status(201).json(booking);
}

// The signed-in renter's own bookings.
async function listMyBookings(req, res) {
  const bookings = await bookingService.listRenterBookings(req.user, { status: req.query.status });
  res.json(bookings);
}

async function getBooking(req, res) {
  const booking = await bookingService.findBookingForUser(req.params.id, req.user);
  if (!booking) {
    throw new NotFoundError('Booking not found');
  }
  res.json(booking);
}

async function cancelBooking(req, res) {
  const booking = await bookingService.findBookingForUser(req.params.id, req.user);
  if (!booking) {
    throw new NotFoundError('Booking not found');
  }
  const cancelled = await bookingService.cancelBooking(booking, req.user);
  res.json(cancelled);
}

// Every booking of one car, for its owner. requireCarOwner has loaded the car.
async function listCarBookings(req, res) {
  const bookings = await bookingService.listCarBookings(req.car, { status: req.query.status });
  res.json(bookings);
}

module.exports = {
  createBooking,
  listMyBookings,
  getBooking,
  cancelBooking,
  listCarBookings,
};
