import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Router, type Response } from "express";
import { z } from "zod";
import { validateRequest } from "@/common/utils/httpHandlers";
import { requireAuth, type AuthRequest } from "@/common/middleware/requireAuth";
import { createApiResponse } from "@/api-docs/openAPIResponseBuilders";
import { EstimateFareSchema } from "./fareModel";
import { fareService } from "./fareService";

export const fareRegistry = new OpenAPIRegistry();
export const fareRouter: Router = express.Router();

fareRegistry.registerPath({
  method: "post",
  path: "/estimate",
  tags: ["Fare Calculator"],
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: EstimateFareSchema.shape.body } } } },
  responses: createApiResponse(z.object({ estimatedPrice: z.number() }), "Success", 200),
});

fareRouter.post("/estimate", requireAuth, validateRequest(EstimateFareSchema), async (req: AuthRequest, res: Response) => {
  const result = await fareService.estimateFare(req.user!.userId, req.body);
  res.status(result.statusCode).send(result);
});