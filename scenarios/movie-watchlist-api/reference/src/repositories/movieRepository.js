const seed = require('../data/seed');
const { normaliseForSearch } = require('../utils/text');

// In-memory movie catalogue standing in for a database table. Reads hand out
// copies, the way a database driver returns fresh rows.
let movies = [];
let nextId = 1;

function clone(movie) {
  return { ...movie, genres: [...movie.genres] };
}

// Restores the seed catalogue. Runs at startup and between tests.
function reset() {
  movies = seed.movies.map(clone);
  nextId = Math.max(0, ...movies.map((movie) => movie.id)) + 1;
}

// Supported filters: text (already normalised; matched anywhere in the title),
// genre (a stored genre name) and year.
function matches(movie, filter) {
  if (filter.text !== undefined && !normaliseForSearch(movie.title).includes(filter.text)) {
    return false;
  }
  if (filter.genre !== undefined && !movie.genres.includes(filter.genre)) {
    return false;
  }
  if (filter.year !== undefined && movie.year !== filter.year) {
    return false;
  }
  return true;
}

async function findAll(filter = {}) {
  return movies.filter((movie) => matches(movie, filter)).map(clone);
}

async function findById(id) {
  const movie = movies.find((candidate) => candidate.id === id);
  return movie ? clone(movie) : null;
}

// Remakes reuse titles, so a duplicate means the same title in the same year.
async function findByTitleAndYear(title, year) {
  const wanted = normaliseForSearch(title);
  const movie = movies.find(
    (candidate) => candidate.year === year && normaliseForSearch(candidate.title) === wanted,
  );
  return movie ? clone(movie) : null;
}

async function create(data) {
  const now = new Date().toISOString();
  const movie = { id: nextId++, ...data, createdAt: now, updatedAt: now };
  movies.push(movie);
  return clone(movie);
}

async function update(id, changes) {
  const movie = movies.find((candidate) => candidate.id === id);
  if (!movie) {
    return null;
  }
  Object.assign(movie, changes, { updatedAt: new Date().toISOString() });
  return clone(movie);
}

reset();

module.exports = { reset, findAll, findById, findByTitleAndYear, create, update };
