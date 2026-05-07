import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Router, type Response } from "express";
import { z } from "zod";
import { paymentService } from "./paymentService";
import { validateRequest } from "@/common/utils/httpHandlers";
import { requireAuth, type AuthRequest } from "@/common/middleware/requireAuth";
import { createApiResponse } from "@/api-docs/openAPIResponseBuilders";
import { ProcessPaymentSchema, PaymentResponseSchema } from "./paymentModel";

export const paymentRegistry = new OpenAPIRegistry();
export const paymentRouter: Router = express.Router();

paymentRegistry.register("Payment", PaymentResponseSchema);

// POST /pay
paymentRegistry.registerPath({
  method: "post", path: "/pay", tags: ["Payment"],
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: ProcessPaymentSchema.shape.body } } } },
  responses: createApiResponse(PaymentResponseSchema, "Success", 201),
});
paymentRouter.post("/pay", requireAuth, validateRequest(ProcessPaymentSchema), async (req: AuthRequest, res: Response) => {
  const result = await paymentService.processPayment(req.user!.userId, req.body);
  res.status(result.statusCode).send(result);
});

// GET /history
paymentRegistry.registerPath({
  method: "get", path: "/history", tags: ["Payment"],
  security: [{ bearerAuth: [] }],
  responses: createApiResponse(z.array(PaymentResponseSchema), "Success", 200),
});
paymentRouter.get("/history", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await paymentService.getPaymentHistory(req.user!.userId);
  res.status(result.statusCode).send(result);
});