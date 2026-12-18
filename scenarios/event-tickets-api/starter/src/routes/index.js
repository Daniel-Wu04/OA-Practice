const express = require('express');
const eventRoutes = require('./events');
const orderRoutes = require('./orders');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.use('/events', eventRoutes);
router.use('/orders', orderRoutes);

module.exports = router;
