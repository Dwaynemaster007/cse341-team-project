import bcrypt from 'bcrypt';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { Role } from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';

// Loads a page and reads the CSRF token from its <meta> tag, so the agent's session holds the same token.
const getCsrfToken = async (agent, path = '/login') => {
    const page = await agent.get(path);
    const match = page.text.match(/<meta name="csrf-token" content="([^"]+)"/);
    if (!match) throw new Error(`CSRF token not found on ${path}`);
    return match[1];
};

const signIn = async (username, email, roleName = 'customer') => {
    const password = 'testing-password-1';
    const role = await Role.findOne({ name: roleName });
    await User.create({
        displayName: username,
        username,
        email,
        passwordHash: await bcrypt.hash(password, 4),
        role: role._id
    });

    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent);
    await agent.post('/login').type('form').send({ email, password, _csrf: csrfToken }).expect(302);
    // Login regenerates the session, so read a fresh token for later write requests.
    agent.csrfToken = await getCsrfToken(agent, '/');
    return agent;
};

const bookingDetails = {
    tripId: 'alpine-panorama',
    scheduleId: '1',
    selectedDay: 'monday',
    ticketClass: 'standard'
};
const passenger = {
    firstName: 'Test',
    lastName: 'Passenger',
    email: '  Passenger@Example.com  ',
    phone: '555-0100'
};

describe('Booking management', () => {
    test('normalizes passenger emails when creating a booking', async () => {
        const visitor = request.agent(app);
        const csrfToken = await getCsrfToken(visitor, '/');
        await visitor.post('/trips/book').send({
            ...bookingDetails,
            passengers: [passenger],
            _csrf: csrfToken
        }).expect(302);

        const booking = await getDb().collection('bookings').findOne({
            'passengers.email': 'passenger@example.com'
        });
        expect(booking?.passengers[0].email).toBe('passenger@example.com');
    });

    test('denies edits and deletes by a non-passenger and lets an admin do both', async () => {
        const customer = await signIn('customer', 'customer@example.com');
        const admin = await signIn('admin', 'admin@example.com', 'admin');
        const bookings = getDb().collection('bookings');
        await bookings.insertOne({
            ...bookingDetails,
            id: 'test-booking',
            createdAt: new Date().toISOString(),
            passengers: [passenger]
        });

        const url = '/api/bookings/test-booking';
        await customer.put(url).set('X-CSRF-Token', customer.csrfToken).send({ ticketClass: 'premium' }).expect(403);
        await customer.delete(url).set('X-CSRF-Token', customer.csrfToken).expect(403);
        expect(await bookings.findOne({ id: 'test-booking' })).toMatchObject({
            ticketClass: 'standard'
        });

        const updated = await admin.put(url).set('X-CSRF-Token', admin.csrfToken).send({ ticketClass: 'premium' }).expect(200);
        expect(updated.body.ticketClass).toBe('premium');
        await admin.delete(url).set('X-CSRF-Token', admin.csrfToken).expect(204);
        expect(await bookings.findOne({ id: 'test-booking' })).toBeNull();
    });

    test('lets a passenger list, edit, and delete a legacy mixed-case booking', async () => {
        const customer = await signIn('passenger', 'passenger@example.com');
        await getDb().collection('bookings').insertOne({
            ...bookingDetails,
            id: 'legacy-booking',
            createdAt: new Date().toISOString(),
            passengers: [passenger]
        });

        const list = await customer.get('/api/bookings').expect(200);
        expect(list.body.data.map(({ id }) => id)).toContain('legacy-booking');
        expect(list.body.meta).toMatchObject({
            page: 1,
            limit: 10,
            totalItems: 1,
            totalPages: 1,
            sort: 'createdAt',
            order: 'desc'
        });
        await customer.put('/api/bookings/legacy-booking')
            .set('X-CSRF-Token', customer.csrfToken)
            .send({ ticketClass: 'premium' }).expect(200);
        await customer.delete('/api/bookings/legacy-booking')
            .set('X-CSRF-Token', customer.csrfToken).expect(204);
    });

    test('serves the filtered bookings page at /bookings', async () => {
        const admin = await signIn('admin', 'admin@example.com', 'admin');
        const page = await admin.get('/bookings').expect(200);

        expect(page.text).toContain('id="bookings-pagination"');
        expect(page.text).toContain('id="filter-ticket-class"');
        expect(page.text).toContain('/js/bookings.js');
    });

    test('returns bookings 10 at a time in newest-first order', async () => {
        const admin = await signIn('admin', 'admin@example.com', 'admin');
        const bookings = Array.from({ length: 12 }, (_, index) => ({
            ...bookingDetails,
            id: `page-booking-${index}`,
            createdAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
            passengers: [passenger]
        }));
        await getDb().collection('bookings').insertMany(bookings);

        const firstPage = await admin.get('/api/bookings').expect(200);
        const secondPage = await admin.get('/api/bookings?page=2').expect(200);

        expect(firstPage.body.data).toHaveLength(10);
        expect(firstPage.body.data[0].id).toBe('page-booking-11');
        expect(firstPage.body.meta).toMatchObject({
            page: 1,
            limit: 10,
            totalItems: 12,
            totalPages: 2
        });
        expect(secondPage.body.data).toHaveLength(2);
        expect(secondPage.body.meta).toMatchObject({
            page: 2,
            totalItems: 12,
            totalPages: 2
        });
        expect(secondPage.body.data.some(({ id }) =>
            firstPage.body.data.some((booking) => booking.id === id)
        )).toBe(false);
    });

    test('filters by ticket class and inclusive booking date range', async () => {
        const admin = await signIn('admin', 'admin@example.com', 'admin');
        await getDb().collection('bookings').insertMany([
            {
                ...bookingDetails,
                id: 'matching-booking',
                createdAt: '2026-03-10T18:30:00.000Z',
                passengers: [passenger]
            },
            {
                ...bookingDetails,
                id: 'wrong-class',
                ticketClass: 'premium',
                createdAt: '2026-03-10T09:00:00.000Z',
                passengers: [passenger]
            },
            {
                ...bookingDetails,
                id: 'outside-date',
                createdAt: '2026-03-11T00:00:00.000Z',
                passengers: [passenger]
            }
        ]);

        const response = await admin.get(
            '/api/bookings?ticketClass=STANDARD&startDate=2026-03-10&endDate=2026-03-10'
        ).expect(200);

        expect(response.body.data.map(({ id }) => id)).toEqual(['matching-booking']);
        expect(response.body.meta.filters).toEqual({
            ticketClass: 'standard',
            startDate: '2026-03-10',
            endDate: '2026-03-10'
        });
    });

    test('rejects invalid booking filter dates with 400', async () => {
        const admin = await signIn('admin', 'admin@example.com', 'admin');
        const response = await admin.get('/api/bookings?startDate=2026-02-30');

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/startDate/);
    });
});
