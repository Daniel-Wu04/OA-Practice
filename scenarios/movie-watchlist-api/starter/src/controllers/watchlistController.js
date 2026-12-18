const watchlistService = require('../services/watchlistService');

async function listMyWatchlist(req, res) {
  const entries = await watchlistService.listWatchlist(req.user, { status: req.query.status });
  res.json(entries);
}

async function addToWatchlist(req, res) {
  const entry = await watchlistService.addToWatchlist(req.body ?? {}, req.user);
  res.status(201).json(entry);
}

async function updateEntry(req, res) {
  const entry = await watchlistService.updateEntry(req.params.movieId, req.body ?? {}, req.user);
  res.json(entry);
}

async function removeFromWatchlist(req, res) {
  await watchlistService.removeFromWatchlist(req.params.movieId, req.user);
  res.status(204).end();
}

module.exports = {
  listMyWatchlist,
  addToWatchlist,
  updateEntry,
  removeFromWatchlist,
};
