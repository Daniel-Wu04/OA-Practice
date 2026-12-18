const ratingService = require('../services/ratingService');

async function listRatings(req, res) {
  const ratings = await ratingService.listRatings(req.params.id);
  res.json(ratings);
}

// 201 for the user's first rating of a movie, 200 when it replaces an earlier one.
async function rateMovie(req, res) {
  const { rating, created } = await ratingService.rateMovie(
    req.params.id,
    req.body ?? {},
    req.user,
  );
  res.status(created ? 201 : 200).json(rating);
}

module.exports = { listRatings, rateMovie };
