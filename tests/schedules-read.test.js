import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { Role } from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';

const EMAIL = 'schedules.read@example.com';
const PASSWORD = 'schedules-test-password';
const SCHEDULE_PROJECTION = {
  _id: 0,
  id: 1,
  tripId: 1,
  departureTime: 1,
  daysOfWeek: 1
};

async function createTestUser() {
  const role = await Role.findOne({ name: 'customer' });
  await User.create({
    displayName: 'Schedules Read Test',
    username: 'schedules.read',
    email: EMAIL,
    passwordHash: await bcrypt.hash(PASSWORD, 4),
    role: role._id
  });
}

async function signIn() {
  const agent = request.agent(app);
  const loginPage = await agent.get('/login');
  const csrfToken = loginPage.text.match(
    /<meta name="csrf-token" content="([^"]+)"/
  )?.[1];

  if (!csrfToken) {
    throw new Error('CSRF token not found on /login');
  }

  await agent.post('/login')
    .type('form')
    .send({ email: EMAIL, password: PASSWORD, _csrf: csrfToken })
    .expect(302);

  return agent;
}

beforeEach(async () => {
  await User.deleteMany({ email: EMAIL });
  await createTestUser();
});

afterEach(async () => {
  await User.deleteMany({ email: EMAIL });
});

describe('GET /api/bookings/schedules', () => {
  test('returns 401 when the request is unauthenticated', async () => {
    const response = await request(app).get('/api/bookings/schedules');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
  });

  test('returns the schedule records stored in the database', async () => {
    const db = getDb();
    const stored = await db.collection('schedules')
      .find({}, { projection: SCHEDULE_PROJECTION })
      .toArray();
    const tripIds = new Set(await db.collection('trips').distinct('id'));
    const response = await (await signIn()).get('/api/bookings/schedules');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(stored.length).toBeGreaterThan(0);
    expect(response.body).toHaveLength(stored.length);
    expect(response.body).toEqual(stored);
    for (const schedule of response.body) {
      expect(tripIds.has(schedule.tripId)).toBe(true);
    }
  });

  test('returns 500 when schedule retrieval fails', async () => {
    const db = getDb();
    const originalCollection = db.collection.bind(db);
    const collectionSpy = vi.spyOn(db, 'collection').mockImplementation((name) => {
      if (name === 'schedules') {
        throw new Error('temporary database failure');
      }
      return originalCollection(name);
    });

    try {
      const response = await (await signIn()).get('/api/bookings/schedules');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ message: 'Failed to list booking schedules' });
    } finally {
      collectionSpy.mockRestore();
    }
  });
});
