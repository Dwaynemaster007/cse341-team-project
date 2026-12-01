import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import Booking from '../src/models/schemas/bookings.js';

const customer = {
  displayName: 'Dashboard Customer',
  username: 'dashboard.customer',
  email: 'dashboard.user@example.com',
  password: 'correct-horse-1',
  confirmPassword: 'correct-horse-1'
};

const register = (agent) => {
  return agent
    .post('/register')
    .type('form')
    .send(customer);
};

const login = (agent) => {
  return agent
    .post('/login')
    .type('form')
    .send({
      email: customer.email,
      password: customer.password
    });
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
    await login(agent);

    const response = await agent.get('/dashboard');

    expect(response.status).toBe(200);
    expect(response.text).toContain('Welcome, Dashboard Customer!');
    expect(response.text).toContain('My Bookings');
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
    await login(agent);

    // Simulate an older database record with a mixed-case email.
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