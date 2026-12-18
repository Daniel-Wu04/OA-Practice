const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const carRepository = require('../src/repositories/carRepository');
const bookingRepository = require('../src/repositories/bookingRepository');

const JORDAN_OWNER = '2';
const MAYAS_COROLLA = 1;

beforeEach(() => {
  userRepository.reset();
  carRepository.reset();
  bookingRepository.reset();
});

describe('GET /cars', () => {
  test('searches listed cars by city, cheapest first', async () => {
    const res = await request(app).get('/cars').query({ city: 'seattle' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 10, total: 4 });
    expect(res.body.items.map((car) => car.id)).toEqual([1, 6, 2, 4]);
  });

  test('returns the requested page of results', async () => {
    const res = await request(app).get('/cars').query({ city: 'Seattle', limit: 2, page: 2 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 2, limit: 2, total: 4 });
    expect(res.body.items.map((car) => car.id)).toEqual([2, 4]);
  });
});

describe('PATCH /cars/:id', () => {
  test("does not let an owner edit another owner's car", async () => {
    const res = await request(app)
      .patch(`/cars/${MAYAS_COROLLA}`)
      .set('x-user-id', JORDAN_OWNER)
      .send({ dailyRateCents: 1000 });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'You can only manage your own cars' });
  });
});
