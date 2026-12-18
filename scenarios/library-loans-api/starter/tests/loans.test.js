const request = require('supertest');

const app = require('../src/app');
const { resetAll } = require('../src/repositories');
const clock = require('../src/utils/clock');

const ADA = { 'x-member-id': '1' };
const NOW = '2026-03-01T10:00:00.000Z';

function borrow(headers, bookId) {
  return request(app).post('/loans').set(headers).send({ bookId });
}

beforeEach(() => {
  resetAll();
  clock.setNow(NOW);
});

afterAll(() => {
  clock.reset();
});

describe('POST /loans', () => {
  test('borrows an available copy for 14 days', async () => {
    const res = await borrow(ADA, 1);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: 1,
      memberId: 1,
      bookId: 1,
      copyId: 1,
      borrowedAt: '2026-03-01T10:00:00.000Z',
      dueAt: '2026-03-15T10:00:00.000Z',
      returnedAt: null,
      feeCents: 0,
      status: 'active',
    });
  });

  test('rejects a new loan when the member already has 3 active loans', async () => {
    await borrow(ADA, 1);
    await borrow(ADA, 3);
    await borrow(ADA, 5);

    const res = await borrow(ADA, 4);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Members can have at most 3 active loans' });
  });
});

describe('POST /loans/:id/return', () => {
  test('returns a book on time without a fee', async () => {
    const loan = await borrow(ADA, 2);

    const res = await request(app).post(`/loans/${loan.body.id}/return`).set(ADA);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: loan.body.id,
      status: 'returned',
      returnedAt: NOW,
      feeCents: 0,
    });

    const book = await request(app).get('/books/2').set(ADA);
    expect(book.body).toMatchObject({ totalCopies: 1, availableCopies: 1 });
  });

  test('charges 25 cents for each day a book is late', async () => {
    const loan = await borrow(ADA, 1);
    clock.setNow('2026-03-18T10:00:00.000Z');

    const res = await request(app).post(`/loans/${loan.body.id}/return`).set(ADA);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'returned', feeCents: 75 });
  });
});
