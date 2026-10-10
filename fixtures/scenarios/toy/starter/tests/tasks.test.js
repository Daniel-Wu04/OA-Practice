const request = require('supertest');
const app = require('../src/app');
const repo = require('../src/tasksRepository');

beforeEach(() => repo.reset());

describe('tasks API', () => {
  test('GET /tasks returns an empty list at first', async () => {
    const res = await request(app).get('/tasks');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('POST /tasks creates a task and returns 201', async () => {
    const res = await request(app).post('/tasks').send({ title: 'Write tests' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, title: 'Write tests', completed: false });
  });

  test('GET /tasks/:id returns the task', async () => {
    await request(app).post('/tasks').send({ title: 'Write tests' });
    const res = await request(app).get('/tasks/1');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 1, title: 'Write tests' });
  });

  test('GET /tasks/:id returns 404 for a missing task', async () => {
    const res = await request(app).get('/tasks/99');
    expect(res.status).toBe(404);
  });
});
