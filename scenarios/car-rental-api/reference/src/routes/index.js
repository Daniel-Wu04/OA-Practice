const express = require('express');
const carRoutes = require('./cars');
const bookingRoutes = require('./bookings');
const ownerRoutes = require('./owner');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.use('/cars', carRoutes);
router.use('/bookings', bookingRoutes);
router.use('/owner', ownerRoutes);

module.exports = router;
