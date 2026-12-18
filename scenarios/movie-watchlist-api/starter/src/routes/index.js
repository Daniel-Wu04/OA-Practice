const express = require('express');
const movieRoutes = require('./movies');
const watchlistRoutes = require('./watchlist');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.use('/movies', movieRoutes);
router.use('/watchlist', watchlistRoutes);

module.exports = router;
