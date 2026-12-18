const ratingRepository = require('../repositories/ratingRepository');
const movieService = require('./movieService');
const { cleanText } = require('../utils/text');
const { validateRating } = require('../utils/validation');

// A movie's ratings, most recently changed first.
async function listRatings(movieId) {
  const movie = await movieService.getMovie(movieId);
  const ratings = await ratingRepository.findByMovie(movie.id);
  return ratings.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || b.id - a.id);
}

// Each user has at most one rating per movie: rating it again replaces the
// earlier score and review. `created` tells the caller which of the two happened.
async function rateMovie(movieId, input, user) {
  const movie = await movieService.getMovie(movieId);
  validateRating(input);
  const fields = { score: input.score, review: cleanText(input.review) };

  const existing = await ratingRepository.findByUserAndMovie(user.id, movie.id);
  if (existing) {
    const rating = await ratingRepository.update(existing.id, fields);
    return { rating, created: false };
  }

  const rating = await ratingRepository.create({ movieId: movie.id, userId: user.id, ...fields });
  return { rating, created: true };
}

module.exports = { listRatings, rateMovie };
