import booking from "./schemas/bookings.js";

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
  return booking.find({'passengers.email': email}).lean();
}

export async function updateBookingById(id, changes, user, currentDay) {
  const filter = { id, selectedDay: currentDay };

  if (user.role !== 'admin') {
    filter.passengers = { $elemMatch: { email: user.email } };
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
    filter['passengers.email'] = user.email;
  }

  return booking.findOneAndDelete(filter);
}
