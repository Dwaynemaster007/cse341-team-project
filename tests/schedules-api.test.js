import { describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

const expectScheduleShape = (schedule) => {
  expect(schedule).toEqual(
    expect.objectContaining({
      id: expect.any(Number),
      tripId: expect.any(String),
      departureTime: expect.any(String),
      arrivalTime: expect.any(String),
      daysOfWeek: expect.any(Array),
      status: expect.any(Boolean)
    })
  );
  expect(schedule).not.toHaveProperty('_id');
};

describe('Schedules API', () => {
  test('GET /api/schedules returns all schedules in ascending id order', async () => {
    const response = await request(app).get('/api/schedules');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.length).toBeGreaterThan(0);
    expect(response.body.map((schedule) => schedule.id)).toEqual(
      [...response.body].map((schedule) => schedule.id).sort((a, b) => a - b)
    );
    response.body.forEach(expectScheduleShape);
  });

  test('GET /api/schedules returns an empty array after schedules are cleared', async () => {
    await getDb().collection('schedules').deleteMany({});

    const response = await request(app).get('/api/schedules');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  test('GET /api/schedules returns 500 when retrieval fails', async () => {
    const db = getDb();
    const originalCollection = db.collection.bind(db);
    const collectionSpy = vi.spyOn(db, 'collection').mockImplementation((name) => {
      if (name === 'schedules') {
        throw new Error('temporary database failure');
      }
      return originalCollection(name);
    });

    try {
      const response = await request(app).get('/api/schedules');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ message: 'Failed to fetch schedules' });
    } finally {
      collectionSpy.mockRestore();
    }
  });

  test('GET /api/schedules/:id returns the schedule by numeric id', async () => {
    const stored = await getDb().collection('schedules').findOne({ id: 1 });
    const response = await request(app).get('/api/schedules/1');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expectScheduleShape(response.body);
    expect(response.body).toMatchObject({
      id: stored.id,
      tripId: stored.tripId,
      departureTime: stored.departureTime,
      arrivalTime: stored.arrivalTime,
      daysOfWeek: stored.daysOfWeek,
      status: stored.status
    });
  });

  test('GET /api/schedules/:id returns 404 for a missing numeric id', async () => {
    const response = await request(app).get('/api/schedules/999');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Schedule not found' });
  });

  test('GET /api/schedules/:id rejects invalid ids', async () => {
    for (const id of ['not-a-number', '0', '-1', '1.5']) {
      const response = await request(app).get(
        `/api/schedules/${encodeURIComponent(id)}`
      );

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: 'Invalid schedule ID' });
    }
  });

  test('GET /api/schedules/:id returns 500 when lookup fails', async () => {
    const db = getDb();
    const originalCollection = db.collection.bind(db);
    const collectionSpy = vi.spyOn(db, 'collection').mockImplementation((name) => {
      if (name === 'schedules') {
        return {
          findOne: () => {
            throw new Error('temporary lookup failure');
          }
        };
      }
      return originalCollection(name);
    });

    try {
      const response = await request(app).get('/api/schedules/1');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ message: 'Failed to fetch schedule' });
    } finally {
      collectionSpy.mockRestore();
    }
  });
});
