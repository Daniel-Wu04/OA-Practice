const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const eventRepository = require('../src/repositories/eventRepository');
const orderRepository = require('../src/repositories/orderRepository');

const ANA = '3';
const TOM = '4';
const JAZZ_IN_THE_PARK = 1;
const POTTERY_WORKSHOP = 4;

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

describe('POST /events/:id/orders', () => {
  test('charges the ticket price plus the booking fee', async () => {
    const res = await buyTickets(ANA, JAZZ_IN_THE_PARK, 2);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      eventId: 1,
      userId: 3,
      quantity: 2,
      unitPriceCents: 2500,
      subtotalCents: 5000,
      feeCents: 500,
      totalCents: 5500,
      status: 'confirmed',
    });
  });

  test('sells the last remaining tickets for an event', async () => {
    const first = await buyTickets(ANA, POTTERY_WORKSHOP, 6);
    expect(first.status).toBe(201);

    const last = await buyTickets(TOM, POTTERY_WORKSHOP, 2);
    expect(last.status).toBe(201);

    const event = await request(app).get(`/events/${POTTERY_WORKSHOP}`);
    expect(event.body.ticketsRemaining).toBe(0);
  });
});

describe('GET /orders', () => {
  test("returns only the signed-in user's orders", async () => {
    await buyTickets(ANA, JAZZ_IN_THE_PARK, 1);

    const res = await request(app).get('/orders').set('x-user-id', ANA);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ userId: 3, eventId: 1, quantity: 1 });
  });
});

describe('POST /orders/:id/cancel', () => {
  test('cancels the order and refunds the ticket price', async () => {
    const order = await buyTickets(ANA, JAZZ_IN_THE_PARK, 2);

    const res = await request(app)
      .post(`/orders/${order.body.id}/cancel`)
      .set('x-user-id', ANA);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: order.body.id,
      status: 'cancelled',
      refundCents: 5000,
    });
  });
});
