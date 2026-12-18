const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const carRepository = require('../src/repositories/carRepository');
const bookingRepository = require('../src/repositories/bookingRepository');

const MAYA_OWNER = 1;
const JORDAN_OWNER = 2;
const LENA_RENTER = 4;
const CHRIS_RENTER = 5;
const MAYAS_COROLLA = 1;
const MAYAS_OUTBACK = 2;
const JORDANS_CIVIC = 3;
const MAYAS_UNLISTED_GOLF = 7;

function dayFromToday(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function book(userId, carId, body) {
  return request(app).post(`/cars/${carId}/bookings`).set('x-user-id', String(userId)).send(body);
}

function blockRenter(ownerId, renterId) {
  return request(app)
    .post('/owner/blocked-renters')
    .set('x-user-id', String(ownerId))
    .send({ renterId });
}

beforeEach(() => {
  userRepository.reset();
  carRepository.reset();
  bookingRepository.reset();
});

describe('car rental API (hidden)', () => {
  test("PATCH /cars/:id saves the owner's changes", async () => {
    const patch = await request(app)
      .patch(`/cars/${MAYAS_COROLLA}`)
      .set('x-user-id', String(MAYA_OWNER))
      .send({ dailyRateCents: 4800, city: '  Tacoma ' });
    expect(patch.status).toBe(200);
    expect(patch.body).toMatchObject({ id: MAYAS_COROLLA, dailyRateCents: 4800, city: 'Tacoma' });

    const car = await request(app).get(`/cars/${MAYAS_COROLLA}`);
    expect(car.status).toBe(200);
    expect(car.body).toMatchObject({ dailyRateCents: 4800, city: 'Tacoma', make: 'Toyota' });
  });

  test("GET /cars/:id/bookings is only open to the car's owner", async () => {
    const otherOwner = await request(app)
      .get(`/cars/${MAYAS_COROLLA}/bookings`)
      .set('x-user-id', String(JORDAN_OWNER));
    expect(otherOwner.status).toBe(403);
    expect(otherOwner.body).toEqual({ error: 'You can only manage your own cars' });

    const owner = await request(app)
      .get(`/cars/${MAYAS_COROLLA}/bookings`)
      .set('x-user-id', String(MAYA_OWNER));
    expect(owner.status).toBe(200);
    expect(owner.body.map((booking) => booking.id)).toEqual([3, 1]);
  });

  test('POST /cars/:id/bookings answers 404 for any car id that does not exist', async () => {
    const dates = { startDate: dayFromToday(30), endDate: dayFromToday(33) };
    for (const carId of [999, 'abc', 0]) {
      const res = await book(LENA_RENTER, carId, dates);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Car not found' });
    }

    const unlisted = await book(LENA_RENTER, MAYAS_UNLISTED_GOLF, dates);
    expect(unlisted.status).toBe(409);
  });

  test('POST /cars/:id/bookings answers 400 when a date is missing or is not text', async () => {
    const requests = [
      { endDate: dayFromToday(33) },
      { startDate: dayFromToday(30), endDate: 20991231 },
      { startDate: null, endDate: dayFromToday(33) },
      {},
    ];
    for (const body of requests) {
      const res = await book(LENA_RENTER, MAYAS_COROLLA, body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: 'startDate and endDate must be dates in YYYY-MM-DD format',
      });
    }
  });

  test('GET /cars returns the last partial page and an empty page past the end', async () => {
    const first = await request(app).get('/cars').query({ city: 'SEATTLE', limit: 3, page: 1 });
    expect(first.body.items.map((car) => car.id)).toEqual([1, 6, 2]);

    const last = await request(app).get('/cars').query({ city: 'SEATTLE', limit: 3, page: 2 });
    expect(last.status).toBe(200);
    expect(last.body).toMatchObject({ page: 2, limit: 3, total: 4 });
    expect(last.body.items.map((car) => car.id)).toEqual([4]);

    const pastEnd = await request(app).get('/cars').query({ city: 'SEATTLE', limit: 3, page: 3 });
    expect(pastEnd.body).toMatchObject({ page: 3, total: 4, items: [] });
  });

  test('blocking is per owner, has no duplicates and only accepts known renters', async () => {
    expect((await blockRenter(MAYA_OWNER, CHRIS_RENTER)).status).toBe(201);
    const again = await blockRenter(MAYA_OWNER, CHRIS_RENTER);
    expect(again.status).toBe(201);
    expect(again.body).toEqual({ blockedRenterIds: [CHRIS_RENTER] });
    const second = await blockRenter(MAYA_OWNER, LENA_RENTER);
    expect(second.body).toEqual({ blockedRenterIds: [LENA_RENTER, CHRIS_RENTER] });

    const unknown = await blockRenter(MAYA_OWNER, 99);
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: 'Renter not found' });
    expect((await blockRenter(MAYA_OWNER, JORDAN_OWNER)).status).toBe(404);
    expect((await blockRenter(MAYA_OWNER, 'five')).status).toBe(400);

    const dates = { startDate: dayFromToday(40), endDate: dayFromToday(42) };
    expect((await book(CHRIS_RENTER, JORDANS_CIVIC, dates)).status).toBe(201);
    expect((await book(CHRIS_RENTER, MAYAS_COROLLA, dates)).status).toBe(403);
    expect((await book(LENA_RENTER, MAYAS_OUTBACK, dates)).status).toBe(403);
  });
});
