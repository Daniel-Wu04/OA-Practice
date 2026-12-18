const request = require('supertest');
const app = require('../src/app');
const { resetAll } = require('../src/repositories');

const GRACE_ADMIN = '1';
const NINA = '3';
const SAM = '4';
const SPIRITED_AWAY = 2;
const ARRIVAL = 6;

beforeEach(() => {
  resetAll();
});

describe('movie watchlist API (hidden)', () => {
  test('pages through the whole catalogue without skipping a movie', async () => {
    const titles = [];
    for (const page of [1, 2]) {
      const res = await request(app).get('/movies').query({ page, pageSize: 8 });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ page, pageSize: 8, total: 16, totalPages: 2 });
      expect(res.body.results).toHaveLength(8);
      titles.push(...res.body.results.map((movie) => movie.title));
    }
    expect(new Set(titles).size).toBe(16);

    const beyond = await request(app).get('/movies').query({ page: 3, pageSize: 8 });
    expect(beyond.status).toBe(200);
    expect(beyond.body.results).toEqual([]);
  });

  test('POST /movies answers 400 for empty or malformed genre lists', async () => {
    const aftersun = {
      title: 'Aftersun',
      year: 2022,
      director: 'Charlotte Wells',
      runtimeMinutes: 101,
    };

    for (const genres of [[], 'Drama', ['Drama', 42], ['   ']]) {
      const res = await request(app)
        .post('/movies')
        .set('x-user-id', GRACE_ADMIN)
        .send({ ...aftersun, genres });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Invalid movie');
    }

    const created = await request(app)
      .post('/movies')
      .set('x-user-id', GRACE_ADMIN)
      .send({ ...aftersun, genres: [' drama '] });
    expect(created.status).toBe(201);
    expect(created.body.genres).toEqual(['Drama']);
  });

  test('rating the same movie twice keeps one rating per user', async () => {
    const first = await request(app)
      .post(`/movies/${ARRIVAL}/ratings`)
      .set('x-user-id', SAM)
      .send({ score: 4 });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/movies/${ARRIVAL}/ratings`)
      .set('x-user-id', SAM)
      .send({ score: 2, review: 'Slower the second time.' });
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ id: first.body.id, score: 2 });

    const ratings = await request(app).get(`/movies/${ARRIVAL}/ratings`);
    expect(ratings.body).toHaveLength(1);

    const movie = await request(app).get(`/movies/${ARRIVAL}`);
    expect(movie.body.rating).toEqual({ average: 2, count: 1 });
  });

  test('PATCH /watchlist/:movieId saves a new status and note', async () => {
    const res = await request(app)
      .patch(`/watchlist/${SPIRITED_AWAY}`)
      .set('x-user-id', NINA)
      .send({ status: 'watched', note: 'Loved the bathhouse scenes' });
    expect(res.status).toBe(200);

    const watched = await request(app)
      .get('/watchlist')
      .query({ status: 'watched' })
      .set('x-user-id', NINA);
    expect(watched.body.map((entry) => entry.movie.title)).toEqual(['Spirited Away', 'Inception']);
    expect(watched.body[0].note).toBe('Loved the bathhouse scenes');
  });

  test('a fresh store holds the seeded watchlist entries', async () => {
    const res = await request(app).get('/watchlist').set('x-user-id', NINA);

    expect(res.status).toBe(200);
    expect(res.body.find((entry) => entry.movieId === SPIRITED_AWAY)).toMatchObject({
      status: 'to-watch',
      note: 'Studio Ghibli marathon',
      watchedAt: null,
    });
    expect(res.body.filter((entry) => entry.status === 'to-watch')).toHaveLength(2);
  });
});
