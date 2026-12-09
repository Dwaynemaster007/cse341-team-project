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
  const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const emailPattern = new RegExp(`^${escapedEmail}$`, 'i');

  return booking.find({
    'passengers.email': emailPattern
  }).lean();
}
  return booking.find({ 'passengers.email': passengerEmailPattern(email) }).lean();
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
