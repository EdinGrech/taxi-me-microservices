import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Router, type Request, type Response } from "express";
import { z } from "zod";
import { bookingService } from "./bookingService";
import { validateRequest } from "@/common/utils/httpHandlers";
import { requireAuth, type AuthRequest } from "@/common/middleware/requireAuth";
import { createApiResponse } from "@/api-docs/openAPIResponseBuilders";
import { BookingResponseSchema, CreateBookingSchema } from "./bookingModel";

export const bookingRegistry = new OpenAPIRegistry();
export const bookingRouter: Router = express.Router();

bookingRegistry.register("Booking", BookingResponseSchema);

// POST / 
bookingRegistry.registerPath({
  method: "post", path: "/", tags: ["Booking"],
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: CreateBookingSchema.shape.body } } } },
  responses: createApiResponse(BookingResponseSchema, "Success", 201),
});
bookingRouter.post("/", requireAuth, validateRequest(CreateBookingSchema), async (req: AuthRequest, res: Response) => {
  const result = await bookingService.createBooking(req.user!.userId, req.body);
  res.status(result.statusCode).send(result);
});

// GET /current
bookingRegistry.registerPath({
  method: "get", path: "/current", tags: ["Booking"],
  security: [{ bearerAuth: [] }],
  responses: createApiResponse(z.array(BookingResponseSchema), "Success", 200),
});
bookingRouter.get("/current", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await bookingService.getCurrentBookings(req.user!.userId);
  res.status(result.statusCode).send(result);
});

// GET /past
bookingRegistry.registerPath({
  method: "get", path: "/past", tags: ["Booking"],
  security:[{ bearerAuth: [] }],
  responses: createApiResponse(z.array(BookingResponseSchema), "Success", 200),
});
bookingRouter.get("/past", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await bookingService.getPastBookings(req.user!.userId);
  res.status(result.statusCode).send(result);
});

// PATCH /:id/status (Durable transition to complete/cancel status)
bookingRouter.patch("/:id/status", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await bookingService.updateBookingStatus(req.user!.userId, req.params.id as string, req.body.status);
  res.status(result.statusCode).send(result);
});

// GET /:id (Backend-to-Backend lookup)
bookingRouter.get("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await bookingService.getBookingById(req.params.id as string);
  res.status(result.statusCode).send(result);
});