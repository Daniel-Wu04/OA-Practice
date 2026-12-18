const request = require('supertest');

const app = require('../src/app');
const { resetAll } = require('../src/repositories');

const ADA = { 'x-member-id': '1' };

beforeEach(() => {
  resetAll();
});

describe('GET /books', () => {
  test('lists the catalogue with copy counts', async () => {
    const res = await request(app).get('/books').set(ADA);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(6);
    expect(res.body[0]).toEqual({
      id: 1,
      title: 'Dune',
      author: 'Frank Herbert',
      publishedYear: 1965,
      totalCopies: 2,
      availableCopies: 2,
    });
  });

  test('searches by title and by author', async () => {
    const byTitle = await request(app).get('/books').query({ q: 'Dune' }).set(ADA);
    expect(byTitle.status).toBe(200);
    expect(byTitle.body.map((book) => book.title)).toEqual(['Dune']);

    const byAuthor = await request(app).get('/books').query({ q: 'Gibson' }).set(ADA);
    expect(byAuthor.status).toBe(200);
    expect(byAuthor.body.map((book) => book.title)).toEqual(['Neuromancer']);
  });
});

describe('GET /books/:id', () => {
  test('returns 404 for a book that does not exist', async () => {
    const res = await request(app).get('/books/999').set(ADA);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Book not found' });
  });
});
