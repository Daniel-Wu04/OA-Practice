const config = require('../config');
const { BadRequestError } = require('./errors');

// Fields an admin may set when adding or editing a movie.
const MOVIE_FIELDS = ['title', 'year', 'genres', 'director', 'runtimeMinutes'];

const WATCH_STATUSES = ['to-watch', 'watched'];

// Route params and headers arrive as strings, JSON bodies may hold numbers;
// stored ids are positive integers. Returns null for anything that cannot be an id.
function parseId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Copies the listed fields from source, leaving out any that are undefined.
function pick(source, fields) {
  const result = {};
  for (const field of fields) {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }
  return result;
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// Checks a complete movie record and throws a 400 that lists every problem found.
function validateMovie(movie) {
  const problems = [];
  const latestYear = new Date().getFullYear() + config.maxYearsAhead;

  if (!isNonEmptyString(movie.title)) {
    problems.push('title is required');
  }
  if (!Array.isArray(movie.genres) || movie.genres.length === 0 || !movie.genres.every(isNonEmptyString)) {
    problems.push('genres must be a non-empty list of genre names');
  }
  if (!Number.isInteger(movie.year) || movie.year < config.firstReleaseYear || movie.year > latestYear) {
    problems.push(`year must be a whole number from ${config.firstReleaseYear} to ${latestYear}`);
  }
  if (movie.director !== undefined && !isNonEmptyString(movie.director)) {
    problems.push('director must be a non-empty string');
  }
  if (!Number.isInteger(movie.runtimeMinutes) || movie.runtimeMinutes < 1) {
    problems.push('runtimeMinutes must be a positive whole number');
  }

  if (problems.length > 0) {
    throw new BadRequestError('Invalid movie', problems);
  }
}

function validateRating(input) {
  const { score, review } = input;
  if (!Number.isInteger(score) || score < config.minScore || score > config.maxScore) {
    throw new BadRequestError(`score must be a whole number from ${config.minScore} to ${config.maxScore}`);
  }
  if (review !== undefined && review !== null) {
    if (typeof review !== 'string' || review.length > config.maxReviewLength) {
      throw new BadRequestError(`review must be text of at most ${config.maxReviewLength} characters`);
    }
  }
}

// Notes are optional; null clears an existing note.
function validateNote(note) {
  if (note === undefined || note === null) {
    return;
  }
  if (typeof note !== 'string' || note.length > config.maxNoteLength) {
    throw new BadRequestError(`note must be text of at most ${config.maxNoteLength} characters`);
  }
}

function validateWatchStatus(status) {
  if (!WATCH_STATUSES.includes(status)) {
    throw new BadRequestError(`status must be one of: ${WATCH_STATUSES.join(', ')}`);
  }
}

module.exports = {
  MOVIE_FIELDS,
  WATCH_STATUSES,
  parseId,
  pick,
  validateMovie,
  validateRating,
  validateNote,
  validateWatchStatus,
};
