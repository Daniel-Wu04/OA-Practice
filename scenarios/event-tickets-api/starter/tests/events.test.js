const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const eventRepository = require('../src/repositories/eventRepository');
const orderRepository = require('../src/repositories/orderRepository');

const PRIYA_ORGANISER = '1';
const ANA_ATTENDEE = '3';

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

beforeEach(() => {
  userRepository.reset();
  eventRepository.reset();
  orderRepository.reset();
});

describe('GET /events', () => {
  test('lists upcoming events, soonest first', async () => {
    const res = await request(app).get('/events');

    expect(res.status).toBe(200);
    expect(res.body.map((event) => event.id)).toEqual([3, 2, 4, 1, 5]);
    expect(res.body[1]).toMatchObject({
      title: 'Indie Night',
      capacity: 120,
      ticketsSold: 2,
      ticketsRemaining: 118,
    });
  });

  test('filters events by city', async () => {
    const res = await request(app).get('/events').query({ city: 'London' });

    expect(res.status).toBe(200);
    expect(res.body.map((event) => event.id)).toEqual([3, 1]);
  });
});

describe('GET /events/:id', () => {
  test('returns 404 for an event that does not exist', async () => {
    const res = await request(app).get('/events/999');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Event not found' });
  });
});

describe('POST /events', () => {
  const rooftopCinema = {
    title: 'Rooftop Cinema',
    venue: 'Bussey Building',
    city: 'London',
    startsAt: daysFromNow(60),
    capacity: 80,
    priceCents: 1400,
  };

  test('lets an organiser create an event', async () => {
    const res = await request(app)
      .post('/events')
      .set('x-user-id', PRIYA_ORGANISER)
      .send(rooftopCinema);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 7,
      organiserId: 1,
      title: 'Rooftop Cinema',
      capacity: 80,
      ticketsRemaining: 80,
    });
  });

  test('rejects attendees with 403', async () => {
    const res = await request(app)
      .post('/events')
      .set('x-user-id', ANA_ATTENDEE)
      .send(rooftopCinema);

    expect(res.status).toBe(403);
  });
});
