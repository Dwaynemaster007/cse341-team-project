import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('Trip and Station Relationships', () => {
    test('returns all seeded trips and stations', async () => {
        const tripsResponse = await request(app).get('/api/trips?limit=50');
        const stationsResponse = await request(app).get('/api/stations');

        expect(tripsResponse.status).toBe(200);
        expect(stationsResponse.status).toBe(200);

        expect(tripsResponse.body.data).toHaveLength(14);
        expect(stationsResponse.body.stations).toHaveLength(12);
    });

    test('every trip has valid start and end station IDs', async () => {
        const response = await request(app).get('/api/trips?limit=50');

        expect(response.status).toBe(200);

        for (const trip of response.body.data) {
            expect(typeof trip.startStation).toBe('string');
            expect(typeof trip.endStation).toBe('string');

            expect(trip.startStation.trim().length).toBeGreaterThan(0);
            expect(trip.endStation.trim().length).toBeGreaterThan(0);
        }
    });

    test('every trip start station exists in the stations collection', async () => {
        const tripsResponse = await request(app).get('/api/trips?limit=50');
        const stationsResponse = await request(app).get('/api/stations');

        const stationIds = new Set(
            stationsResponse.body.stations.map((station) => station.id)
        );

        for (const trip of tripsResponse.body.data) {
            expect(stationIds.has(trip.startStation)).toBe(true);
        }
    });

    test('every trip end station exists in the stations collection', async () => {
        const tripsResponse = await request(app).get('/api/trips?limit=50');
        const stationsResponse = await request(app).get('/api/stations');

        const stationIds = new Set(
            stationsResponse.body.stations.map((station) => station.id)
        );

        for (const trip of tripsResponse.body.data) {
            expect(stationIds.has(trip.endStation)).toBe(true);
        }
    });
});