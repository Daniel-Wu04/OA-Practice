const express = require('express');
const moviesController = require('../controllers/moviesController');
const ratingsController = require('../controllers/ratingsController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Browsing the catalogue and reading ratings is public.
router.get('/', moviesController.listMovies);
router.get('/:id', moviesController.getMovie);
router.get('/:id/ratings', ratingsController.listRatings);

// Only admins curate the catalogue.
router.post('/', authenticate, requireRole('admin'), moviesController.createMovie);
router.patch('/:id', authenticate, requireRole('admin'), moviesController.updateMovie);

// Any signed-in user can rate a movie.
router.post('/:id/ratings', authenticate, ratingsController.rateMovie);

module.exports = router;
