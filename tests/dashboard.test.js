import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import Booking from '../src/models/schemas/bookings.js';
import { Role } from '../src/models/schemas/roles.js';
import { signIn, getCsrfToken } from './helpers/auth.js';

const customer = {
    displayName: 'Dashboard Customer',
    username: 'dashboard.customer',
    email: 'dashboard.user@example.com',
    password: 'correct-horse-1',
    confirmPassword: 'correct-horse-1'
};

const register = async (agent) => {
    const csrfToken = await getCsrfToken(agent, '/register');

    return agent.post('/register')
        .type('form')
        .send({ ...customer, _csrf: csrfToken });
};

const bookingData = (id, email) => ({
    id,
    createdAt: new Date().toISOString(),
    scheduleId: '1',
    tripId: 'alpine-panorama',
    ticketClass: 'standard',
    selectedDay: 'friday',
    passengers: [
        {
            firstName: 'Test',
            lastName: 'Passenger',
            email,
            phone: '4799999999'
        }
    ]
});

beforeEach(async () => {
    await User.syncIndexes();
});

describe('User dashboard', () => {
    test('redirects signed-out visitors to login', async () => {
        const response = await request(app).get('/dashboard');

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login');
    });

    test('shows the signed-in customer dashboard and welcome message', async () => {
        const agent = request.agent(app);

        await register(agent);
        await signIn(agent, customer.email, customer.password).expect(302);

        const response = await agent.get('/dashboard');

        expect(response.status).toBe(200);
        expect(response.text).toContain('Welcome, Dashboard Customer!');
        expect(response.text).toContain('My Bookings');
    });

    test('redirects administrators from the customer dashboard to admin', async () => {
        const role = await Role.findOne({ name: 'admin' });
        const password = 'correct-horse-1';

        await User.create({
            displayName: 'Dashboard Admin',
            username: 'dashboard.admin',
            email: 'dashboard.admin@example.com',
            passwordHash: await bcrypt.hash(password, 4),
            role: role._id
        });

        const agent = request.agent(app);
        await signIn(agent, 'dashboard.admin@example.com', password).expect(302);

        const response = await agent.get('/dashboard');

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/admin');
    });
});

describe('My bookings API', () => {
    test('returns 401 when the user is signed out', async () => {
        const response = await request(app).get('/api/my-bookings');

        expect(response.status).toBe(401);
        expect(response.body.message).toBe('Authentication required');
    });

    test('returns only bookings belonging to the signed-in customer', async () => {
        const agent = request.agent(app);

        await register(agent);
        const loginResponse = await signIn(agent, customer.email, customer.password);
expect(loginResponse.status).toBe(302);

        await Booking.collection.insertOne(
            bookingData('DASHBOARD-OWN-1', 'Dashboard.User@Example.com')
        );
        await Booking.create(
            bookingData('DASHBOARD-OTHER-1', 'another.user@example.com')
        );

        const response = await agent.get('/api/my-bookings');

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(1);
        expect(response.body[0].id).toBe('DASHBOARD-OWN-1');
    });
});