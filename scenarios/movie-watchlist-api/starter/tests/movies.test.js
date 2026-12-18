const request = require('supertest');
const app = require('../src/app');
const { resetAll } = require('../src/repositories');

const GRACE_ADMIN = '1';
const NINA = '3';
const PARASITE = 4;

beforeEach(() => {
  resetAll();
});

describe('GET /movies', () => {
  test('filters the catalogue by genre and by title', async () => {
    const byGenre = await request(app).get('/movies').query({ genre: 'sci-fi' });

    expect(byGenre.status).toBe(200);
    expect(byGenre.body.total).toBe(4);
    expect(byGenre.body.results.map((movie) => movie.title)).toEqual([
      'Alien',
      'Arrival',
      'Inception',
      'The Matrix',
    ]);

    const byTitle = await request(app).get('/movies').query({ q: 'MATRIX' });

    expect(byTitle.status).toBe(200);
    expect(byTitle.body.results.map((movie) => movie.title)).toEqual(['The Matrix']);
  });

  test('returns the requested page of the catalogue', async () => {
    const res = await request(app).get('/movies').query({ page: 2, pageSize: 5 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 2, pageSize: 5, total: 16, totalPages: 4 });
    expect(res.body.results.map((movie) => movie.title)).toEqual([
      'Inception',
      'Mad Max: Fury Road',
      'Moonlight',
      'Paddington 2',
      'Parasite',
    ]);
  });
});

describe('POST /movies', () => {
  test('rejects a movie without genres with 400', async () => {
    const res = await request(app)
      .post('/movies')
      .set('x-user-id', GRACE_ADMIN)
      .send({ title: 'Past Lives', year: 2023, director: 'Celine Song', runtimeMinutes: 106 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid movie');
    expect(res.body.details).toEqual([expect.stringContaining('genres')]);
  });
});

describe('POST /movies/:id/ratings', () => {
  test("replaces the user's earlier rating instead of adding another", async () => {
    const res = await request(app)
      .post(`/movies/${PARASITE}/ratings`)
      .set('x-user-id', NINA)
      .send({ score: 2 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ movieId: 4, userId: 3, score: 2 });

    const movie = await request(app).get(`/movies/${PARASITE}`);
    expect(movie.body.rating).toEqual({ average: 3.5, count: 2 });
  });
});
