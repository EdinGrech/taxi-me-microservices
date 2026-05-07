import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import mongoose, { Schema } from "mongoose";
import { z } from "zod";

extendZodWithOpenApi(z);

// --- Zod Schemas ---
export const CreateBookingSchema = z.object({
  body: z.object({
    startLocation: z.string().min(2),
    endLocation: z.string().min(2),
    dateTime: z.string().datetime(),
    passengers: z.number().int().min(1).max(8),
    cabType: z.enum(["Economic", "Premium", "Executive"]),
  }),
});

export const BookingResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  startLocation: z.string(),
  endLocation: z.string(),
  dateTime: z.string().datetime(),
  passengers: z.number(),
  cabType: z.string(),
  status: z.enum(["current", "past"]),
  price: z.number(), // Securely locked-in price field
});

// --- Mongoose Models ---
const bookingSchema = new Schema({
  userId: { type: String, required: true },
  startLocation: { type: String, required: true },
  endLocation: { type: String, required: true },
  dateTime: { type: Date, required: true },
  passengers: { type: Number, required: true },
  cabType: { type: String, enum: ["Economic", "Premium", "Executive"], required: true },
  status: { type: String, enum: ["current", "past"], default: "current" },
  price: { type: Number, required: true }, // Locked price stored on the booking record
}, { timestamps: true });

export const BookingModel = mongoose.model("Booking", bookingSchema);

// To track Task 5 (Discount after 3 bookings)
const discountTrackerSchema = new Schema({
  userId: { type: String, required: true, unique: true },
  discountUnlocked: { type: Boolean, default: false },
});

export const DiscountTrackerModel = mongoose.model("DiscountTracker", discountTrackerSchema);