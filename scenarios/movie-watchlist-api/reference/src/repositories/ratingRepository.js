const seed = require('../data/seed');

// In-memory rating store: at most one rating per user and movie.
let ratings = [];
let nextId = 1;

function clone(rating) {
  return { ...rating };
}

// Restores the seed ratings. Runs at startup and between tests.
function reset() {
  ratings = seed.ratings.map(clone);
  nextId = Math.max(0, ...ratings.map((rating) => rating.id)) + 1;
}

async function findByMovie(movieId) {
  return ratings.filter((rating) => rating.movieId === movieId).map(clone);
}

async function findByUserAndMovie(userId, movieId) {
  const rating = ratings.find(
    (candidate) => candidate.userId === userId && candidate.movieId === movieId,
  );
  return rating ? clone(rating) : null;
}

async function create(data) {
  const now = new Date().toISOString();
  const rating = { id: nextId++, ...data, createdAt: now, updatedAt: now };
  ratings.push(rating);
  return clone(rating);
}

async function update(id, changes) {
  const rating = ratings.find((candidate) => candidate.id === id);
  if (!rating) {
    return null;
  }
  Object.assign(rating, changes, { updatedAt: new Date().toISOString() });
  return clone(rating);
}

reset();

module.exports = { reset, findByMovie, findByUserAndMovie, create, update };
