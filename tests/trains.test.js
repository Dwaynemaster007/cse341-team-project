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

  test('searches trains by name', async () => {
    const response = await request(app)
      .get('/api/trains?q=Series E353');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.trains[0].id).toBe('series-e353');
  });

  test('searches trains by operator', async () => {
    const response = await request(app)
      .get('/api/trains?q=JR Hokkaido');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.trains[0].id).toBe('kiha-261');
  });

  test('searches without case sensitivity', async () => {
    const response = await request(app)
      .get('/api/trains?q=series e353');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.trains[0].id).toBe('series-e353');
  });

  test('filters trains by type', async () => {
    const response = await request(app)
      .get('/api/trains?type=Steam Excursion');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.trains[0].id).toBe('steam-c11');
  });

  test('filters trains by power source', async () => {
    const response = await request(app)
      .get('/api/trains?powerSource=Diesel');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.trains[0].id).toBe('kiha-261');
  });

  test('sorts trains by speed in ascending order', async () => {
    const response = await request(app)
      .get('/api/trains?sortBy=maxSpeedKmh&sortOrder=asc');

    expect(response.status).toBe(200);
    expect(response.body.trains[0].id).toBe('steam-c11');
    expect(response.body.trains[0].maxSpeedKmh).toBe(65);
  });

  test('sorts trains by capacity in descending order', async () => {
    const response = await request(app)
      .get('/api/trains?sortBy=capacity&sortOrder=desc');

    expect(response.status).toBe(200);
    expect(response.body.trains[0].id).toBe('series-e353');
    expect(response.body.trains[0].capacity).toBe(360);
  });

  test('combines search and filters', async () => {
    const response = await request(app)
      .get('/api/trains?q=JR&type=Limited Express&powerSource=Electric');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(2);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'series-e353' }),
        expect.objectContaining({ id: 'series-287' })
      ])
    );
  });

  test('paginates filtered results correctly', async () => {
    const response = await request(app)
      .get('/api/trains?type=Limited Express&limit=1');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(1);
    expect(response.body.pagination).toEqual({
      currentPage: 1,
      limit: 1,
      totalItems: 2,
      totalPages: 2
    });
  });

  test('rejects a search parameter with an invalid format', async () => {
    const response = await request(app)
      .get('/api/trains?q=JR&q=East');

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('message');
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