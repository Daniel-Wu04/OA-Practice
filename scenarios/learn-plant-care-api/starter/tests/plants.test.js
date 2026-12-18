const request = require('supertest');
const app = require('../src/app');
const plantRepository = require('../src/plantRepository');

const today = () => new Date().toISOString().slice(0, 10);

beforeEach(() => plantRepository.reset());

describe('GET /plants', () => {
  test('lists every plant', async () => {
    const res = await request(app).get('/plants');

    expect(res.status).toBe(200);
    expect(res.body.map((plant) => plant.name)).toEqual(['Monstera', 'Basil', 'Snake plant']);
  });

  test('keeps only the plants in the requested room', async () => {
    const res = await request(app).get('/plants?room=kitchen');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ id: 2, name: 'Basil', room: 'kitchen' });
  });
});

describe('GET /plants/:id', () => {
  test('returns the plant and the date it next needs water', async () => {
    const res = await request(app).get('/plants/1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 1,
      name: 'Monstera',
      room: 'living room',
      waterEveryDays: 7,
      lastWatered: '2026-10-01',
      nextWatering: '2026-10-08',
    });
  });

  test('returns 404 for a plant that does not exist', async () => {
    const res = await request(app).get('/plants/99');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Plant 99 not found' });
  });
});

describe('POST /plants', () => {
  test('adds a plant and returns 201 with the new plant', async () => {
    const res = await request(app)
      .post('/plants')
      .send({ name: 'Fern', room: 'bathroom', waterEveryDays: 3 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: 4,
      name: 'Fern',
      room: 'bathroom',
      waterEveryDays: 3,
      lastWatered: null,
      nextWatering: null,
    });
  });

  test('rejects a plant without a name', async () => {
    const res = await request(app).post('/plants').send({ room: 'hall', waterEveryDays: 5 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'name is required' });
  });
});

describe('POST /plants/:id/water', () => {
  test('records that the plant was watered today', async () => {
    const res = await request(app).post('/plants/2/water');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 2, name: 'Basil', lastWatered: today() });
  });

  test('returns 404 for a plant that does not exist', async () => {
    const res = await request(app).post('/plants/99/water');

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
  });
});
