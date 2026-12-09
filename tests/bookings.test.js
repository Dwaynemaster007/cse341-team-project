import bcrypt from 'bcrypt';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { Role } from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';
import { signIn, csrfRequest } from './helpers/auth.js';

const signInUser = async (username, email, roleName = 'customer') => {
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
    const loginResponse = await signIn(agent, email, password);
expect(loginResponse.status).toBe(302);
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
        const agent = request.agent(app);

        await csrfRequest(agent, 'post', '/trips/book', {
            ...bookingDetails,
            passengers: [passenger]
        }).expect(302);

        const booking = await getDb().collection('bookings').findOne({
            'passengers.email': 'passenger@example.com'
        });

        expect(booking?.passengers[0].email).toBe('passenger@example.com');
    });

    test('denies edits and deletes by a non-passenger and lets an admin do both', async () => {
        const customerAgent = await signInUser(
            'customer',
            'customer@example.com'
        );
        const adminAgent = await signInUser(
            'admin',
            'admin@example.com',
            'admin'
        );

        const bookings = getDb().collection('bookings');

        await bookings.insertOne({
            ...bookingDetails,
            id: 'test-booking',
            createdAt: new Date().toISOString(),
            passengers: [passenger]
        });

        const url = '/api/bookings/test-booking';

        await csrfRequest(customerAgent, 'put', url, {
            ticketClass: 'premium'
        }).expect(403);

        await csrfRequest(customerAgent, 'delete', url).expect(403);

        expect(await bookings.findOne({ id: 'test-booking' })).toMatchObject({
            ticketClass: 'standard'
        });

        const updated = await csrfRequest(adminAgent, 'put', url, {
            ticketClass: 'premium'
        }).expect(200);

        expect(updated.body.ticketClass).toBe('premium');

        await csrfRequest(adminAgent, 'delete', url).expect(204);

        expect(await bookings.findOne({ id: 'test-booking' })).toBeNull();
    });

    test('lets a passenger list, edit, and delete a legacy mixed-case booking', async () => {
        const customerAgent = await signInUser(
            'passenger',
            'passenger@example.com'
        );

        await getDb().collection('bookings').insertOne({
            ...bookingDetails,
            id: 'legacy-booking',
            createdAt: new Date().toISOString(),
            passengers: [passenger]
        });

        const list = await customerAgent.get('/api/bookings').expect(200);

        expect(list.body.map(({ id }) => id)).toContain('legacy-booking');

        await csrfRequest(
            customerAgent,
            'put',
            '/api/bookings/legacy-booking',
            { ticketClass: 'premium' }
        ).expect(200);

        await csrfRequest(
            customerAgent,
            'delete',
            '/api/bookings/legacy-booking'
        ).expect(204);
    });
});