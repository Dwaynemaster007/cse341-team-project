import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

// The same starter data that tests/setup.js loads into the temporary database before every test.
const seededTrips = JSON.parse(
  readFileSync(new URL('../src/db/seeds/trips.json', import.meta.url), 'utf8')
);
const alpinePanorama = seededTrips.find((trip) => trip.id === 'alpine-panorama');

// Every field a trip document is expected to carry, with its type.
const expectTripShape = (trip) => {
  expect(trip).toEqual(
    expect.objectContaining({
      id: expect.any(String),
      name: expect.any(String),
      description: expect.any(String),
      region: expect.any(String),
      startStation: expect.any(String),
      endStation: expect.any(String),
      duration: expect.any(String),
      distance: expect.any(Number),
      highlights: expect.any(Array),
      bestSeason: expect.any(String),
      operatingMonths: expect.any(Array),
      imageUrl: expect.any(String)
    })
  );
  trip.operatingMonths.forEach((month) => {
    expect(month).toBeGreaterThanOrEqual(1);
    expect(month).toBeLessThanOrEqual(12);
  });
};

describe('GET /api/trips (read)', () => {
  test('returns 200 with JSON trip records that have every expected field', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.data.length).toBeGreaterThan(0);
    response.body.data.forEach(expectTripShape);
  });

  test('returns every seeded trip exactly once when the page is large enough', async () => {
    const response = await request(app).get('/api/trips?limit=50');

    expect(response.status).toBe(200);
    expect(response.body.pagination.totalItems).toBe(seededTrips.length);

    const returnedIds = response.body.data.map((trip) => trip.id).sort();
    const seededIds = seededTrips.map((trip) => trip.id).sort();
    expect(returnedIds).toEqual(seededIds);
  });

  test('includes the known seeded Alpine Panorama trip with its stored values', async () => {
    const response = await request(app).get('/api/trips?limit=50');
    const trip = response.body.data.find((item) => item.id === 'alpine-panorama');

    expect(trip).toMatchObject(alpinePanorama);
  });
});

describe('GET /api/trips/:id (read)', () => {
  test('returns 200 and the full seeded record for a known trip id', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expectTripShape(response.body);
    expect(response.body).toMatchObject(alpinePanorama);
  });

  test('returns the same values that are stored in the database', async () => {
    const stored = await getDb().collection('trips').findOne({ id: 'kishu-coast-limited' });
    const response = await request(app).get('/api/trips/kishu-coast-limited');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: stored.id,
      name: stored.name,
      region: stored.region,
      bestSeason: stored.bestSeason,
      distance: stored.distance,
      startStation: stored.startStation,
      endStation: stored.endStation
    });
  });

  test('every seeded trip can be read by its own id', async () => {
    for (const seeded of seededTrips) {
      const response = await request(app).get(`/api/trips/${seeded.id}`);

      expect(response.status).toBe(200);
      expect(response.body.id).toBe(seeded.id);
      expect(response.body.name).toBe(seeded.name);
    }
  });

  test('returns 404 with a JSON message for a trip id that does not exist', async () => {
    const response = await request(app).get('/api/trips/no-such-trip');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toEqual({ message: 'Trip not found' });
  });

  test('ids are matched exactly, so a different letter case is not found', async () => {
    const response = await request(app).get('/api/trips/Alpine-Panorama');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
  });

  test('a trip name is not accepted in place of its id', async () => {
    const response = await request(app).get(`/api/trips/${encodeURIComponent('Alpine Panorama Express')}`);

    expect(response.status).toBe(404);
  });

  test('a query-operator string in the id is treated as plain text, not as a database query', async () => {
    const response = await request(app).get(`/api/trips/${encodeURIComponent('{"$ne":null}')}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
  });
});
