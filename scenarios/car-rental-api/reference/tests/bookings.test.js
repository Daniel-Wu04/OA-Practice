const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const carRepository = require('../src/repositories/carRepository');
const bookingRepository = require('../src/repositories/bookingRepository');

const MAYA_OWNER = '1';
const LENA_RENTER = '4';
const CHRIS_RENTER = 5;
const MAYAS_COROLLA = 1;
const MAYAS_OUTBACK = 2;

function dayFromToday(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function book(userId, carId, body) {
  return request(app).post(`/cars/${carId}/bookings`).set('x-user-id', String(userId)).send(body);
}

beforeEach(() => {
  userRepository.reset();
  carRepository.reset();
  bookingRepository.reset();
});

describe('POST /cars/:id/bookings', () => {
  test('answers 404 for an unknown car and 400 for a request without an end date', async () => {
    const unknownCar = await book(LENA_RENTER, 999, {
      startDate: dayFromToday(30),
      endDate: dayFromToday(33),
    });
    expect(unknownCar.status).toBe(404);
    expect(unknownCar.body).toEqual({ error: 'Car not found' });

    const noEndDate = await book(LENA_RENTER, MAYAS_COROLLA, { startDate: dayFromToday(30) });
    expect(noEndDate.status).toBe(400);
    expect(noEndDate.body).toEqual({
      error: 'startDate and endDate must be dates in YYYY-MM-DD format',
    });
  });
});

describe('GET /owner/bookings', () => {
  test("narrows the owner's bookings to one car", async () => {
    const res = await request(app)
      .get('/owner/bookings')
      .query({ carId: MAYAS_OUTBACK })
      .set('x-user-id', MAYA_OWNER);

    expect(res.status).toBe(200);
    expect(res.body.map((booking) => booking.id)).toEqual([2, 5]);
    expect(res.body.every((booking) => booking.carId === MAYAS_OUTBACK)).toBe(true);
  });
});

describe('POST /owner/blocked-renters', () => {
  test("stops a blocked renter from booking the owner's cars", async () => {
    const block = await request(app)
      .post('/owner/blocked-renters')
      .set('x-user-id', MAYA_OWNER)
      .send({ renterId: CHRIS_RENTER });
    expect(block.status).toBe(201);
    expect(block.body).toEqual({ blockedRenterIds: [CHRIS_RENTER] });

    const res = await book(CHRIS_RENTER, MAYAS_OUTBACK, {
      startDate: dayFromToday(40),
      endDate: dayFromToday(42),
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'The owner of this car is not accepting bookings from you' });
  });
});
