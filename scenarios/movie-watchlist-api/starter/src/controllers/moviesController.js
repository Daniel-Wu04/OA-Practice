const movieService = require('../services/movieService');

// Controllers turn HTTP requests into service calls. In Express 5 an error
// thrown by an async handler reaches the error handler on its own.

async function listMovies(req, res) {
  const page = await movieService.listMovies(req.query);
  res.json(page);
}

async function getMovie(req, res) {
  const movie = await movieService.getMovieDetails(req.params.id);
  res.json(movie);
}

async function createMovie(req, res) {
  const movie = await movieService.createMovie(req.body ?? {});
  res.status(201).json(movie);
}

async function updateMovie(req, res) {
  const movie = await movieService.updateMovie(req.params.id, req.body ?? {});
  res.json(movie);
}

module.exports = { listMovies, getMovie, createMovie, updateMovie };
