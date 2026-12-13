import {
    getAllSchedules,
    getScheduleById,
    getSchedulesByTripId
} from '../models/schedules.js';
import { getTripById } from '../models/trips.js';

export async function getSchedules(req, res) {
    try {
        return res.status(200).json(await getAllSchedules());
    } catch (error) {
        console.error('Failed to retrieve schedules:', error);
        return res.status(500).json({ message: 'Failed to fetch schedules' });
    }
}

export async function getSchedule(req, res) {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
        return res.status(400).json({ message: 'Invalid schedule ID' });
    }

    try {
        const schedule = await getScheduleById(id);

        if (!schedule) {
            return res.status(404).json({ message: 'Schedule not found' });
        }

        return res.status(200).json(schedule);
    } catch (error) {
        console.error('Failed to retrieve schedule:', error);
        return res.status(500).json({ message: 'Failed to fetch schedule' });
    }
}

export async function getTripSchedules(req, res) {
    const { tripId } = req.params;

    try {
        const trip = await getTripById(tripId);

        if (!trip) {
            return res.status(404).json({ message: 'Trip not found' });
        }

        return res.status(200).json(await getSchedulesByTripId(tripId));
    } catch (error) {
        console.error('Failed to retrieve trip schedules:', error);
        return res.status(500).json({ message: 'Failed to fetch trip schedules' });
    }
}
