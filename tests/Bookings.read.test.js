import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import booking from '../src/models/schemas/bookings.js';
import { Role } from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';

// These accounts exist only while a test runs
const PASSWORD = 'testing-password-1';
const ADMIN = { username: 'read.admin', email: 'read.admin@example.com', roleName: 'admin' };
const USER = { username: 'read.owner', email: 'read.owner@example.com', roleName: 'customer' };
const EMAILS = [ADMIN.email, USER.email];

const OWN_ID = 'TESTREADOWN';
const OTHER_ID = 'TESTREADOTHER';

const makeBooking = (id, email) => ({
    id,
    createdAt: '2026-11-16T10:00:00.000Z',
    tripId: 'alpine-panorama',
    scheduleId: '1',
    selectedDay: 'friday',
    ticketClass: 'standard',
    passengers: [{ firstName: 'Test', lastName: 'Rider', email, phone: '0000000000' }]
});

// Reads the CSRF token from a page, so the agent's session holds the same token
async function getCsrfToken(agent, path) {
    const page = await agent.get(path);
    const match = page.text.match(/<meta name="csrf-token" content="([^"]+)"/);
    if (!match) throw new Error(`CSRF token not found on ${path}`);
    return match[1];
}

async function createUser({ username, email, roleName }) {
    const role = await Role.findOne({ name: roleName });
    await User.create({
        displayName: username,
        username,
        email,
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        role: role._id
    });
}

async function signIn({ email }) {
    const agent = request.agent(app);
    const token = await getCsrfToken(agent, '/login');
    await agent.post('/login').type('form')
        .send({ email, password: PASSWORD, _csrf: token })
        .expect(302);
    // Login creates a new session, so read a fresh token
    agent.csrfToken = await getCsrfToken(agent, '/');
    return agent;
}

const idsIn = (body) => body.data.map((item) => item.id);

beforeEach(async () => {
    await User.deleteMany({ email: { $in: EMAILS } });
    await createUser(ADMIN);
    await createUser(USER);
    await booking.create([
        makeBooking(OWN_ID, USER.email),
        makeBooking(OTHER_ID, 'someone.else@example.com')
    ]);
});

afterEach(async () => {
    await User.deleteMany({ email: { $in: EMAILS } });
    await booking.deleteMany({ id: { $in: [OWN_ID, OTHER_ID] } });
});

describe('GET /api/bookings', () => {
    it('returns 401 when nobody is signed in', async () => {
        const res = await request(app).get('/api/bookings');

        expect(res.status).toBe(401);
        expect(res.body.message).toBe('Authentication required');
    });

    it('lets an admin see bookings belonging to different passengers', async () => {
        const agent = await signIn(ADMIN);
        const res = await agent.get('/api/bookings');

        expect(res.status).toBe(200);
        expect(idsIn(res.body)).toEqual(expect.arrayContaining([OWN_ID, OTHER_ID]));
    });

    it('shows a standard user only their own bookings', async () => {
        const agent = await signIn(USER);
        const res = await agent.get('/api/bookings');

        expect(res.status).toBe(200);
        expect(idsIn(res.body)).toContain(OWN_ID);
        expect(idsIn(res.body)).not.toContain(OTHER_ID);
    });
});

describe('GET /api/bookings/:id', () => {
    it('returns 401 when nobody is signed in', async () => {
        const res = await request(app).get(`/api/bookings/${OWN_ID}`);

        expect(res.status).toBe(401);
    });

    it('returns a standard user their own booking', async () => {
        const agent = await signIn(USER);
        const res = await agent.get(`/api/bookings/${OWN_ID}`);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ id: OWN_ID, tripId: 'alpine-panorama', ticketClass: 'standard' });
    });

    it('returns 403 when a standard user requests another passenger\'s booking', async () => {
        const agent = await signIn(USER);
        const res = await agent.get(`/api/bookings/${OTHER_ID}`);

        expect(res.status).toBe(403);
        expect(res.body.message).toBe('Forbidden');
    });

    it('lets an admin view any booking', async () => {
        const agent = await signIn(ADMIN);
        const res = await agent.get(`/api/bookings/${OTHER_ID}`);

        expect(res.status).toBe(200);
        expect(res.body.id).toBe(OTHER_ID);
    });

    it('returns 404 for a booking id that does not exist', async () => {
        const agent = await signIn(ADMIN);
        const res = await agent.get('/api/bookings/NOSUCHBOOKING');

        expect(res.status).toBe(404);
        expect(res.body.message).toBe('Booking not found');
    });
});