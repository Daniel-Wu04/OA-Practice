const movieRepository = require('../repositories/movieRepository');
const watchlistRepository = require('../repositories/watchlistRepository');
const movieService = require('./movieService');
const { BadRequestError, ConflictError, NotFoundError } = require('../utils/errors');
const { cleanText } = require('../utils/text');
const { parseId, validateNote, validateWatchStatus } = require('../utils/validation');

// Adds a short summary of the movie so clients can show the list without extra requests.
async function withMovie(entry) {
  const movie = await movieRepository.findById(entry.movieId);
  return {
    ...entry,
    movie: movie ? { id: movie.id, title: movie.title, year: movie.year } : null,
  };
}

// The signed-in user's watchlist, most recently added first, optionally limited to one status.
async function listWatchlist(user, { status } = {}) {
  if (status !== undefined) {
    validateWatchStatus(status);
  }
  const entries = await watchlistRepository.findByUser(user.id, { status });
  entries.sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
  return Promise.all(entries.map(withMovie));
}

async function addToWatchlist(input, user) {
  if (parseId(input.movieId) === null) {
    throw new BadRequestError('movieId must be a positive whole number');
  }
  validateNote(input.note);
  const movie = await movieService.getMovie(input.movieId);

  if (await watchlistRepository.findOne(user.id, movie.id)) {
    throw new ConflictError('This movie is already on your watchlist');
  }

  const entry = await watchlistRepository.create({
    userId: user.id,
    movieId: movie.id,
    status: 'to-watch',
    note: cleanText(input.note),
    addedAt: new Date().toISOString(),
    watchedAt: null,
  });
  return withMovie(entry);
}

// Entries are addressed by movie id, since a user has at most one entry per movie.
async function getOwnEntry(movieId, user) {
  const id = parseId(movieId);
  const entry = id ? await watchlistRepository.findOne(user.id, id) : null;
  if (!entry) {
    throw new NotFoundError('This movie is not on your watchlist');
  }
  return entry;
}

// Changes an entry's status, its note, or both. Marking a movie watched records
// when; moving it back to the to-watch list clears that date.
async function updateEntry(movieId, input, user) {
  const entry = await getOwnEntry(movieId, user);
  const changes = {};

  if (input.status !== undefined) {
    validateWatchStatus(input.status);
    changes.status = input.status;
    changes.watchedAt =
      input.status === 'watched' ? (entry.watchedAt ?? new Date().toISOString()) : null;
  }
  if (input.note !== undefined) {
    validateNote(input.note);
    changes.note = cleanText(input.note);
  }
  if (Object.keys(changes).length === 0) {
    throw new BadRequestError('Send a status, a note or both');
  }

  const updated = await watchlistRepository.update(entry.id, changes);
  return withMovie(updated);
}

async function removeFromWatchlist(movieId, user) {
  const entry = await getOwnEntry(movieId, user);
  await watchlistRepository.remove(entry.id);
}

module.exports = {
  listWatchlist,
  addToWatchlist,
  updateEntry,
  removeFromWatchlist,
};
