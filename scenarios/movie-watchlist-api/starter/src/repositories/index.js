const userRepository = require('./userRepository');
const movieRepository = require('./movieRepository');
const ratingRepository = require('./ratingRepository');
const watchlistRepository = require('./watchlistRepository');

// Puts every in-memory store back to the seed data. The tests call this before
// each case so that every case starts from the same records.
function resetAll() {
  userRepository.reset();
  movieRepository.reset();
  ratingRepository.reset();
  watchlistRepository.reset();
}

module.exports = { resetAll };
