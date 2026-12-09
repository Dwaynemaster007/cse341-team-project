
import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
    },
    createdAt: {
      type: String,
      required: true,
      trim: true,
    },
    scheduleId: {
      type: String,
      required: true,
      trim: true,
    },
    tripId: {
      type: String,
      required: true,
      trim: true,
    },
    ticketClass: {
      type: String,
      required: true,
      trim: true,
    },
    selectedDay: {
      type: String,
      required: true,
      trim: true,
    },
    passengers: [{
        firstName: {
        type: String,
        required: true,
        trim: true,
        },
        lastName: {
        type: String,
        required: true,
        trim: true,
        },
        email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        },
        phone: {
        type: String,
        required: true,
        trim: true,
        },
    }],
  }
);

const booking = mongoose.model("Booking", bookingSchema);

export default booking;
