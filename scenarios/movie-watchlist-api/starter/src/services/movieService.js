const movieRepository = require('../repositories/movieRepository');
const { withRating } = require('./ratingSummary');
const { BadRequestError, ConflictError, NotFoundError } = require('../utils/errors');
const { paginate, parsePagination } = require('../utils/pagination');
const { compareTitles, normaliseForSearch, normaliseGenre } = require('../utils/text');
const { MOVIE_FIELDS, parseId, pick, validateMovie } = require('../utils/validation');

// Orders a client can ask for with ?sort=. Ties fall back to title order.
const SORT_ORDERS = {
  title: compareTitles,
  year: (a, b) => b.year - a.year || compareTitles(a, b),
  rating: (a, b) => (b.rating.average ?? 0) - (a.rating.average ?? 0) || compareTitles(a, b),
};

function buildFilter(query) {
  const filter = {};
  if (typeof query.q === 'string' && query.q.trim() !== '') {
    filter.text = normaliseForSearch(query.q);
  }
  if (typeof query.genre === 'string' && query.genre.trim() !== '') {
    filter.genre = normaliseGenre(query.genre);
  }
  if (query.year !== undefined && query.year !== '') {
    const year = Number(query.year);
    if (!Number.isInteger(year)) {
      throw new BadRequestError('year must be a whole number');
    }
    filter.year = year;
  }
  return filter;
}

// Searches the catalogue and returns one page of matches.
async function listMovies(query = {}) {
  const sort = query.sort ?? 'title';
  if (!Object.hasOwn(SORT_ORDERS, sort)) {
    throw new BadRequestError(`sort must be one of: ${Object.keys(SORT_ORDERS).join(', ')}`);
  }
  const pagination = parsePagination(query);

  const movies = await movieRepository.findAll(buildFilter(query));
  const rated = await Promise.all(movies.map(withRating));
  rated.sort(SORT_ORDERS[sort]);
  return paginate(rated, pagination);
}

// Loads a movie by its route id, or throws a 404.
async function getMovie(movieId) {
  const id = parseId(movieId);
  const movie = id ? await movieRepository.findById(id) : null;
  if (!movie) {
    throw new NotFoundError('Movie not found');
  }
  return movie;
}

async function getMovieDetails(movieId) {
  const movie = await getMovie(movieId);
  return withRating(movie);
}

function trimText(data) {
  const result = { ...data };
  for (const field of ['title', 'director']) {
    if (typeof result[field] === 'string') {
      result[field] = result[field].trim();
    }
  }
  return result;
}

// Genres are stored in one spelling each, without repeats.
function uniqueGenres(genres) {
  return [...new Set(genres.map(normaliseGenre))];
}

async function assertNotListed(title, year, exceptId) {
  const existing = await movieRepository.findByTitleAndYear(title, year);
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`${existing.title} (${existing.year}) is already in the catalogue`);
  }
}

async function createMovie(input) {
  const data = trimText(pick(input, MOVIE_FIELDS));
  validateMovie(data);
  await assertNotListed(data.title, data.year);

  const movie = await movieRepository.create({ ...data, genres: uniqueGenres(data.genres) });
  return withRating(movie);
}

async function updateMovie(movieId, input) {
  const movie = await getMovie(movieId);
  const changes = trimText(pick(input, MOVIE_FIELDS));
  validateMovie({ ...movie, ...changes });
  if (changes.genres !== undefined) {
    changes.genres = uniqueGenres(changes.genres);
  }
  await assertNotListed(changes.title ?? movie.title, changes.year ?? movie.year, movie.id);

  const updated = await movieRepository.update(movie.id, changes);
  return withRating(updated);
}

module.exports = {
  listMovies,
  getMovie,
  getMovieDetails,
  createMovie,
  updateMovie,
};
