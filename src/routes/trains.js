import { getDb } from '../db/connect.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const trainsPage = (req, res) => {
    res.render('trains', { title: 'Trains' });
};

const trainsApi = async (req, res, next) => {
    try {
        const pageParam = req.query.page ?? '1';
        const limitParam = req.query.limit ?? String(DEFAULT_LIMIT);

        const page = Number(pageParam);
        const limit = Number(limitParam);

        // Validate pagination parameters.
        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            limit > MAX_LIMIT
        ) {
            return res.status(400).json({
                message: 'Page must be a positive integer and limit must be between 1 and 100.'
            });
        }

        const db = getDb();
        const collection = db.collection('trains');

        // Count all trains to calculate pagination metadata.
        const totalItems = await collection.countDocuments();
        const totalPages = Math.ceil(totalItems / limit);
        const skip = (page - 1) * limit;

        // Retrieve only the trains for the requested page.
        const trains = await collection
            .find({})
            .sort({ name: 1 })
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