import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import { setUserRole } from '../src/models/users.js';
import { getDb } from '../src/db/connect.js';

const customer = {
    displayName: 'Trip Admin Tester',
    username: 'trip.admin.tester',
    email: 'trip.admin.tester@example.com',
    password: 'correct-horse-1',
    confirmPassword: 'correct-horse-1'
};

const getCsrfToken = async (agent, path = '/') => {
    const page = await agent.get(path);

    const match = page.text.match(
        /<meta name="csrf-token" content="([^"]+)"/
    );

    if (!match) {
        throw new Error(`CSRF token not found on ${path}`);
    }

    return match[1];
};

const register = async (agent) => {
    const csrfToken = await getCsrfToken(agent, '/register');

    return agent
        .post('/register')
        .type('form')
        .send({
            ...customer,
            _csrf: csrfToken
        });
};

const login = async (agent) => {
    const csrfToken = await getCsrfToken(agent, '/login');

    return agent
        .post('/login')
        .type('form')
        .send({
            email: customer.email,
            password: customer.password,
            _csrf: csrfToken
        });
};

const createCustomerAgent = async () => {
    const agent = request.agent(app);

    await register(agent);
    await login(agent);

    return agent;
};

const createAdminAgent = async () => {
    const agent = request.agent(app);

    await register(agent);
    await setUserRole(customer.email, 'admin');
    await login(agent);

    return agent;
};

const getTripUpdateData = (trip, scheduleIds = []) => ({
    name: trip.name,
    description: trip.description,
    region: trip.region,
    startStation: trip.startStation,
    endStation: trip.endStation,
    duration: trip.duration,
    distance: trip.distance,
    highlights: trip.highlights,
    bestSeason: trip.bestSeason,
    operatingMonths: trip.operatingMonths,
    imageUrl: trip.imageUrl,
    scheduleIds
});

beforeEach(async () => {
    await User.syncIndexes();
});

describe('Protected trip admin page', () => {
    test('redirects signed-out users to login', async () => {
        const response = await request(app).get('/admin/trips');

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login');
    });

    test('denies access to customers', async () => {
        const agent = await createCustomerAgent();

        const response = await agent.get('/admin/trips');

        expect(response.status).toBe(403);
        expect(response.text).toContain('Access Denied');
    });

    test('allows administrators to view the trip admin page', async () => {
        const agent = await createAdminAgent();

        const response = await agent.get('/admin/trips');

        expect(response.status).toBe(200);
        expect(response.text).toContain('Manage Trips');
        expect(response.text).toContain('admin-reference-data');
    });
});

