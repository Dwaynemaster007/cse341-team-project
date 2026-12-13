import { describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

describe('Trip schedule API relationships', () => {
  test('GET /api/trips/:tripId/schedules returns only schedules for that trip', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama/schedules');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.length).toBeGreaterThan(0);
    response.body.forEach((schedule) => {
      expect(schedule.tripId).toBe('alpine-panorama');
      expect(schedule).not.toHaveProperty('_id');
    });

    const stored = await getDb().collection('schedules')
      .find({ tripId: 'alpine-panorama' })
      .sort({ id: 1 })
      .toArray();
    expect(response.body.map((schedule) => schedule.id)).toEqual(
      stored.map((schedule) => schedule.id)
    );
  });

  test('a valid trip with no schedules returns 200 and an empty array', async () => {
    const response = await request(app).get(
      '/api/trips/kurobe-valley-connector/schedules'
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  test('a nonexistent trip returns 404', async () => {
    const response = await request(app).get('/api/trips/no-such-trip/schedules');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
  });

  test('invalid and injection-like trip ids are treated as plain text', async () => {
    for (const tripId of ['Alpine-Panorama', '{"$ne":null}']) {
      const response = await request(app).get(
        `/api/trips/${encodeURIComponent(tripId)}/schedules`
      );

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ message: 'Trip not found' });
    }
  });

  test('multiple trips keep their schedules isolated and sorted', async () => {
    const db = getDb();
    await db.collection('trips').insertMany([
      {
        id: 'relationship-trip-a',
        name: 'Relationship Trip A',
        description: 'Temporary relationship test trip',
        region: 'central',
        startStation: 'toyama',
        endStation: 'nagoya',
        duration: '1 hour',
        distance: 1,
        highlights: ['Testing'],
        bestSeason: 'spring',
        operatingMonths: [1],
        imageUrl: '/images/testing-a.png'
      },
      {
        id: 'relationship-trip-b',
        name: 'Relationship Trip B',
        description: 'Temporary relationship test trip',
        region: 'northern',
        startStation: 'akita',
        endStation: 'aomori',
        duration: '1 hour',
        distance: 1,
        highlights: ['Testing'],
        bestSeason: 'summer',
        operatingMonths: [6],
        imageUrl: '/images/testing-b.png'
      }
    ]);
    await db.collection('schedules').insertMany([
      { id: 901, tripId: 'relationship-trip-b', departureTime: '09:00', arrivalTime: '10:00', daysOfWeek: ['monday'], status: true },
      { id: 900, tripId: 'relationship-trip-a', departureTime: '08:00', arrivalTime: '09:00', daysOfWeek: ['tuesday'], status: true },
      { id: 902, tripId: 'relationship-trip-a', departureTime: '10:00', arrivalTime: '11:00', daysOfWeek: ['wednesday'], status: false }
    ]);

    const tripA = await request(app).get('/api/trips/relationship-trip-a/schedules');
    const tripB = await request(app).get('/api/trips/relationship-trip-b/schedules');

    expect(tripA.status).toBe(200);
    expect(tripA.body.map((schedule) => schedule.id)).toEqual([900, 902]);
    expect(tripA.body.every((schedule) => schedule.tripId === 'relationship-trip-a')).toBe(true);
    expect(tripB.status).toBe(200);
    expect(tripB.body.map((schedule) => schedule.id)).toEqual([901]);
    expect(tripB.body.every((schedule) => schedule.tripId === 'relationship-trip-b')).toBe(true);
  });

  test('an orphan schedule is not returned for a valid trip', async () => {
    await getDb().collection('schedules').insertOne({
      id: 999,
      tripId: 'missing-trip',
      departureTime: '23:00',
      arrivalTime: '23:30',
      daysOfWeek: ['monday'],
      status: true
    });

    const response = await request(app).get('/api/trips/alpine-panorama/schedules');

    expect(response.status).toBe(200);
    expect(response.body.find((schedule) => schedule.id === 999)).toBeUndefined();
  });

  test('GET /api/trips/:tripId/schedules returns 500 when retrieval fails', async () => {
    const db = getDb();
    const originalCollection = db.collection.bind(db);
    const collectionSpy = vi.spyOn(db, 'collection').mockImplementation((name) => {
      if (name === 'schedules') {
        throw new Error('temporary relationship lookup failure');
      }
      return originalCollection(name);
    });

    try {
      const response = await request(app).get('/api/trips/alpine-panorama/schedules');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ message: 'Failed to fetch trip schedules' });
    } finally {
      collectionSpy.mockRestore();
    }
  });
});
