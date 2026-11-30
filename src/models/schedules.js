import Schedule from './schemas/schedules.js';
import { getTripById } from './trips.js';

export async function getSchedulesByTripId(tripId, month) {
    const trip = await getTripById(tripId);

    // If the trip does not exist, return null (the controller responds with 404)
    if (!trip) {
        return null;
    }

    // If a month is provided and the trip does not operate in that month, there are no schedules
    if (month !== undefined && !trip.operatingMonths.includes(month)) {
        return [];
    }

    return Schedule.find({ tripId }).lean();
}