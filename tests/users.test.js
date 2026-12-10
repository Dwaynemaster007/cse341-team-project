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

describe('Protected user administration', () => {
    test('redirects signed-out visitors and denies customers on the admin page', async () => {
        const signedOut = await request(app).get('/users-admin');
        const customerPage = await customerAgent.get('/users-admin');

        expect(signedOut.status).toBe(302);
        expect(signedOut.headers.location).toBe('/login');
        expect(customerPage.status).toBe(403);
        expect(customerPage.text).toContain('Access Denied');
    });

    test('allows administrators to load the user administration page', async () => {
        const page = await adminAgent.get('/users-admin');

        expect(page.status).toBe(200);
        expect(page.text).toContain('User Administration');
        expect(page.text).toContain('users-table-wrap');
    });

});

describe('GET /api/users', () => {
    test('rejects unauthenticated requests to list users', async () => {
        const signedOut = await request(app).get('/api/users');

        expect(signedOut.status).toBe(401);
        expect(signedOut.body).toEqual({ message: 'Authentication required' });
    });
    test('prevents customers from listing users', async () => {
        const customerList = await customerAgent.get('/api/users');

        expect(customerList.status).toBe(403);
        expect(customerList.body).toEqual({ message: 'Forbidden' });
    });


    test('returns a list of users without private authentication fields', async () => {
        const response = await adminAgent.get('/api/users');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(3);
        response.body.data.forEach((user) => {
            expect(Object.keys(user).sort()).toEqual([
                'displayName', 'email', 'id', 'role', 'username'
            ]);
        });
        expect(response.body.pagination).toMatchObject({ page: 1, limit: 10, totalItems: 3 });
        expect(response.body.query).toEqual({ sort: 'username', order: 'asc' });
        expect(JSON.stringify(response.body)).not.toMatch(/password(Hash)?/i);
    });
});

