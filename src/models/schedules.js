import { getDb } from '../db/connect.js';

export function getBookingSchedules() {
    return getDb().collection('schedules')
        .find({}, { projection: { _id: 0, id: 1, tripId: 1, departureTime: 1, daysOfWeek: 1 } })
        .toArray();
}

export function getScheduleById(id) {
    return getDb().collection('schedules').findOne(
        { id: Number(id) },
        { projection: { _id: 0 } }
    );
}

export function getAllSchedules() {
    return getDb().collection('schedules')
        .find({}, { projection: { _id: 0 } })
        .sort({ id: 1 })
        .toArray();
}

export function getSchedulesByTripId(tripId) {
    return getDb().collection('schedules')
        .find({ tripId }, { projection: { _id: 0 } })
        .sort({ id: 1 })
        .toArray();
}
