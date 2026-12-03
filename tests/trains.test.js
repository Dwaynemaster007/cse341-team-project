import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

describe('GET /api/trains', () => {
  test('returns a successful JSON response', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toHaveProperty('trains');
    expect(response.body.trains).toBeInstanceOf(Array);
    expect(response.body).toHaveProperty('pagination');
  });

  test('returns the trains from the starter data', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(4);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'series-e353',
          name: 'Series E353 Limited Express',
          powerSource: 'Electric'
        })
      ])
    );
  });

  test('returns a train added to the test database', async () => {
    await getDb().collection('trains').insertOne({
      id: 'test-express',
      name: 'Test Express',
      operator: 'Test Railway'
    });

    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'test-express',
          name: 'Test Express'
        })
      ])
    );
  });

  test('returns a maximum of 10 trains by default', async () => {
    const extraTrains = Array.from({ length: 12 }, (_, index) => ({
      id: `pagination-train-${index}`,
      name: `Pagination Train ${String(index).padStart(2, '0')}`,
      operator: 'Test Railway'
    }));

    await getDb().collection('trains').insertMany(extraTrains);

    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(10);
    expect(response.body.pagination).toEqual({
      currentPage: 1,
      limit: 10,
      totalItems: 16,
      totalPages: 2
    });
  });

  test('returns the correct trains on the second page', async () => {
    const extraTrains = Array.from({ length: 12 }, (_, index) => ({
      id: `pagination-train-${index}`,
      name: `Pagination Train ${String(index).padStart(2, '0')}`,
      operator: 'Test Railway'
    }));

    await getDb().collection('trains').insertMany(extraTrains);

    const response = await request(app).get('/api/trains?page=2');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(6);
    expect(response.body.pagination.currentPage).toBe(2);
    expect(response.body.pagination.totalPages).toBe(2);
  });

  test('respects a custom page limit', async () => {
    const response = await request(app).get('/api/trains?limit=3');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(3);
    expect(response.body.pagination).toEqual({
      currentPage: 1,
      limit: 3,
      totalItems: 4,
      totalPages: 2
    });
  });

  test('rejects an invalid page number', async () => {
    const response = await request(app).get('/api/trains?page=0');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('message');
  });

  test('rejects an invalid page limit', async () => {
    const response = await request(app).get('/api/trains?limit=101');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('message');
  });
});