describe('GET /api/users/:id', () => {
    test('prevents customers from retrieving individual users', async () => {
        const customerGet = await customerAgent.get(`/api/users/${customer._id}`);

        expect(customerGet.status).toBe(403);
    });

    test('retrieves an existing user without private authentication fields', async () => {
        const response = await adminAgent.get(`/api/users/${customer._id}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            id: customer._id.toString(),
            displayName: customer.displayName,
            username: customer.username,
            email: customer.email,
            role: 'customer'
        });
        expect(JSON.stringify(response.body)).not.toMatch(/password(Hash)?/i);
    });

    test('rejects an invalid user ID', async () => {
        const response = await adminAgent.get('/api/users/not-an-object-id');

        expect(response.status).toBe(400);
    });

    test('returns 404 for a nonexistent user', async () => {
        const response = await adminAgent.get('/api/users/507f1f77bcf86cd799439011');

        expect(response.status).toBe(404);
    });
    test('rejects unauthenticated requests to retrieve a user', async () => {
        const signedOut = await request(app).get(`/api/users/${customer._id}`);

        expect(signedOut.status).toBe(401);
        expect(signedOut.body).toEqual({ message: 'Authentication required' });
    });


});

describe('User write operations', () => {
    test('prevents customers from updating users', async () => {
        const customerUpdate = await customerAgent.patch(`/api/users/${customer._id}`).send({
            displayName: 'Changed'
        }).set('X-CSRF-Token', customerCsrfToken);

        expect(customerUpdate.status).toBe(403);

        const savedUser = await User.findById(customer._id);
        expect(savedUser.displayName).toBe(customer.displayName);
    });

    test('prevents customers from deleting users', async () => {
        const customerDelete = await customerAgent.delete(`/api/users/${otherCustomer._id}`)
            .set('X-CSRF-Token', customerCsrfToken);

        expect(customerDelete.status).toBe(403);
        expect(await User.findById(otherCustomer._id)).not.toBeNull();
    });

    test('prevents unauthenticated users from updating users', async () => {
        const agent = request.agent(app);
        const csrfToken = await getCsrfToken(agent, '/login');

        const response = await agent.patch(`/api/users/${customer._id}`).send({
            displayName: 'Changed'
        }).set('X-CSRF-Token', csrfToken);

        expect(response.status).toBe(401);

        const savedUser = await User.findById(customer._id);
        expect(savedUser.displayName).toBe(customer.displayName);
    });

    test('prevents unauthenticated users from deleting users', async () => {
        const agent = request.agent(app);
        const csrfToken = await getCsrfToken(agent, '/login');

        const response = await agent.delete(`/api/users/${customer._id}`)
            .set('X-CSRF-Token', csrfToken);

        expect(response.status).toBe(401);
        expect(await User.findById(customer._id)).not.toBeNull();
    });

    test('updates permitted profile fields and role, but rejects invalid and duplicate data', async () => {
        const updated = await adminAgent.put(`/api/users/${customer._id}`).send({
            displayName: 'Updated Customer',
            username: 'updated.customer',
            email: 'updated@example.com',
            role: 'admin'
        }).set('X-CSRF-Token', adminCsrfToken);

        expect(updated.status).toBe(200);
        expect(updated.body).toMatchObject({
            displayName: 'Updated Customer',
            username: 'updated.customer',
            email: 'updated@example.com',
            role: 'admin'
        });

        const savedUser = await User.findById(customer._id).populate('role');

        expect(savedUser.displayName).toBe('Updated Customer');
        expect(savedUser.username).toBe('updated.customer');
        expect(savedUser.email).toBe('updated@example.com');
        expect(savedUser.role.name).toBe('admin');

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

        expect(duplicateUsername.status).toBe(409);
        expect(duplicateEmail.status).toBe(409);
        expect(invalidEmail.status).toBe(400);
        expect(attemptedPasswordChange.status).toBe(400);
        expect(JSON.stringify(updated.body)).not.toMatch(/password(Hash)?/i);

        // Verify that rejected updates did not change the saved user.
        const unchangedUser = await User.findById(customer._id).populate('role');

        expect(unchangedUser.displayName).toBe(savedUser.displayName);
        expect(unchangedUser.username).toBe(savedUser.username);
        expect(unchangedUser.email).toBe(savedUser.email);
        expect(unchangedUser.role.name).toBe(savedUser.role.name);
        expect(unchangedUser.passwordHash).toBe(savedUser.passwordHash);
    });

    test('prevents administrators from removing their own admin role or deleting their account', async () => {
        const roleChange = await adminAgent.patch(`/api/users/${admin._id}`).send({
            role: 'customer'
        }).set('X-CSRF-Token', adminCsrfToken);

        const deletion = await adminAgent.delete(`/api/users/${admin._id}`)
            .set('X-CSRF-Token', adminCsrfToken);

        expect(roleChange.status).toBe(403);
        expect(deletion.status).toBe(403);

        const savedAdmin = await User.findById(admin._id).populate('role');

        expect(savedAdmin).not.toBeNull();
        expect(savedAdmin.role.name).toBe('admin');
    });

    test('allows an administrator to delete another user and reports missing users', async () => {
        const deleted = await adminAgent.delete(`/api/users/${customer._id}`)
            .set('X-CSRF-Token', adminCsrfToken);

        expect(deleted.status).toBe(200);
        expect(deleted.body).toEqual({ message: 'User deleted successfully' });
        expect(await User.findById(customer._id)).toBeNull();

        const missing = await adminAgent.delete(`/api/users/${customer._id}`)
            .set('X-CSRF-Token', adminCsrfToken);

        const invalid = await adminAgent.delete('/api/users/invalid')
            .set('X-CSRF-Token', adminCsrfToken);

        expect(missing.status).toBe(404);
        expect(invalid.status).toBe(400);
    });
});


describe('User pagination and search', () => {
    test('returns the correct users on each page', async () => {
        const firstPage = await adminAgent.get('/api/users?page=1&limit=2');

        expect(firstPage.status).toBe(200);
        expect(firstPage.body.data).toHaveLength(2);
        expect(firstPage.body.data[0].id).toBe(admin._id.toString());
        expect(firstPage.body.data[1].id).toBe(customer._id.toString());

        expect(firstPage.body.pagination).toEqual({
            page: 1,
            limit: 2,
            totalItems: 3,
            totalPages: 2,
            hasNextPage: true,
            hasPreviousPage: false
        });

        const secondPage = await adminAgent.get('/api/users?page=2&limit=2');

        expect(secondPage.status).toBe(200);
        expect(secondPage.body.data).toHaveLength(1);
        expect(secondPage.body.data[0].id).toBe(otherCustomer._id.toString());

        expect(secondPage.body.pagination).toEqual({
            page: 2,
            limit: 2,
            totalItems: 3,
            totalPages: 2,
            hasNextPage: false,
            hasPreviousPage: true
        });
    });

    test('filters users by role', async () => {
        const response = await adminAgent.get('/api/users?role=customer');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);

        expect(response.body.data[0].id).toBe(customer._id.toString());
        expect(response.body.data[1].id).toBe(otherCustomer._id.toString());

        response.body.data.forEach((user) => {
            expect(user.role).toBe('customer');
        });

        expect(response.body.pagination.totalItems).toBe(2);
        expect(response.body.pagination.totalPages).toBe(1);
    });

    test('searches users by display name, username and email', async () => {
        const byName = await adminAgent.get('/api/users?q=Customer%20One');

        expect(byName.status).toBe(200);
        expect(byName.body.data).toHaveLength(1);
        expect(byName.body.data[0].id).toBe(customer._id.toString());
        expect(byName.body.pagination.totalItems).toBe(1);

        const byUsername = await adminAgent.get('/api/users?q=customer.two');

        expect(byUsername.status).toBe(200);
        expect(byUsername.body.data).toHaveLength(1);
        expect(byUsername.body.data[0].id).toBe(otherCustomer._id.toString());
        expect(byUsername.body.pagination.totalItems).toBe(1);

        const byEmail = await adminAgent.get('/api/users?q=other@example.com');

        expect(byEmail.status).toBe(200);
        expect(byEmail.body.data).toHaveLength(1);
        expect(byEmail.body.data[0].id).toBe(otherCustomer._id.toString());
        expect(byEmail.body.pagination.totalItems).toBe(1);

        const byPartialName = await adminAgent.get('/api/users?q=Customer');

        expect(byPartialName.status).toBe(200);
        expect(byPartialName.body.data).toHaveLength(2);
        expect(byPartialName.body.data[0].id).toBe(customer._id.toString());
        expect(byPartialName.body.data[1].id).toBe(otherCustomer._id.toString());
        expect(byPartialName.body.pagination.totalItems).toBe(2);
    });

    test('returns an empty result when no users match the search', async () => {
        const response = await adminAgent.get('/api/users?q=nonexistent');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);

        expect(response.body.pagination).toEqual({
            page: 1,
            limit: 10,
            totalItems: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false
        });
    });
});
