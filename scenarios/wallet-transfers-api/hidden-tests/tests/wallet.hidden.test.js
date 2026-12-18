const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const walletRepository = require('../src/repositories/walletRepository');
const transactionRepository = require('../src/repositories/transactionRepository');
const transferRepository = require('../src/repositories/transferRepository');

const ALICE = '1';
const BEN = '2';

function deposit(userId, amountCents) {
  return request(app)
    .post('/wallet/deposits')
    .set('x-user-id', userId)
    .send({ amountCents });
}

function history(userId, query) {
  return request(app).get('/wallet/transactions').query(query).set('x-user-id', userId);
}

beforeEach(() => {
  userRepository.reset();
  walletRepository.reset();
  transactionRepository.reset();
  transferRepository.reset();
});

describe('wallet transfers API (hidden)', () => {
  test('POST /wallet/deposits adds up repeated deposits and rejects a zero amount', async () => {
    const first = await deposit(BEN, 1000);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ userId: 2, type: 'deposit', balanceAfterCents: 5000 });

    const second = await deposit(BEN, 250);
    expect(second.status).toBe(201);
    expect(second.body.balanceAfterCents).toBe(5250);

    const zero = await deposit(BEN, 0);
    expect(zero.status).toBe(400);

    const wallet = await request(app).get('/wallet').set('x-user-id', BEN);
    expect(wallet.body.balanceCents).toBe(5250);
  });

  test('GET /wallet/transactions returns a short last page, then an empty page', async () => {
    const last = await history(ALICE, { page: 3, limit: 3 });
    expect(last.status).toBe(200);
    expect(last.body.items.map((transaction) => transaction.id)).toEqual([1]);
    expect(last.body).toMatchObject({ page: 3, total: 7, totalPages: 3 });

    const beyond = await history(ALICE, { page: 4, limit: 3 });
    expect(beyond.status).toBe(200);
    expect(beyond.body.items).toEqual([]);

    const deposits = await history(ALICE, { type: 'deposit', page: 2, limit: 2 });
    expect(deposits.body.items.map((transaction) => transaction.id)).toEqual([1]);
    expect(deposits.body).toMatchObject({ total: 3, totalPages: 2 });
  });

  test('POST /transfers to an unknown user id sent as text returns 404 and moves no money', async () => {
    const res = await request(app)
      .post('/transfers')
      .set('x-user-id', ALICE)
      .send({ toUserId: '4040', amountCents: 1500, note: 'Rent' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Recipient not found' });

    const wallet = await request(app).get('/wallet').set('x-user-id', ALICE);
    expect(wallet.body.balanceCents).toBe(13000);
    const transfers = await request(app).get('/transfers').query({ direction: 'sent' }).set('x-user-id', ALICE);
    expect(transfers.body.map((transfer) => transfer.id)).toEqual([4, 1]);
  });

  test('GET /users?search= ignores letter case and spaces for a second user', async () => {
    const byName = await request(app)
      .get('/users')
      .query({ search: '  MORGAN ' })
      .set('x-user-id', BEN);
    expect(byName.status).toBe(200);
    expect(byName.body).toEqual([{ id: 1, name: 'Alice Morgan' }]);

    const byPart = await request(app).get('/users').query({ search: 'Lin' }).set('x-user-id', BEN);
    expect(byPart.body).toEqual([{ id: 3, name: 'Mei Lin' }]);
  });

  test("GET /wallet/transactions/:id does not show another user's transaction", async () => {
    const own = await request(app).get('/wallet/transactions/3').set('x-user-id', BEN);
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ id: 3, userId: 2, type: 'deposit' });

    const someoneElses = await request(app).get('/wallet/transactions/1').set('x-user-id', BEN);
    expect([403, 404]).toContain(someoneElses.status);
    expect(someoneElses.body).not.toHaveProperty('amountCents');
  });
});
