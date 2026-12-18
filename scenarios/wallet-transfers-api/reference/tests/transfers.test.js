const request = require('supertest');
const app = require('../src/app');
const userRepository = require('../src/repositories/userRepository');
const walletRepository = require('../src/repositories/walletRepository');
const transactionRepository = require('../src/repositories/transactionRepository');
const transferRepository = require('../src/repositories/transferRepository');

const ALICE = '1';
const BEN = '2';

function balanceOf(userId) {
  return request(app)
    .get('/wallet')
    .set('x-user-id', userId)
    .then((res) => res.body.balanceCents);
}

beforeEach(() => {
  userRepository.reset();
  walletRepository.reset();
  transactionRepository.reset();
  transferRepository.reset();
});

describe('GET /users', () => {
  test('finds people to pay by part of their name', async () => {
    const res = await request(app)
      .get('/users')
      .query({ search: 'carter' })
      .set('x-user-id', ALICE);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ id: 2, name: 'Ben Carter' }]);
  });
});

describe('POST /transfers', () => {
  test('moves money from the sender to the recipient', async () => {
    const res = await request(app)
      .post('/transfers')
      .set('x-user-id', ALICE)
      .send({ toUserId: 2, amountCents: 2000, note: 'Dinner' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      fromUserId: 1,
      toUserId: 2,
      amountCents: 2000,
      note: 'Dinner',
      status: 'completed',
    });
    expect(await balanceOf(ALICE)).toBe(11000);
    expect(await balanceOf(BEN)).toBe(6000);
  });

  test('returns 404 when the recipient does not exist', async () => {
    const res = await request(app)
      .post('/transfers')
      .set('x-user-id', ALICE)
      .send({ toUserId: 999, amountCents: 500 });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Recipient not found' });
  });
});
