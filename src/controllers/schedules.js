import { getSchedulesByTripId } from '../models/schedules.js';

/**
 * API: GET /api/trips/:id/schedules
 * Returns all schedules for a trip, or 404 when the trip does not exist.
 */
const getSchedulesForTrip = async (req, res) => {
    const { id } = req.params;

    try {
        const schedules = await getSchedulesByTripId(id);

        // The model returns null when the trip does not exist
        if (schedules === null) {
            return res.status(404).json({ message: 'Trip not found' });
        }

        return res.status(200).json(schedules);
    } catch (error) {
        console.error('GET /api/trips/:id/schedules failed:', error.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

/**
 * API: GET /api/trips/:id/schedules?month=7
 * Returns the schedules for a trip in a specific month.
 * Responds 400 when the month is not a number between 1 and 12.
 */
const getSchedulesForTripAndMonth = async (req, res) => {
    const { id } = req.params;

    // Query string values are strings, so convert to a number first
    const month = Number(req.query.month);

    if (!Number.isInteger(month) || month < 1 || month > 12) {
        return res
            .status(400)
            .json({ message: 'Month must be a number between 1 and 12' });
    }

    try {
        const schedules = await getSchedulesByTripId(id, month);

        if (schedules === null) {
            return res.status(404).json({ message: 'Trip not found' });
        }

        return res.status(200).json(schedules);
    } catch (error) {
        console.error('GET /api/trips/:id/schedules?month failed:', error.message);
        return res.status(500).json({ message: 'Internal server error' });
    }
};

export { getSchedulesForTrip, getSchedulesForTripAndMonth };