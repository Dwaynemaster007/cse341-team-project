import { getDb } from '../db/connect.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const TRAIN_TYPES = [
    'Limited Express',
    'Diesel Limited Express',
    'Steam Excursion'
];

const POWER_SOURCES = ['Electric', 'Diesel', 'Steam'];

const SORT_FIELDS = ['name', 'maxSpeedKmh', 'capacity'];

const trainsPage = (req, res) => {
    res.render('trains', { title: 'Trains' });
};

const escapeRegex = (value) => {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const trainsApi = async (req, res, next) => {
    try {
        const pageParam = req.query.page ?? '1';
        const limitParam = req.query.limit ?? String(DEFAULT_LIMIT);

        const page = Number(pageParam);
        const limit = Number(limitParam);

        const search = typeof req.query.q === 'string'
            ? req.query.q.trim()
            : '';

        const type = req.query.type ?? '';
        const powerSource = req.query.powerSource ?? '';
        const sortBy = req.query.sortBy ?? 'name';
        const sortOrder = req.query.sortOrder ?? 'asc';

        // Validate that the search parameter is a string.
        if (req.query.q !== undefined && typeof req.query.q !== 'string') {
            return res.status(400).json({
                message: 'Invalid pagination, search, filter, or sorting parameters.'
            });
        }

        // Validate pagination and search parameters.
        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > MAX_LIMIT ||
            search.length > 100 ||
            typeof type !== 'string' ||
            typeof powerSource !== 'string' ||
            typeof sortBy !== 'string' ||
            typeof sortOrder !== 'string' ||
            (type && !TRAIN_TYPES.includes(type)) ||
            (powerSource && !POWER_SOURCES.includes(powerSource)) ||
            !SORT_FIELDS.includes(sortBy) ||
            !['asc', 'desc'].includes(sortOrder)
        ) {
            return res.status(400).json({
                message: 'Invalid pagination, search, filter, or sorting parameters.'
            });
        }

        const db = getDb();
        const collection = db.collection('trains');

        // Build the database filter.
        const filter = {};

        if (search) {
            const searchRegex = new RegExp(escapeRegex(search), 'i');

            filter.$or = [
                { name: searchRegex },
                { operator: searchRegex }
            ];
        }

        if (type) {
            filter.type = type;
        }

        if (powerSource) {
            filter.powerSource = powerSource;
        }

        // Calculate pagination using the filtered results.
        const totalItems = await collection.countDocuments(filter);
        const totalPages = Math.ceil(totalItems / limit);
        const skip = (page - 1) * limit;

        // Apply sorting before pagination.
        const sortDirection = sortOrder === 'asc' ? 1 : -1;

        const trains = await collection
            .find(filter)
            .sort({ [sortBy]: sortDirection })
            .skip(skip)
            .limit(limit)
            .toArray();

        return res.status(200).json({
            trains,
            pagination: {
                currentPage: page,
                limit,
                totalItems,
                totalPages
            }
        });
    } catch (error) {
        return next(error);
    }
};

export { trainsApi, trainsPage };