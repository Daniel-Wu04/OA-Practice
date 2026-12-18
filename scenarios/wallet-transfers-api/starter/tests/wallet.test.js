const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const walletRepository = require('../src/repositories/walletRepository');
const transactionRepository = require('../src/repositories/transactionRepository');
const transferRepository = require('../src/repositories/transferRepository');

const ALICE = '1';

beforeEach(() => {
  userRepository.reset();
  walletRepository.reset();
  transactionRepository.reset();
  transferRepository.reset();
});

describe('GET /wallet', () => {
  test("returns the signed-in user's balance", async () => {
    const res = await request(app).get('/wallet').set('x-user-id', ALICE);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ userId: 1, currency: 'GBP', balanceCents: 13000 });
  });
});

describe('POST /wallet/deposits', () => {
  test('adds the money to the wallet and records a deposit', async () => {
    const res = await request(app)
      .post('/wallet/deposits')
      .set('x-user-id', ALICE)
      .send({ amountCents: 2500 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      userId: 1,
      type: 'deposit',
      amountCents: 2500,
      balanceAfterCents: 15500,
    });

    const wallet = await request(app).get('/wallet').set('x-user-id', ALICE);
    expect(wallet.body.balanceCents).toBe(15500);
  });
});

describe('GET /wallet/transactions', () => {
  test('starts the first page with the most recent transactions', async () => {
    const res = await request(app)
      .get('/wallet/transactions')
      .query({ page: 1, limit: 3 })
      .set('x-user-id', ALICE);

    expect(res.status).toBe(200);
    expect(res.body.items.map((transaction) => transaction.id)).toEqual([16, 15, 11]);
    expect(res.body).toMatchObject({ page: 1, limit: 3, total: 7, totalPages: 3 });
  });
});
