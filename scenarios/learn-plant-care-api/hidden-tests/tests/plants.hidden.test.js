const request = require('supertest');
const app = require('../src/app');
const plantRepository = require('../src/plantRepository');

const today = () => new Date().toISOString().slice(0, 10);

beforeEach(() => plantRepository.reset());

describe('plant care API (hidden)', () => {
  test('GET /plants/:id shows the new date after the plant is watered', async () => {
    const watered = await request(app).post('/plants/3/water');
    expect(watered.status).toBe(200);

    const res = await request(app).get('/plants/3');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 3, name: 'Snake plant', lastWatered: today() });
  });

  test('GET /plants/abc returns 404', async () => {
    const res = await request(app).get('/plants/abc');

    expect(res.status).toBe(404);
  });

  test('POST /plants answers 201 and the new plant appears in the list', async () => {
    const res = await request(app).post('/plants').send({ name: '  Aloe ', waterEveryDays: 10 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 4, name: 'Aloe', room: null, waterEveryDays: 10 });

    const list = await request(app).get('/plants');
    expect(list.body.map((plant) => plant.name)).toEqual(['Monstera', 'Basil', 'Snake plant', 'Aloe']);
  });

  test('POST /plants rejects a watering interval that is not a whole number of days', async () => {
    for (const waterEveryDays of [0, 2.5, '3', undefined]) {
      const res = await request(app).post('/plants').send({ name: 'Ivy', waterEveryDays });
      expect(res.status).toBe(400);
    }
    const list = await request(app).get('/plants');
    expect(list.body).toHaveLength(3);
  });

  test('POST /plants/abc/water returns 404 instead of crashing', async () => {
    const res = await request(app).post('/plants/abc/water');

    expect(res.status).toBe(404);
  });

  test('GET /plants?room= with no matching plants returns an empty list', async () => {
    const res = await request(app).get('/plants?room=garage');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});
