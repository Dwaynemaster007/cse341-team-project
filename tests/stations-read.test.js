import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('Station Read API', () => {
    test('returns all seeded stations with the required fields', async () => {
        const response = await request(app).get('/api/stations');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body.stations).toHaveLength(12);

        for (const station of response.body.stations) {
            expect(station).toEqual(
                expect.objectContaining({
                    id: expect.any(String),
                    name: expect.any(String),
                    prefecture: expect.any(String),
                    region: expect.any(String),
                    facilities: expect.any(Array),
                    description: expect.any(String)
                })
            );

            expect(station.id.trim().length).toBeGreaterThan(0);
            expect(station.name.trim().length).toBeGreaterThan(0);
            expect(station.prefecture.trim().length).toBeGreaterThan(0);
            expect(station.region.trim().length).toBeGreaterThan(0);
            expect(station.description.trim().length).toBeGreaterThan(0);

            expect(
                station.facilities.every((facility) => typeof facility === 'string')
            ).toBe(true);
        }
    });

    test('returns stations with unique IDs', async () => {
        const response = await request(app).get('/api/stations');

        expect(response.status).toBe(200);

        const stationIds = response.body.stations.map((station) => station.id);

        expect(new Set(stationIds).size).toBe(stationIds.length);
    });

    test('returns the correct station details by ID', async () => {
        const response = await request(app).get('/api/stations/toyama');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'toyama',
            name: 'Toyama Station',
            prefecture: 'Toyama',
            region: 'central',
            facilities: expect.arrayContaining(['restaurant', 'shop', 'restroom']),
            description: 'Gateway to the Northern Alps.'
        });
    });
});