describe('Protected trip API', () => {
    test('requires authentication to update a trip', async () => {
        const agent = request.agent(app);
        const csrfToken = await getCsrfToken(agent, '/login');

        const response = await agent
            .put('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken)
            .send({});

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            message: 'Authentication required'
        });
    });

    test('rejects trip updates when the CSRF token is missing', async () => {
        const agent = await createAdminAgent();

        const response = await agent
            .put('/api/trips/alpine-panorama')
            .send({});

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            message: 'Invalid or missing CSRF token'
        });
    });

    test('denies customers access to update and delete trips', async () => {
        const agent = await createCustomerAgent();
        const csrfToken = await getCsrfToken(agent, '/');

        const updateResponse = await agent
            .put('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken)
            .send({});

        const deleteResponse = await agent
            .delete('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken);

        expect(updateResponse.status).toBe(403);
        expect(updateResponse.body).toEqual({ message: 'Forbidden' });

        expect(deleteResponse.status).toBe(403);
        expect(deleteResponse.body).toEqual({ message: 'Forbidden' });
    });

    test('allows administrators to update an existing trip', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');

        const tripResponse = await agent.get('/api/trips/alpine-panorama');
        expect(tripResponse.status).toBe(200);

        const updateData = getTripUpdateData(tripResponse.body);
        updateData.name = 'Updated Alpine Panorama';

        const response = await agent
            .put('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.trip.name).toBe('Updated Alpine Panorama');

        const savedTrip = await agent.get('/api/trips/alpine-panorama');
        expect(savedTrip.body.name).toBe('Updated Alpine Panorama');
    });

    test('rejects an empty trip name with status 400', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');

        const tripResponse = await agent.get('/api/trips/alpine-panorama');
        const updateData = getTripUpdateData(tripResponse.body);
        updateData.name = '';

        const response = await agent
            .put('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(400);
    });

    test('rejects a non-numeric trip distance with status 400', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');

        const tripResponse = await agent.get('/api/trips/alpine-panorama');
        const updateData = getTripUpdateData(tripResponse.body);
        updateData.distance = 'abc';

        const response = await agent
            .put('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(400);
    });

    test('rejects a negative trip distance with status 400', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');

        const tripResponse = await agent.get('/api/trips/alpine-panorama');
        const updateData = getTripUpdateData(tripResponse.body);
        updateData.distance = -50;

        const response = await agent
            .put('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(400);
    });

    test('allows administrators to unassign a schedule without bookings', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');
        const db = getDb();
        const tripId = 'alpine-panorama';

        const tripResponse = await agent.get(`/api/trips/${tripId}`);
        expect(tripResponse.status).toBe(200);

        const assignedSchedules = await db.collection('schedules')
            .find({ tripId })
            .toArray();

        expect(assignedSchedules.length).toBeGreaterThan(0);

        // Keep the other schedules assigned and remove the first one.
        const scheduleToRemove = assignedSchedules[0];
        const remainingScheduleIds = assignedSchedules
            .slice(1)
            .map((schedule) => schedule.id);

        const updateData = getTripUpdateData(
            tripResponse.body,
            remainingScheduleIds
        );

        const response = await agent
            .put(`/api/trips/${tripId}`)
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(200);

        const updatedSchedule = await db.collection('schedules')
            .findOne({ id: scheduleToRemove.id });

        expect(updatedSchedule.tripId).toBeUndefined();
    });

    test('does not allow unassigning a schedule with existing bookings', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');
        const db = getDb();
        const tripId = 'alpine-panorama';

        const tripResponse = await agent.get(`/api/trips/${tripId}`);
        expect(tripResponse.status).toBe(200);

        const assignedSchedules = await db.collection('schedules')
            .find({ tripId })
            .toArray();

        expect(assignedSchedules.length).toBeGreaterThan(0);

        const scheduleToKeep = assignedSchedules[0];

        await db.collection('bookings').insertOne({
            id: 'test-unassign-booking',
            createdAt: '2026-12-01',
            scheduleId: String(scheduleToKeep.id),
            tripId,
            ticketClass: 'standard',
            selectedDay: 'Monday',
            passengers: [{
                firstName: 'Test',
                lastName: 'Passenger',
                email: 'passenger@example.com',
                phone: '123456789'
            }]
        });

        const updateData = getTripUpdateData(
            tripResponse.body,
            assignedSchedules
                .filter((schedule) => schedule.id !== scheduleToKeep.id)
                .map((schedule) => schedule.id)
        );

        const response = await agent
            .put(`/api/trips/${tripId}`)
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(400);
        expect(response.body.message).toContain('cannot be unassigned');

        const savedSchedule = await db.collection('schedules')
            .findOne({ id: scheduleToKeep.id });

        expect(savedSchedule.tripId).toBe(tripId);
    });

    test('allows administrators to unassign all schedules when none have bookings', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');
        const db = getDb();
        const tripId = 'alpine-panorama';

        const tripResponse = await agent.get(`/api/trips/${tripId}`);
        expect(tripResponse.status).toBe(200);

        const assignedSchedules = await db.collection('schedules')
            .find({ tripId })
            .toArray();

        expect(assignedSchedules.length).toBeGreaterThan(0);

        const updateData = getTripUpdateData(tripResponse.body, []);

        const response = await agent
            .put(`/api/trips/${tripId}`)
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(200);

        const remainingSchedules = await db.collection('schedules')
            .find({ tripId })
            .toArray();

        expect(remainingSchedules).toHaveLength(0);
    });

    test('does not allow reassignment of a booked schedule', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');
        const db = getDb();

        // Schedule 1 initially belongs to alpine-panorama.
        await db.collection('bookings').insertOne({
            id: 'test-booking-1',
            createdAt: '2026-11-27',
            scheduleId: '1',
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'Monday',
            passengers: [{
                firstName: 'Test',
                lastName: 'Passenger',
                email: 'passenger@example.com',
                phone: '123456789'
            }]
        });

        const tripResponse = await agent.get('/api/trips/coastal-breeze');
        expect(tripResponse.status).toBe(200);

        const updateData = getTripUpdateData(tripResponse.body, [1]);

        const response = await agent
            .put('/api/trips/coastal-breeze')
            .set('X-CSRF-Token', csrfToken)
            .send(updateData);

        expect(response.status).toBe(400);
        expect(response.body.message).toContain('bookings');
    });

    test('does not allow deleting a trip with associated bookings', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');
        const db = getDb();
        const tripId = 'alpine-panorama';

        // Find a schedule associated with the trip.
        const schedule = await db.collection('schedules')
            .findOne({ tripId });

        expect(schedule).toBeTruthy();

        // Create a booking linked through scheduleId.
        await db.collection('bookings').insertOne({
            id: 'test-delete-booking',
            createdAt: '2026-12-01',
            scheduleId: String(schedule.id),
            ticketClass: 'standard',
            selectedDay: 'Monday',
            passengers: [{
                firstName: 'Test',
                lastName: 'Passenger',
                email: 'passenger@example.com',
                phone: '123456789'
            }]
        });

        const response = await agent.delete(`/api/trips/${tripId}`).set('X-CSRF-Token', csrfToken);

        expect(response.status).toBe(409);
        expect(response.body.message).toContain('associated bookings');

        // Confirm the trip still exists.
        const tripResponse = await agent.get(`/api/trips/${tripId}`);
        expect(tripResponse.status).toBe(200);
    });

    test('does not allow deleting a trip with associated schedules', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');

        const response = await agent
            .delete('/api/trips/alpine-panorama')
            .set('X-CSRF-Token', csrfToken);

        expect(response.status).toBe(409);
        expect(response.body.message).toContain('associated schedules');

        const tripResponse = await agent.get('/api/trips/alpine-panorama');
        expect(tripResponse.status).toBe(200);
    });

    test('allows deleting a trip without associated schedules or bookings', async () => {
        const agent = await createAdminAgent();
        const csrfToken = await getCsrfToken(agent, '/admin/trips');
        const db = getDb();
        const tripId = 'test-delete-trip';

        // Create a temporary trip instead of deleting seeded data.
        await db.collection('trips').insertOne({
            id: tripId,
            name: 'Test Delete Trip',
            description: 'Temporary trip created for the deletion test.',
            region: 'central',
            startStation: 'nagoya',
            endStation: 'toyama',
            duration: '2 hours',
            distance: 100,
            highlights: ['Test highlight'],
            bestSeason: 'autumn',
            operatingMonths: [4, 5, 6, 7, 8, 9],
            imageUrl: '/images/routes/test-trip.png'
        });

        const response = await agent.delete(`/api/trips/${tripId}`).set('X-CSRF-Token', csrfToken);

        expect(response.status).toBe(200);
        expect(response.body.message).toBe('Trip deleted successfully');

        const tripResponse = await agent.get(`/api/trips/${tripId}`);
        expect(tripResponse.status).toBe(404);
    });
});