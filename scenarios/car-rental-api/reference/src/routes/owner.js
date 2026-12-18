const express = require('express');
const ownerController = require('../controllers/ownerController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// The signed-in owner's own cars and the bookings made on them.
router.use(authenticate, requireRole('owner'));

router.get('/cars', ownerController.listMyCars);
router.get('/bookings', ownerController.listMyBookings);
router.post('/blocked-renters', ownerController.blockRenter);

module.exports = router;
