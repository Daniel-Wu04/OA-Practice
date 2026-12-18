const express = require('express');
const userRoutes = require('./users');
const walletRoutes = require('./wallet');
const transferRoutes = require('./transfers');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.use('/users', userRoutes);
router.use('/wallet', walletRoutes);
router.use('/transfers', transferRoutes);

module.exports = router;
