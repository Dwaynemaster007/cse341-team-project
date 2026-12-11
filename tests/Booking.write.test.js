import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import booking from '../src/models/schemas/bookings.js';
import { Role } from '../src/models/schemas/roles.js';
import User from '../src/models/schemas/users.js';
import { getTicketClassesForDay } from '../src/models/ticket-classes.js';

// These accounts exist only while a test runs
const PASSWORD = 'testing-password-1';
const ADMIN = { username: 'write.admin', email: 'write.admin@example.com', roleName: 'admin' };
const USER = { username: 'write.owner', email: 'write.owner@example.com', roleName: 'customer' };
const EMAILS = [ADMIN.email, USER.email];

const OWN_ID = 'TESTWRITEOWN';
const OTHER_ID = 'TESTWRITEOTHER';
const NEW_EMAIL = 'new.rider@example.com';

const details = (email) => ({
    tripId: 'alpine-panorama',
    scheduleId: '1',
    selectedDay: 'friday',
    ticketClass: 'standard',
    passengers: [{ firstName: 'Test', lastName: 'Rider', email, phone: '0000000000' }]
});

const findSaved = (id) => booking.findOne({ id }).lean();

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

// A signed-out visitor with a valid token, so the request reaches the login check
async function visitor() {
    const agent = request.agent(app);
    agent.csrfToken = await getCsrfToken(agent, '/');
    return agent;
}

async function otherTicketClass() {
    const classes = await getTicketClassesForDay('friday');
    const option = classes.find((item) => item.class !== 'standard');
    expect(option, 'seed needs a second Friday ticket class').toBeDefined();
    return option.class;
}

beforeEach(async () => {
    await User.deleteMany({ email: { $in: EMAILS } });
    await createUser(ADMIN);
    await createUser(USER);
    const createdAt = '2026-11-16T10:00:00.000Z';
    await booking.create([
        { id: OWN_ID, createdAt, ...details(USER.email) },
        { id: OTHER_ID, createdAt, ...details('someone.else@example.com') }
    ]);
});

afterEach(async () => {
    await User.deleteMany({ email: { $in: EMAILS } });
    await booking.deleteMany({
        $or: [{ id: { $in: [OWN_ID, OTHER_ID] } }, { 'passengers.email': NEW_EMAIL }]
    });
});

describe('POST /trips/book', () => {
    it('saves the booking and redirects to its confirmation page', async () => {
        const agent = await visitor();
        const res = await agent.post('/trips/book')
            .send({ ...details(NEW_EMAIL), _csrf: agent.csrfToken });

        expect(res.status).toBe(302);
        expect(res.headers.location).toMatch(/^\/trips\/confirmation\//);

        const saved = await findSaved(res.headers.location.split('/').pop());
        expect(saved).toMatchObject({ tripId: 'alpine-panorama', ticketClass: 'standard' });
        expect(saved.passengers[0].email).toBe(NEW_EMAIL);
    });
});

describe('PUT /api/bookings/:id', () => {
    it.each([
        ['the owner', USER],
        ['an admin', ADMIN]
    ])('lets %s change the ticket class', async (_who, account) => {
        const ticketClass = await otherTicketClass();
        const agent = await signIn(account);
        const res = await agent.put(`/api/bookings/${OWN_ID}`)
            .set('X-CSRF-Token', agent.csrfToken).send({ ticketClass });

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ id: OWN_ID, ticketClass });
        expect((await findSaved(OWN_ID)).ticketClass).toBe(ticketClass);
    });

    it.each([
        ['missing', {}],
        ['invalid', { ticketClass: 'no-such-class' }]
    ])('returns 400 when the ticket class is %s', async (_case, body) => {
        const agent = await signIn(USER);
        const res = await agent.put(`/api/bookings/${OWN_ID}`)
            .set('X-CSRF-Token', agent.csrfToken).send(body);

        expect(res.status).toBe(400);
        expect((await findSaved(OWN_ID)).ticketClass).toBe('standard');
    });

    it('returns 401 when signed out and changes nothing', async () => {
        const ticketClass = await otherTicketClass();
        const agent = await visitor();
        const res = await agent.put(`/api/bookings/${OWN_ID}`)
            .set('X-CSRF-Token', agent.csrfToken).send({ ticketClass });

        expect(res.status).toBe(401);
        expect((await findSaved(OWN_ID)).ticketClass).toBe('standard');
    });

    it('returns 403 for another passenger\'s booking and changes nothing', async () => {
        const ticketClass = await otherTicketClass();
        const agent = await signIn(USER);
        const res = await agent.put(`/api/bookings/${OTHER_ID}`)
            .set('X-CSRF-Token', agent.csrfToken).send({ ticketClass });

        expect(res.status).toBe(403);
        expect((await findSaved(OTHER_ID)).ticketClass).toBe('standard');
    });

    it('returns 404 for an unknown booking id', async () => {
        const agent = await signIn(ADMIN);
        const res = await agent.put('/api/bookings/NOSUCHBOOKING')
            .set('X-CSRF-Token', agent.csrfToken).send({ ticketClass: 'standard' });

        expect(res.status).toBe(404);
    });
});

describe('DELETE /api/bookings/:id', () => {
    it.each([
        ['the owner', USER],
        ['an admin', ADMIN]
    ])('lets %s delete a booking', async (_who, account) => {
        const agent = await signIn(account);
        const res = await agent.delete(`/api/bookings/${OWN_ID}`)
            .set('X-CSRF-Token', agent.csrfToken);

        expect(res.status).toBe(204);
        expect(await findSaved(OWN_ID)).toBeNull();
    });

    it('returns 401 when signed out and keeps the booking', async () => {
        const agent = await visitor();
        const res = await agent.delete(`/api/bookings/${OWN_ID}`)
            .set('X-CSRF-Token', agent.csrfToken);

        expect(res.status).toBe(401);
        expect(await findSaved(OWN_ID)).not.toBeNull();
    });

    it('returns 403 for another passenger\'s booking and keeps it', async () => {
        const agent = await signIn(USER);
        const res = await agent.delete(`/api/bookings/${OTHER_ID}`)
            .set('X-CSRF-Token', agent.csrfToken);

        expect(res.status).toBe(403);
        expect(await findSaved(OTHER_ID)).not.toBeNull();
    });

    it('returns 404 for an unknown booking id', async () => {
        const agent = await signIn(ADMIN);
        const res = await agent.delete('/api/bookings/NOSUCHBOOKING')
            .set('X-CSRF-Token', agent.csrfToken);

        expect(res.status).toBe(404);
    });
});