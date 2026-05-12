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

const discountSchema = new Schema({
  userId: { type: String, required: true, unique: true },
  hasDiscount: { type: Boolean, default: false },
});

export const FairDiscountModel = mongoose.model("FairDiscount", discountSchema);