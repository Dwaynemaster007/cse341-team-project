import bcrypt from 'bcrypt';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { Role } from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';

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
    await agent.post('/login').type('form').send({ email, password }).expect(302);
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
        await request(app).post('/trips/book').send({
            ...bookingDetails,
            passengers: [passenger]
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
        await customer.put(url).send({ ticketClass: 'premium' }).expect(403);
        await customer.delete(url).expect(403);
        expect(await bookings.findOne({ id: 'test-booking' })).toMatchObject({
            ticketClass: 'standard'
        });

        const updated = await admin.put(url).send({ ticketClass: 'premium' }).expect(200);
        expect(updated.body.ticketClass).toBe('premium');
        await admin.delete(url).expect(204);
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
        expect(list.body.map(({ id }) => id)).toContain('legacy-booking');
        await customer.put('/api/bookings/legacy-booking').send({ ticketClass: 'premium' }).expect(200);
        await customer.delete('/api/bookings/legacy-booking').expect(204);
    });
});
