const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const eventRepository = require('../src/repositories/eventRepository');
const orderRepository = require('../src/repositories/orderRepository');

const PRIYA_ORGANISER = '1';
const MARCUS_ORGANISER = '2';
const ANA = '3';
const TOM = '4';
const JAZZ_IN_THE_PARK = 1;
const POTTERY_WORKSHOP = 4;

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function buyTickets(userId, eventId, quantity) {
  return request(app)
    .post(`/events/${eventId}/orders`)
    .set('x-user-id', userId)
    .send({ quantity });
}

beforeEach(() => {
  userRepository.reset();
  eventRepository.reset();
  orderRepository.reset();
});

describe('event tickets API (hidden)', () => {
  test("PATCH /events/:id saves the organiser's changes", async () => {
    const patch = await request(app)
      .patch(`/events/${JAZZ_IN_THE_PARK}`)
      .set('x-user-id', PRIYA_ORGANISER)
      .send({ priceCents: 3000, venue: 'Hyde Park Bandstand' });
    expect(patch.status).toBe(200);

    const event = await request(app).get(`/events/${JAZZ_IN_THE_PARK}`);
    expect(event.status).toBe(200);
    expect(event.body).toMatchObject({ priceCents: 3000, venue: 'Hyde Park Bandstand' });

    const order = await buyTickets(ANA, JAZZ_IN_THE_PARK, 1);
    expect(order.status).toBe(201);
    expect(order.body).toMatchObject({ unitPriceCents: 3000, subtotalCents: 3000 });
  });

  test('GET /events?city= ignores letter case and surrounding spaces', async () => {
    const res = await request(app).get('/events').query({ city: '  PARIS ' });

    expect(res.status).toBe(200);
    expect(res.body.map((event) => event.id)).toEqual([5]);
  });

  test('POST /events responds 201 and the new event can be fetched', async () => {
    const created = await request(app)
      .post('/events')
      .set('x-user-id', MARCUS_ORGANISER)
      .send({
        title: 'Life Drawing Evening',
        venue: 'Spike Island',
        city: 'Bristol',
        startsAt: daysFromNow(25),
        capacity: 20,
        priceCents: 1000,
      });
    expect(created.status).toBe(201);

    const fetched = await request(app).get(`/events/${created.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body).toMatchObject({ organiserId: 2, title: 'Life Drawing Evening' });
  });

  test("GET /orders?status= only returns the signed-in user's orders", async () => {
    await buyTickets(ANA, JAZZ_IN_THE_PARK, 1);

    const res = await request(app).get('/orders').query({ status: 'confirmed' }).set('x-user-id', TOM);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.every((order) => order.userId === 4)).toBe(true);
  });

  test('cancelling an order releases its tickets', async () => {
    const order = await buyTickets(ANA, POTTERY_WORKSHOP, 4);
    expect(order.status).toBe(201);

    const cancel = await request(app)
      .post(`/orders/${order.body.id}/cancel`)
      .set('x-user-id', ANA);
    expect(cancel.status).toBe(200);

    const event = await request(app).get(`/events/${POTTERY_WORKSHOP}`);
    expect(event.body.ticketsRemaining).toBe(8);
  });

  test('an event sells out exactly at capacity and then rejects more orders', async () => {
    expect((await buyTickets(ANA, POTTERY_WORKSHOP, 4)).status).toBe(201);
    expect((await buyTickets(TOM, POTTERY_WORKSHOP, 4)).status).toBe(201);

    const extra = await buyTickets(ANA, POTTERY_WORKSHOP, 1);
    expect(extra.status).toBe(409);
  });
});
