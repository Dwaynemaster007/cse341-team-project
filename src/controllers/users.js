import mongoose from 'mongoose';
import User from '../models/schemas/users.js';
import { Role, ROLE_NAMES } from '../models/schemas/roles.js';
import { findUsersPage } from '../models/users.js';
import { buildPagination, parsePagination } from '../includes/pagination.js';

const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EDITABLE_FIELDS = ['displayName', 'username', 'email', 'role'];
const MAX_KEYWORD_LENGTH = 100;

const toPublicUser = (user) => ({
    id: user._id.toString(),
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    role: user.role.name
});

const invalidId = (id) => !mongoose.isValidObjectId(id);

const usersAdminPage = (req, res) => {
    return res.render('users-admin', {
        title: 'User Administration',
        currentUserId: req.user.id
    });
};

const getAllUsers = async (req, res) => {
    try {
        const users = await User.find({}).populate('role').sort({ displayName: 1 });
        return res.status(200).json({ users: users.map(toPublicUser) });
    } catch (error) {
        console.error('GET /api/users failed:', error.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

const getUsersPage = async (req, res) => {
    const { errors, options } = parsePagination(
        { page: req.query.page, limit: req.query.limit },
        { sortFields: ['username'], defaultSort: 'username' }
    );
    const { q, role } = req.query;

    const keyword = typeof q === 'string' ? q.trim() : undefined;
    if (q !== undefined && (!keyword || keyword.length > MAX_KEYWORD_LENGTH)) {
        errors.push({ field: 'q', message: `q must be between 1 and ${MAX_KEYWORD_LENGTH} characters after trimming.` });
    }

    if (role !== undefined && !ROLE_NAMES.includes(role)) {
        errors.push({ field: 'role', message: 'role must be customer or admin.' });
    }

    if (errors.length > 0) {
        return res.status(400).json({ message: 'Invalid query parameters', errors });
    }

    const { page, limit, sort, order } = options;

    try {
        const query = { sort, order };

        if (keyword !== undefined) query.q = keyword;
        if (role !== undefined) query.role = role;

        const { users, totalItems } = await findUsersPage({ page, limit, keyword, role });

        return res.status(200).json({
            data: users.map(toPublicUser),
            pagination: buildPagination({ page, limit, totalItems }),
            query
        });
    } catch (error) {
        console.error('GET /api/users failed:', error.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

const getUserById = async (req, res) => {
    const { id } = req.params;
    if (invalidId(id)) {
        return res.status(400).json({ message: 'Invalid user id' });
    }

    try {
        const user = await User.findById(id).populate('role');
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        return res.status(200).json(toPublicUser(user));
    } catch (error) {
        console.error('GET /api/users/:id failed:', error.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

const validateUpdate = (body) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { message: 'A JSON object is required' };
    }

    const keys = Object.keys(body);
    if (keys.length === 0) {
        return { message: 'At least one field is required' };
    }

    const unsupportedField = keys.find((key) => !EDITABLE_FIELDS.includes(key));
    if (unsupportedField) {
        return { message: `Field "${unsupportedField}" cannot be updated` };
    }
    if (Object.hasOwn(body, 'displayName') &&
        (typeof body.displayName !== 'string' || !body.displayName.trim() ||
            body.displayName.trim().length > 60)) {
        return { message: 'Display name must be 1-60 characters' };
    }
    if (Object.hasOwn(body, 'username') &&
        (typeof body.username !== 'string' ||
            !USERNAME_PATTERN.test(body.username.trim().toLowerCase()))) {
        return { message: 'Username must be 3-30 characters using lowercase letters, numbers, dots, dashes, or underscores' };
    }
    if (Object.hasOwn(body, 'email') &&
        (typeof body.email !== 'string' || !EMAIL_PATTERN.test(body.email.trim().toLowerCase()))) {
        return { message: 'A valid email address is required' };
    }
    if (Object.hasOwn(body, 'role') &&
        (typeof body.role !== 'string' || !ROLE_NAMES.includes(body.role))) {
        return { message: 'A valid role is required' };
    }

    return null;
};

const updateUser = async (req, res) => {
    const { id } = req.params;
    if (invalidId(id)) {
        return res.status(400).json({ message: 'Invalid user id' });
    }

    const validationError = validateUpdate(req.body);
    if (validationError) {
        return res.status(400).json(validationError);
    }

    try {
        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (user._id.toString() === req.user.id && req.body.role === 'customer') {
            return res.status(403).json({ message: 'You cannot remove your own administrator role' });
        }

        const updates = {};
        if (Object.hasOwn(req.body, 'displayName')) {
            updates.displayName = req.body.displayName.trim();
        }
        if (Object.hasOwn(req.body, 'username')) {
            updates.username = req.body.username.trim().toLowerCase();
        }
        if (Object.hasOwn(req.body, 'email')) {
            updates.email = req.body.email.trim().toLowerCase();
        }
        if (Object.hasOwn(req.body, 'role')) {
            const role = await Role.findOne({ name: req.body.role });
            if (!role) {
                return res.status(400).json({ message: 'The requested role does not exist' });
            }
            updates.role = role._id;
        }

        const duplicateFields = [];
        if (updates.username) duplicateFields.push({ username: updates.username });
        if (updates.email) duplicateFields.push({ email: updates.email });
        if (duplicateFields.length) {
            const duplicate = await User.findOne({
                _id: { $ne: user._id },
                $or: duplicateFields
            }).lean();
            if (duplicate) {
                return res.status(409).json({ message: 'Username or email already exists' });
            }
        }

        const updatedUser = await User.findByIdAndUpdate(
            id,
            { $set: updates },
            { returnDocument: 'after', runValidators: true }
        ).populate('role');

        if (!updatedUser) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (updatedUser._id.toString() === req.user.id) {
            Object.assign(req.session.user, {
                displayName: updatedUser.displayName,
                username: updatedUser.username,
                email: updatedUser.email,
                role: updatedUser.role.name
            });
        }

        return res.status(200).json(toPublicUser(updatedUser));
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'Username or email already exists' });
        }
        if (error.name === 'ValidationError') {
            return res.status(400).json({ message: 'Invalid user data' });
        }
        console.error('PATCH /api/users/:id failed:', error.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

const deleteUser = async (req, res) => {
    const { id } = req.params;
    if (invalidId(id)) {
        return res.status(400).json({ message: 'Invalid user id' });
    }

    try {
        const user = await User.findById(id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        if (user._id.toString() === req.user.id) {
            return res.status(403).json({ message: 'You cannot delete your own administrator account' });
        }

        await User.deleteOne({ _id: user._id });
        return res.status(200).json({ message: 'User deleted successfully' });
    } catch (error) {
        console.error('DELETE /api/users/:id failed:', error.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

export { usersAdminPage, getAllUsers, getUsersPage, getUserById, updateUser, deleteUser };
