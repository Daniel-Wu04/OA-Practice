const request = require('supertest');
const app = require('../src/app');
const repo = require('../src/tasksRepository');

beforeEach(() => repo.reset());

describe('tasks API (hidden)', () => {
  test('POST /tasks without a title returns 400', async () => {
    const res = await request(app).post('/tasks').send({});
    expect(res.status).toBe(400);
  });

  test('GET /tasks?completed=false returns only open tasks', async () => {
    await request(app).post('/tasks').send({ title: 'One' });
    await request(app).post('/tasks').send({ title: 'Two' });
    const res = await request(app).get('/tasks?completed=false');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  test('GET /tasks/abc returns 404', async () => {
    const res = await request(app).get('/tasks/abc');
    expect(res.status).toBe(404);
  });
});
