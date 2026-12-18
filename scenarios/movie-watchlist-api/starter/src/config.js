// Runtime settings for the API.
module.exports = {
  port: Number(process.env.PORT) || 3000,

  // Catalogue pages: the size used when the client does not ask for one, and the largest allowed.
  defaultPageSize: 10,
  maxPageSize: 50,

  // Ratings are whole stars from minScore to maxScore.
  minScore: 1,
  maxScore: 5,

  // Longest watchlist note and rating review we accept, in characters.
  maxNoteLength: 280,
  maxReviewLength: 2000,

  // Earliest release year the catalogue accepts, and how many years ahead an
  // announced movie may be listed.
  firstReleaseYear: 1888,
  maxYearsAhead: 3,
};
