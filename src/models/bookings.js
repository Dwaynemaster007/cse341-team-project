import booking from "./schemas/bookings.js";

export function passengerEmailPattern(email) {
  // Match legacy bookings saved before passenger emails were normalized.
  const escaped = email.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^\\s*${escaped}\\s*$`, 'i');
}

export async function getBookingById(id) {
  return booking.findOne({ id }).lean();
}

export async function getAllBookings() {
  return booking.find({}).lean();
}

export async function createBooking(data) {
  return booking.create(data);
}

export async function getBookingsByPassengerEmail(email) {
  return booking.find({
    'passengers.email': passengerEmailPattern(email)
  }).lean();
}

export async function updateBookingById(id, changes, user, currentDay) {
  const filter = { id, selectedDay: currentDay };

  if (user.role !== 'admin') {
    filter['passengers.email'] = passengerEmailPattern(user.email);
  }

  return booking.findOneAndUpdate(
    filter,
    { $set: changes },
    { returnDocument: 'after', runValidators: true }
  );
}

export async function deleteBookingById(id, user) {
  const filter = { id };

  if (user.role !== 'admin') {
    filter['passengers.email'] = passengerEmailPattern(user.email);
  }

  return booking.findOneAndDelete(filter);
}


// Default sort: createdAt, newest first. `_id` is a tiebreaker so bookings
// with identical timestamps never shuffle or repeat between pages.
const BOOKING_SORT = { createdAt: -1, _id: -1 };

export async function getBookingsPage({ filter = {}, page, limit }) {
  // The same filter drives the count and the page query, so the totals
  // always describe exactly what is being paged through.
  const [totalItems, data] = await Promise.all([
    booking.countDocuments(filter),
    booking
      .find(filter)
      .sort(BOOKING_SORT)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
  ]);

  return { data, totalItems };
}
