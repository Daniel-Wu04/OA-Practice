const request = require('supertest');
const app = require('../src/app');
const { resetAll } = require('../src/repositories');

const LEO = '2';
const ARRIVAL = 6;

beforeEach(() => {
  resetAll();
});

describe('PATCH /watchlist/:movieId', () => {
  test('marks a movie as watched', async () => {
    const res = await request(app)
      .patch(`/watchlist/${ARRIVAL}`)
      .set('x-user-id', LEO)
      .send({ status: 'watched' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      movieId: 6,
      status: 'watched',
      movie: { title: 'Arrival' },
    });
    expect(typeof res.body.watchedAt).toBe('string');
  });
});

describe('GET /watchlist', () => {
  test('filters to the movies still to watch', async () => {
    const res = await request(app)
      .get('/watchlist')
      .query({ status: 'to-watch' })
      .set('x-user-id', LEO);

    expect(res.status).toBe(200);
    expect(res.body.map((entry) => entry.movie.title)).toEqual(['Coco', 'Arrival']);
  });
});
