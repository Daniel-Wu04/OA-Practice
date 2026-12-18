// Sample data loaded into the in-memory repositories at startup and by reset().
// Timestamps are constants so that responses are the same on every run.

const users = [
  { id: 1, name: 'Grace Okafor', email: 'grace@reelnotes.example', role: 'admin' },
  { id: 2, name: 'Leo Park', email: 'leo.park@example.com', role: 'member' },
  { id: 3, name: 'Nina Rossi', email: 'nina.rossi@example.com', role: 'member' },
  { id: 4, name: 'Sam Patel', email: 'sam.patel@example.com', role: 'member' },
];

const CATALOGUED_AT = '2026-06-01T09:00:00.000Z';

function movie(id, title, year, genres, director, runtimeMinutes) {
  return {
    id,
    title,
    year,
    genres,
    director,
    runtimeMinutes,
    createdAt: CATALOGUED_AT,
    updatedAt: CATALOGUED_AT,
  };
}

const movies = [
  movie(1, 'The Godfather', 1972, ['Crime', 'Drama'], 'Francis Ford Coppola', 175),
  movie(2, 'Spirited Away', 2001, ['Animation', 'Fantasy'], 'Hayao Miyazaki', 125),
  movie(3, 'The Matrix', 1999, ['Action', 'Sci-fi'], 'Lana and Lilly Wachowski', 136),
  movie(4, 'Parasite', 2019, ['Thriller', 'Drama'], 'Bong Joon Ho', 132),
  movie(5, 'Mad Max: Fury Road', 2015, ['Action'], 'George Miller', 120),
  movie(6, 'Arrival', 2016, ['Sci-fi', 'Drama'], 'Denis Villeneuve', 116),
  movie(7, 'The Grand Budapest Hotel', 2014, ['Comedy'], 'Wes Anderson', 99),
  movie(8, 'Get Out', 2017, ['Horror', 'Thriller'], 'Jordan Peele', 104),
  movie(9, 'Inception', 2010, ['Sci-fi', 'Action'], 'Christopher Nolan', 148),
  movie(10, 'Whiplash', 2014, ['Drama', 'Music'], 'Damien Chazelle', 106),
  movie(11, 'Coco', 2017, ['Animation', 'Family'], 'Lee Unkrich', 105),
  movie(12, 'The Shawshank Redemption', 1994, ['Drama'], 'Frank Darabont', 142),
  movie(13, 'Before Sunrise', 1995, ['Romance', 'Drama'], 'Richard Linklater', 101),
  movie(14, 'Alien', 1979, ['Horror', 'Sci-fi'], 'Ridley Scott', 117),
  movie(15, 'Moonlight', 2016, ['Drama'], 'Barry Jenkins', 111),
  movie(16, 'Paddington 2', 2017, ['Family', 'Comedy'], 'Paul King', 103),
];

// One entry per user and movie. watchedAt is set only once the movie is watched.
function entry(id, userId, movieId, status, note, addedAt, watchedAt = null) {
  return { id, userId, movieId, status, note, addedAt, watchedAt };
}

const watchlist = [
  entry(1, 2, 6, 'to-watch', 'Recommended by Nina', '2026-09-02T19:15:00.000Z'),
  entry(2, 2, 4, 'watched', null, '2026-08-11T18:00:00.000Z', '2026-08-21T21:30:00.000Z'),
  entry(3, 2, 11, 'to-watch', null, '2026-10-05T12:20:00.000Z'),
  entry(4, 3, 9, 'watched', null, '2026-07-01T10:00:00.000Z', '2026-07-30T22:00:00.000Z'),
  entry(5, 3, 2, 'to-watch', 'Studio Ghibli marathon', '2026-09-20T08:45:00.000Z'),
  entry(6, 3, 10, 'to-watch', null, '2026-10-12T17:30:00.000Z'),
  entry(7, 4, 3, 'to-watch', 'Rewatch with the commentary track', '2026-08-28T20:10:00.000Z'),
];

function rating(id, movieId, userId, score, review, createdAt) {
  return { id, movieId, userId, score, review, createdAt, updatedAt: createdAt };
}

const ratings = [
  rating(1, 4, 2, 5, 'Tense from the first scene to the last.', '2026-08-21T21:40:00.000Z'),
  rating(2, 4, 3, 4, null, '2026-09-14T20:05:00.000Z'),
  rating(3, 9, 3, 4, 'Great score, a little too long.', '2026-07-30T22:10:00.000Z'),
  rating(4, 9, 4, 5, null, '2026-08-02T18:30:00.000Z'),
  rating(5, 1, 4, 5, 'Still holds up.', '2026-07-12T20:00:00.000Z'),
  rating(6, 1, 1, 4, null, '2026-06-20T19:45:00.000Z'),
];

module.exports = { users, movies, watchlist, ratings };
