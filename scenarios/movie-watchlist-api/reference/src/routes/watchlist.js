const express = require('express');
const watchlistController = require('../controllers/watchlistController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Every watchlist route works on the signed-in user's own list.
router.use(authenticate);

router.get('/', watchlistController.listMyWatchlist);
router.post('/', watchlistController.addToWatchlist);
router.patch('/:movieId', watchlistController.updateEntry);
router.delete('/:movieId', watchlistController.removeFromWatchlist);

module.exports = router;
