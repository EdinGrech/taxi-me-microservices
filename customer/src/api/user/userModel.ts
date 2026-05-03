import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import mongoose, { InferSchemaType, Schema } from "mongoose";
import { z } from "zod";

extendZodWithOpenApi(z);
export interface User {
  id: number;
  name: string;
  email: string;
  age: number;
  createdAt: Date;
  updatedAt: Date;
}
// -----------------------------
// 1. Zod Schemas (API Boundary)
// -----------------------------
export const RegisterRequestSchema = z.object({
  body: z.object({
    firstName: z.string().min(2),
    surname: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(6),
  }),
});

export const LoginRequestSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(6),
  }),
});

export const UserResponseSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  surname: z.string(),
  email: z.string(),
});

export const AuthResponseSchema = z.object({
  user: UserResponseSchema,
  token: z.string(),
});

export const NotificationSchema = z.object({
  id: z.string(),
  message: z.string(),
  read: z.boolean(),
  createdAt: z.date(),
});

// -----------------------------
// 2. Mongoose Models (Database)
// -----------------------------
const userSchema = new Schema({
  firstName: { type: String, required: true },
  surname: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
}, { timestamps: true });

export const UserModel = mongoose.model("User", userSchema);

const notificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  message: { type: String, required: true },
  read: { type: Boolean, default: false },
}, { timestamps: true });

export const NotificationModel = mongoose.model("Notification", notificationSchema);