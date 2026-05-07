import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import mongoose, { Schema } from "mongoose";
import { z } from "zod";

extendZodWithOpenApi(z);

export const LocationRequestSchema = z.object({
  body: z.object({
    name: z.string().min(2).openapi({ example: "Home" }),
    address: z.string().min(5).openapi({ example: "Valletta, Malta" }),
  }),
});

export const LocationResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  address: z.string(),
});

// Database Model
const locationSchema = new Schema({
  userId: { type: String, required: true },
  name: { type: String, required: true },
  address: { type: String, required: true },
}, { timestamps: true });

export const LocationModel = mongoose.model("Location", locationSchema);