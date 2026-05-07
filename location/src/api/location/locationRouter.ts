import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { Router, Response } from "express";
import { locationService } from "./locationService";
import { validateRequest } from "@/common/utils/httpHandlers";
import { LocationRequestSchema, LocationResponseSchema } from "./locationModel";
import { AuthRequest, requireAuth } from "@/common/middleware/requireAuth";

export const locationRegistry = new OpenAPIRegistry();
export const locationRouter: Router = express.Router();

locationRegistry.register("Location", LocationResponseSchema);

// GET /
locationRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await locationService.getLocations(req.user!.userId);
  res.status(result.statusCode).send(result);
});

// POST /
locationRouter.post("/", requireAuth, validateRequest(LocationRequestSchema), async (req: AuthRequest, res: Response) => {
  const result = await locationService.addLocation(req.user!.userId, req.body);
  res.status(result.statusCode).send(result);
});

// PUT /:id
locationRouter.put("/:id", requireAuth, validateRequest(LocationRequestSchema), async (req: AuthRequest, res: Response) => {
  const result = await locationService.updateLocation(req.user!.userId, req.params.id as string, req.body);
  res.status(result.statusCode).send(result);
});

// DELETE /:id
locationRouter.delete("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await locationService.removeLocation(req.user!.userId, req.params.id as string);
  res.status(result.statusCode).send(result);
});

// GET /:id/weather
locationRouter.get("/:id/weather", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await locationService.getWeather(req.user!.userId, req.params.id as string);
  res.status(result.statusCode).send(result);
});