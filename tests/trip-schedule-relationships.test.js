import { describe, expect, test } from 'vitest';
import { getDb } from '../src/db/connect.js';

describe('Schedule and trip relationships', () => {
  test('every seeded schedule references an existing trip', async () => {
    const db = getDb();
    const schedules = await db.collection('schedules').find({}).toArray();
    const tripIds = new Set(await db.collection('trips').distinct('id'));

    expect(schedules.length).toBeGreaterThan(0);
    for (const schedule of schedules) {
      expect(tripIds.has(schedule.tripId)).toBe(true);
    }
  });

  test('schedules for separate trips remain associated with the correct trip IDs', async () => {
    const db = getDb();
    const tripIds = ['relationship-trip-a', 'relationship-trip-b'];
    await db.collection('trips').insertMany(
      tripIds.map((id) => ({
        id,
        name: id,
        description: 'Temporary relationship test trip',
        region: 'central',
        startStation: 'toyama',
        endStation: 'nagoya',
        duration: '1 hour',
        distance: 1,
        highlights: ['Testing'],
        bestSeason: 'spring',
        operatingMonths: [1],
        imageUrl: '/images/testing.png'
      }))
    );
    await db.collection('schedules').insertMany([
      { id: 900, tripId: tripIds[0], departureTime: '08:00', arrivalTime: '09:00', daysOfWeek: ['monday'], status: true },
      { id: 901, tripId: tripIds[1], departureTime: '09:00', arrivalTime: '10:00', daysOfWeek: ['tuesday'], status: true }
    ]);

    for (const tripId of tripIds) {
      const trip = await db.collection('trips').findOne({ id: tripId });
      const schedules = await db.collection('schedules').find({ tripId }).toArray();

      expect(trip).not.toBeNull();
      expect(schedules).toHaveLength(1);
      expect(schedules[0].tripId).toBe(trip.id);
    }
  });

  test('an orphan schedule reference has no matching trip', async () => {
    const db = getDb();
    const orphanTripId = 'missing-trip';
    await db.collection('schedules').insertOne({
      id: 999,
      tripId: orphanTripId,
      departureTime: '23:00',
      arrivalTime: '23:30',
      daysOfWeek: ['monday'],
      status: true
    });

    const orphan = await db.collection('schedules').findOne({ id: 999 });
    const referencedTrip = await db.collection('trips').findOne({ id: orphan.tripId });

    expect(orphan.tripId).toBe(orphanTripId);
    expect(referencedTrip).toBeNull();
  });
});
