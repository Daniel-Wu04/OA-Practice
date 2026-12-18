const config = require('../config');
const bookingRepository = require('../repositories/bookingRepository');
const carRepository = require('../repositories/carRepository');
const userRepository = require('../repositories/userRepository');
const { quoteRental, refundFor } = require('./pricing');
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = require('../utils/errors');
const { daysBetween, parseDay, today } = require('../utils/dates');
const { parseId, validateBookingStatus } = require('../utils/validation');

// Soonest start first; bookings that start on the same day in id order.
function bySoonest(a, b) {
  return a.startDate.localeCompare(b.startDate) || a.id - b.id;
}

async function createBooking(car, input, renter) {
  if (!car.listed) {
    throw new ConflictError('This car is not available for booking');
  }
  const owner = await userRepository.findById(car.ownerId);
  if (owner && (owner.blockedRenterIds ?? []).includes(renter.id)) {
    throw new ForbiddenError('The owner of this car is not accepting bookings from you');
  }

  const startDate = parseDay(input.startDate);
  const endDate = parseDay(input.endDate);
  if (startDate === null || endDate === null) {
    throw new BadRequestError('startDate and endDate must be dates in YYYY-MM-DD format');
  }
  if (startDate < today()) {
    throw new BadRequestError('startDate cannot be in the past');
  }
  const days = daysBetween(startDate, endDate);
  if (days < 1) {
    throw new BadRequestError('endDate must be after startDate');
  }
  if (days > config.maxRentalDays) {
    throw new BadRequestError(`A booking can last at most ${config.maxRentalDays} days`);
  }

  const clashes = await bookingRepository.findOverlapping(car.id, startDate, endDate);
  if (clashes.length > 0) {
    throw new ConflictError('The car is already booked on some of those days');
  }

  return bookingRepository.create({
    carId: car.id,
    renterId: renter.id,
    startDate,
    endDate,
    days,
    dailyRateCents: car.dailyRateCents,
    ...quoteRental(car.dailyRateCents, days),
    currency: config.currency,
    status: 'confirmed',
  });
}

// A booking is visible to its renter and to the owner of the car. Anyone else
// gets null, the same as for a booking that does not exist, so ids cannot be probed.
async function findBookingForUser(bookingId, user) {
  const id = parseId(bookingId);
  const booking = id === null ? null : await bookingRepository.findById(id);
  if (!booking || booking.renterId === user.id) {
    return booking;
  }
  const car = await carRepository.findById(booking.carId);
  return car && car.ownerId === user.id ? booking : null;
}

async function listRenterBookings(renter, { status } = {}) {
  validateBookingStatus(status);
  const bookings = await bookingRepository.findAll({ renterId: renter.id, status });
  return bookings.sort(bySoonest);
}

async function listCarBookings(car, { status } = {}) {
  validateBookingStatus(status);
  const bookings = await bookingRepository.findAll({ carIds: [car.id], status });
  return bookings.sort(bySoonest);
}

// Bookings on any of the owner's cars. A carId narrows the list to one of them.
async function listOwnerBookings(owner, { carId, status } = {}) {
  validateBookingStatus(status);
  const cars = await carRepository.findAll({ ownerId: owner.id });
  let carIds = cars.map((car) => car.id);
  if (carId !== undefined) {
    carIds = carIds.filter((id) => id === parseId(carId));
  }
  const bookings = await bookingRepository.findAll({ carIds, status });
  return bookings.sort(bySoonest);
}

async function cancelBooking(booking, user) {
  if (booking.renterId !== user.id) {
    throw new ForbiddenError('Only the renter can cancel this booking');
  }
  if (booking.status === 'cancelled') {
    throw new ConflictError('This booking is already cancelled');
  }
  const daysUntilStart = daysBetween(today(), booking.startDate);
  if (daysUntilStart < 1) {
    throw new ConflictError('A booking cannot be cancelled once the rental has started');
  }
  return bookingRepository.update(booking.id, {
    status: 'cancelled',
    refundCents: refundFor(booking, daysUntilStart),
    cancelledAt: new Date().toISOString(),
  });
}

// Adds a renter to the owner's blocklist; see the check in createBooking.
async function blockRenter(owner, input) {
  const { renterId } = input;
  if (!Number.isInteger(renterId) || renterId < 1) {
    throw new BadRequestError('renterId must be a positive whole number');
  }
  const renter = await userRepository.findById(renterId);
  if (!renter || renter.role !== 'renter') {
    throw new NotFoundError('Renter not found');
  }
  const blocked = new Set(owner.blockedRenterIds ?? []).add(renterId);
  const blockedRenterIds = [...blocked].sort((a, b) => a - b);
  await userRepository.update(owner.id, { blockedRenterIds });
  return { blockedRenterIds };
}

module.exports = {
  createBooking,
  findBookingForUser,
  listRenterBookings,
  listCarBookings,
  listOwnerBookings,
  cancelBooking,
  blockRenter,
};
