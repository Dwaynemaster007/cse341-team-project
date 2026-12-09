import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import User from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';

const PASSWORD = 'testing-password-1';

const createAccount = async ({ displayName, username, email, roleName = 'customer' }) => {
    const role = await Role.findOne({ name: roleName });
    return User.create({
        displayName,
        username,
        email,
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        role: role._id
    });
};

const getCsrfToken = async (agent, path) => {
  const page = await agent.get(path);
  const match = page.text.match(
    /<meta name="csrf-token" content="([^"]+)"/
  );

  if (!match) {
    throw new Error(`CSRF token not found on ${path}`);
  }

  return match[1];
};

const signIn = async (email) => {
    const agent = request.agent(app);
    const csrfToken = await getCsrfToken(agent, '/login');
    const response = await agent.post('/login').type('form').send({ email, password: PASSWORD, _csrf: csrfToken });
    expect(response.status).toBe(302);
    return agent;
};

describe('Protected user administration', () => {
    let admin;
    let customer;
    let otherCustomer;
    let adminAgent;
    let customerAgent;
    let adminCsrfToken;
    let customerCsrfToken;

    beforeEach(async () => {
        await User.syncIndexes();
        admin = await createAccount({
            displayName: 'Admin User',
            username: 'admin.user',
            email: 'admin@example.com',
            roleName: 'admin'
        });
        customer = await createAccount({
            displayName: 'Customer One',
            username: 'customer.one',
            email: 'customer@example.com'
        });
        otherCustomer = await createAccount({
            displayName: 'Customer Two',
            username: 'customer.two',
            email: 'other@example.com'
        });
        adminAgent = await signIn(admin.email);
        customerAgent = await signIn(customer.email);
        adminCsrfToken = await getCsrfToken(adminAgent, '/admin');
        customerCsrfToken = await getCsrfToken(customerAgent, '/');
    });

    test('redirects signed-out visitors and denies customers on the admin page', async () => {
        const signedOut = await request(app).get('/users-admin');
        const customerPage = await customerAgent.get('/users-admin');

        expect(signedOut.status).toBe(302);
        expect(signedOut.headers.location).toBe('/login');
        expect(customerPage.status).toBe(403);
        expect(customerPage.text).toContain('Access Denied');
    });

    test('allows administrators to load the page and lists only public user fields', async () => {
        const page = await adminAgent.get('/users-admin');
        const response = await adminAgent.get('/api/users');

        expect(page.status).toBe(200);
        expect(page.text).toContain('User Administration');
        expect(page.text).toContain('users-table-wrap');
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(3);
        expect(response.body.data[0]).toHaveProperty('role');
        expect(response.body.pagination).toMatchObject({ page: 1, limit: 10, totalItems: 3 });
        expect(response.body.query).toEqual({ sort: 'username', order: 'asc' });
        expect(JSON.stringify(response.body)).not.toMatch(/password(Hash)?/i);
    });

    test('requires an administrator for all user API operations', async () => {
        const signedOut = await request(app).get('/api/users');
        const customerList = await customerAgent.get('/api/users');
        const customerGet = await customerAgent.get(`/api/users/${customer._id}`);
        const customerUpdate = await customerAgent.patch(`/api/users/${customer._id}`).send({
            displayName: 'Changed'
        }).set('X-CSRF-Token', customerCsrfToken);
        const customerDelete = await customerAgent.delete(`/api/users/${otherCustomer._id}`).set('X-CSRF-Token', customerCsrfToken);

        expect(signedOut.status).toBe(401);
        expect(signedOut.body).toEqual({ message: 'Authentication required' });
        expect(customerList.status).toBe(403);
        expect(customerGet.status).toBe(403);
        expect(customerUpdate.status).toBe(403);
        expect(customerDelete.status).toBe(403);
        expect(customerList.body).toEqual({ message: 'Forbidden' });
    });

    test('retrieves a user and returns 400 or 404 for invalid or missing IDs', async () => {
        const retrieved = await adminAgent.get(`/api/users/${customer._id}`);
        const invalid = await adminAgent.get('/api/users/not-an-object-id');
        const missing = await adminAgent.get('/api/users/507f1f77bcf86cd799439011');

        expect(retrieved.status).toBe(200);
        expect(retrieved.body).toMatchObject({
            id: customer._id.toString(),
            displayName: customer.displayName,
            username: customer.username,
            email: customer.email,
            role: 'customer'
        });
        expect(JSON.stringify(retrieved.body)).not.toMatch(/password(Hash)?/i);
        expect(invalid.status).toBe(400);
        expect(missing.status).toBe(404);
    });

    test('updates permitted profile fields and role, but rejects invalid and duplicate data', async () => {
        const updated = await adminAgent.put(`/api/users/${customer._id}`).send({
            displayName: 'Updated Customer',
            username: 'updated.customer',
            email: 'updated@example.com',
            role: 'admin'
        }).set('X-CSRF-Token', adminCsrfToken);
        const duplicateUsername = await adminAgent.patch(`/api/users/${customer._id}`).send({
            username: otherCustomer.username
        }).set('X-CSRF-Token', adminCsrfToken);
        const duplicateEmail = await adminAgent.patch(`/api/users/${customer._id}`).send({
            email: otherCustomer.email
        }).set('X-CSRF-Token', adminCsrfToken);
        const invalidEmail = await adminAgent.patch(`/api/users/${customer._id}`).send({
            email: 'not-an-email'
        }).set('X-CSRF-Token', adminCsrfToken);
        const attemptedPasswordChange = await adminAgent.patch(`/api/users/${customer._id}`).send({
            passwordHash: 'plaintext'
        }).set('X-CSRF-Token', adminCsrfToken);

        expect(updated.status).toBe(200);
        expect(updated.body).toMatchObject({
            displayName: 'Updated Customer',
            username: 'updated.customer',
            email: 'updated@example.com',
            role: 'admin'
        });
        expect(duplicateUsername.status).toBe(409);
        expect(duplicateEmail.status).toBe(409);
        expect(invalidEmail.status).toBe(400);
        expect(attemptedPasswordChange.status).toBe(400);
        expect(JSON.stringify(updated.body)).not.toMatch(/password(Hash)?/i);
    });

    test('prevents administrators from removing their own admin role or deleting their account', async () => {
        const roleChange = await adminAgent.patch(`/api/users/${admin._id}`).send({
            role: 'customer'
        }).set('X-CSRF-Token', adminCsrfToken);
        const deletion = await adminAgent.delete(`/api/users/${admin._id}`).set('X-CSRF-Token', adminCsrfToken);

        expect(roleChange.status).toBe(403);
        expect(deletion.status).toBe(403);
        expect(await User.findById(admin._id)).not.toBeNull();
    });

    test('allows an administrator to delete another user and reports missing users', async () => {
        const deleted = await adminAgent.delete(`/api/users/${customer._id}`).set('X-CSRF-Token', adminCsrfToken);
        const missing = await adminAgent.delete(`/api/users/${customer._id}`).set('X-CSRF-Token', adminCsrfToken);
        const invalid = await adminAgent.delete('/api/users/invalid').set('X-CSRF-Token', adminCsrfToken);

        expect(deleted.status).toBe(200);
        expect(deleted.body).toEqual({ message: 'User deleted successfully' });
        expect(await User.findById(customer._id)).toBeNull();
        expect(missing.status).toBe(404);
        expect(invalid.status).toBe(400);
    });
});
