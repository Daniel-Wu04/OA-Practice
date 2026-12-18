const express = require('express');
const carsController = require('../controllers/carsController');
const bookingsController = require('../controllers/bookingsController');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireCarOwner } = require('../middleware/ownership');
const { paginate } = require('../middleware/pagination');

const router = express.Router();

// Searching and viewing cars is public.
router.get('/', paginate, carsController.searchCars);
router.get('/:id', carsController.getCar);

// Owners list new cars and manage the ones they own.
router.post('/', authenticate, requireRole('owner'), carsController.createCar);
router.patch('/:id', authenticate, requireCarOwner, carsController.updateCar);
router.get('/:id/bookings', authenticate, requireCarOwner, bookingsController.listCarBookings);

// Renters book cars.
router.post('/:id/bookings', authenticate, requireRole('renter'), bookingsController.createBooking);

module.exports = router;
