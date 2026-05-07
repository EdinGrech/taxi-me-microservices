import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import mongoose, { Schema } from "mongoose";
import { z } from "zod";

extendZodWithOpenApi(z);

export const EstimateFareSchema = z.object({
  body: z.object({
    startLocation: z.string().min(2),
    endLocation: z.string().min(2),
    dateTime: z.string().datetime(),
    passengers: z.number().int().min(1).max(8),
    cabType: z.enum(["Economic", "Premium", "Executive"]),
  }),
});

export const ProcessPaymentSchema = z.object({
  body: z.object({
    bookingId: z.string(),
    startLocation: z.string(),
    endLocation: z.string(),
    dateTime: z.string().datetime(),
    passengers: z.number().int().min(1).max(8),
    cabType: z.enum(["Economic", "Premium", "Executive"]),
  }),
});

export const PaymentResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  bookingId: z.string(),
  amount: z.number(),
  cabType: z.string(),
  status: z.string(),
  createdAt: z.date(),
});

// Database Models
const paymentSchema = new Schema({
  userId: { type: String, required: true },
  bookingId: { type: String, required: true },
  amount: { type: Number, required: true },
  cabType: { type: String, required: true },
  status: { type: String, default: "completed" },
}, { timestamps: true });

export const PaymentModel = mongoose.model("Payment", paymentSchema);

// Tracks if a user has a discount available (Listens to NATS event)
const paymentDiscountSchema = new Schema({
  userId: { type: String, required: true, unique: true },
  hasDiscount: { type: Boolean, default: false },
});

export const PaymentDiscountModel = mongoose.model("PaymentDiscount", paymentDiscountSchema);