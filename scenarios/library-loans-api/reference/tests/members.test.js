const request = require('supertest');

const app = require('../src/app');
const { resetAll } = require('../src/repositories');

beforeEach(() => {
  resetAll();
});

describe('GET /members/me', () => {
  test('returns the profile of the calling member', async () => {
    const res = await request(app).get('/members/me').set('x-member-id', '1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 1,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'member',
      balanceCents: 0,
      activeLoanCount: 0,
    });
  });

  test('rejects requests without an x-member-id header', async () => {
    const res = await request(app).get('/members/me');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'A valid x-member-id header is required' });
  });
});
