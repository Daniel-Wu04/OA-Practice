const request = require('supertest');

const app = require('../src/app');
const { resetAll } = require('../src/repositories');
const clock = require('../src/utils/clock');

const ADA = { 'x-member-id': '1' };
const GRACE = { 'x-member-id': '2' };
const LIBRARIAN = { 'x-member-id': '3' };
const NOW = '2026-03-01T10:00:00.000Z';

function borrow(headers, bookId) {
  return request(app).post('/loans').set(headers).send({ bookId });
}

function giveBack(headers, loanId) {
  return request(app).post(`/loans/${loanId}/return`).set(headers);
}

beforeEach(() => {
  resetAll();
  clock.setNow(NOW);
});

afterAll(() => {
  clock.reset();
});

describe('library API (hidden)', () => {
  test('a member cannot read another member\'s loan', async () => {
    const loan = await borrow(ADA, 1);

    const asOther = await request(app).get(`/loans/${loan.body.id}`).set(GRACE);
    expect([403, 404]).toContain(asOther.status);

    const asOwner = await request(app).get(`/loans/${loan.body.id}`).set(ADA);
    expect(asOwner.status).toBe(200);
    expect(asOwner.body).toMatchObject({ id: loan.body.id, memberId: 1 });

    const asLibrarian = await request(app).get(`/loans/${loan.body.id}`).set(LIBRARIAN);
    expect(asLibrarian.status).toBe(200);
    expect(asLibrarian.body).toMatchObject({ id: loan.body.id, memberId: 1 });
  });

  test('a member cannot return another member\'s loan', async () => {
    const loan = await borrow(ADA, 1);

    const res = await giveBack(GRACE, loan.body.id);
    expect([403, 404]).toContain(res.status);

    const stored = await request(app).get(`/loans/${loan.body.id}`).set(ADA);
    expect(stored.body).toMatchObject({ status: 'active', returnedAt: null });
  });

  test('search ignores the case of the query', async () => {
    const res = await request(app).get('/books').query({ q: 'LE GUIN' }).set(ADA);

    expect(res.status).toBe(200);
    expect(res.body.map((book) => book.title)).toEqual([
      'The Left Hand of Darkness',
      'A Wizard of Earthsea',
      'The Dispossessed',
    ]);
  });

  test('a returned copy can be borrowed by another member', async () => {
    const first = await borrow(ADA, 4);
    await giveBack(ADA, first.body.id);

    const second = await borrow(GRACE, 4);

    expect(second.status).toBe(201);
    expect(second.body).toMatchObject({ memberId: 2, bookId: 4, copyId: first.body.copyId });
  });

  test('GET /members/me works for members and librarians', async () => {
    await borrow(GRACE, 1);

    const member = await request(app).get('/members/me').set(GRACE);
    expect(member.status).toBe(200);
    expect(member.body).toMatchObject({ id: 2, role: 'member', activeLoanCount: 1 });

    const librarian = await request(app).get('/members/me').set(LIBRARIAN);
    expect(librarian.status).toBe(200);
    expect(librarian.body).toMatchObject({ id: 3, role: 'librarian', activeLoanCount: 0 });
  });

  test('a late return adds the fee to the member balance', async () => {
    const loan = await borrow(ADA, 1);
    clock.setNow('2026-03-25T10:00:00.000Z');

    const res = await giveBack(ADA, loan.body.id);
    expect(res.status).toBe(200);
    expect(res.body.feeCents).toBe(250);

    const me = await request(app).get('/members/me').set(ADA);
    expect(me.body).toMatchObject({ balanceCents: 250 });
  });
});
