const ratingRepository = require('../repositories/ratingRepository');

// Average score rounded to one decimal place; null while nobody has rated the movie.
function summarise(ratings) {
  if (ratings.length === 0) {
    return { average: null, count: 0 };
  }
  const total = ratings.reduce((sum, rating) => sum + rating.score, 0);
  return {
    average: Math.round((total / ratings.length) * 10) / 10,
    count: ratings.length,
  };
}

// Adds the live rating summary to a movie record.
async function withRating(movie) {
  const ratings = await ratingRepository.findByMovie(movie.id);
  return { ...movie, rating: summarise(ratings) };
}

module.exports = { summarise, withRating };
