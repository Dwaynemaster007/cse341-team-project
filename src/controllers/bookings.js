
import { getDb } from '../db/connect.js';
import { generateConfirmationCode } from '../includes/helpers.js';
import {
    getBookingById as findBookingById,
    createBooking,
    updateBookingById,
    deleteBookingById,
    passengerEmailPattern,
    getBookingsPage,
    getBookingsByPassengerEmail
} from "../models/bookings.js";
import {
    getAllTicketClasses,
    getTicketClassesForDay
} from '../models/ticket-classes.js';
import { getTripById as findTripById } from '../models/trips.js';
import { getBookingSchedules, getScheduleById } from '../models/schedules.js';
import {
    parsePagination,
    parseBookingFilters,
    ApiError
} from '../utils/queryValidation.js';

const trimmed = (value) => {
    return typeof value === 'string' ? value.trim() : '';
};

export async function getBookingById(req, res) {
    try {
        const { id } = req.params;

        const booking = await findBookingById(id);

        // This is the 404 check
        if (!booking) {
            return res.status(404).json({
                message: "Booking not found",
            });
        }

        // New ownership check
        if (req.user.role !== 'admin') {
            const emailPattern = passengerEmailPattern(req.user.email);
            if (!booking.passengers.some(({ email }) => emailPattern.test(email))) {
                return res.status(403).json({ message: 'Forbidden' });
            }
        }

        return res.status(200).json(booking);
    } catch (error) {
        console.error("Error fetching booking:", error);

        return res.status(500).json({
            message: "Failed to fetch booking",
        });
    }
}

export async function updateBooking(req, res) {
    try {
        const { id } = req.params;
        const ticketClass = trimmed(req.body?.ticketClass);

        if (!ticketClass) {
            return res.status(400).json({ message: 'Ticket class is required' });
        }

        const existingBooking = await findBookingById(id);

        if (!existingBooking) {
            return res.status(404).json({ message: 'Booking not found' });
        }

        if (req.user.role !== 'admin') {
            const emailPattern = passengerEmailPattern(req.user.email);
            if (!existingBooking.passengers.some(({ email }) => emailPattern.test(email))) {
                return res.status(403).json({ message: 'Forbidden' });
            }
        }

        const tripId = trimmed(req.body?.tripId ?? existingBooking.tripId);
        const scheduleId = trimmed(req.body?.scheduleId ?? existingBooking.scheduleId);
        const selectedDay = trimmed(req.body?.selectedDay ?? existingBooking.selectedDay);

        if (!tripId || !/^\d+$/.test(scheduleId) || !selectedDay) {
            return res.status(400).json({ message: 'Trip, schedule, and day are required' });
        }

        const [trip, schedule] = await Promise.all([
            findTripById(tripId),
            getScheduleById(scheduleId)
        ]);

        if (!trip || schedule?.tripId !== tripId || !schedule.daysOfWeek?.includes(selectedDay)) {
            return res.status(400).json({ message: 'Select a valid trip, schedule, and day' });
        }

        const availableClasses = await getTicketClassesForDay(selectedDay);

        if (!availableClasses.some((option) => option.class === ticketClass)) {
            return res.status(400).json({
                message: 'Ticket class is not available on the selected day'
            });
        }

        const updatedBooking = await updateBookingById(
            id,
            { tripId, scheduleId: String(schedule.id), selectedDay, ticketClass },
            req.user,
            existingBooking.selectedDay
        );

        if (!updatedBooking) {
            return res.status(409).json({
                message: 'The booking changed. Reload it and try again.'
            });
        }

        return res.status(200).json(updatedBooking);

    } catch (error) {
        console.error("Failed to update booking:", error);

        return res.status(500).json({
            message: "Failed to update booking",
        });
    }
}

export async function listBookingSchedules(req, res) {
    try {
        return res.json(await getBookingSchedules());
    } catch (error) {
        console.error('Failed to list booking schedules:', error);
        return res.status(500).json({ message: 'Failed to list booking schedules' });
    }
}

export async function deleteBooking(req, res) {
    try {
        const { id } = req.params;
        const deletedBooking = await deleteBookingById(id, req.user);

        if (deletedBooking) {
            return res.status(204).end();
        }

        const existingBooking = await findBookingById(id);
        if (!existingBooking) {
            return res.status(404).json({ message: 'Booking not found' });
        }

        return res.status(403).json({ message: 'Forbidden' });
    } catch (error) {
        console.error('Failed to delete booking:', error);
        return res.status(500).json({ message: 'Failed to delete booking' });
    }
}

export async function getAllBookings(req, res) {
    try {
        const { page, limit } = parsePagination(req.query);
        const ticketClasses = await getAllTicketClasses();
        const allowedTicketClasses = ticketClasses
            .map((ticketClass) => ticketClass.class)
            .filter(Boolean);
        const { filters, mongoFilter } = parseBookingFilters(
            req.query,
            allowedTicketClasses
        );

        if (req.user.role !== 'admin') {
            mongoFilter['passengers.email'] = passengerEmailPattern(req.user.email);
        }

        const { data, totalItems } = await getBookingsPage({
            filter: mongoFilter,
            page,
            limit
        });

        return res.status(200).json({
            data,
            meta: {
                page,
                limit,
                totalItems,
                totalPages: Math.ceil(totalItems / limit),
                sort: 'createdAt',
                order: 'desc',
                filters
            }
        });
    } catch (error) {
        if (error instanceof ApiError) {
            return res.status(error.statusCode).json({ message: error.message });
        }

        console.error("Failed to retrieve bookings:", error);

        return res.status(500).json({
            message: "Failed to fetch bookings",
        });
    }
}


export function bookingsAdminPage(req, res) {
    res.render('bookings', {
        title: 'Bookings Admin'
    });
}

const bookingPage = async (req, res) => {
    const { scheduleId } = req.params;

    const db = getDb();
    const schedule = await getScheduleById(scheduleId);
    const trip = await db.collection('trips').findOne({
        id: schedule.tripId
    });

    res.render('trips/book', {
        title: 'Book Trip',
        schedule,
        distance: trip.distance
    });
};

const processBookingRequest = async (req, res) => {
    try {
        const booking = {
            ...req.body,
            id: generateConfirmationCode(),
            createdAt: new Date().toISOString()
        };

        await createBooking(booking);

        return res.redirect(`/trips/confirmation/${booking.id}`);
    } catch (error) {
        console.error("Error creating booking:", error);

        return res.status(500).json({
            message: "Failed to create booking"
        });
    }
};

export { bookingPage, processBookingRequest };

export async function getMyBookings(req, res) {
  try {
    const email = req.user.email.toLowerCase();
    const bookings = await getBookingsByPassengerEmail(email);

    return res.status(200).json(bookings);
  } catch (error) {
    console.error('Failed to fetch user bookings:', error);
    return res.status(500).json({ message: 'Failed to fetch your bookings' });
  }
}