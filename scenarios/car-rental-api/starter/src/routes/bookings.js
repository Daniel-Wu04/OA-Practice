const express = require('express');
const bookingsController = require('../controllers/bookingsController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// A booking can be read by its renter or by the car's owner; only the renter
// lists and cancels their bookings here (owners use /owner/bookings).
router.use(authenticate);

router.get('/', requireRole('renter'), bookingsController.listMyBookings);
router.get('/:id', bookingsController.getBooking);
router.post('/:id/cancel', bookingsController.cancelBooking);

module.exports = router;
