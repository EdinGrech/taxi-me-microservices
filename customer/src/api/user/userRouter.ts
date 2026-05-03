import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import express, { type Router, type Request, type Response } from "express";
import { z } from "zod";
import { userService } from "./userService";
import { validateRequest } from "@/common/utils/httpHandlers";
import { requireAuth, type AuthRequest } from "@/common/middleware/requireAuth";
import { createApiResponse } from "@/api-docs/openAPIResponseBuilders";
import { AuthResponseSchema, LoginRequestSchema, NotificationSchema, RegisterRequestSchema, UserResponseSchema } from "./userModel";

export const userRegistry = new OpenAPIRegistry();
export const userRouter: Router = express.Router();

// --- OpenAPI Definitions ---
userRegistry.register("User", UserResponseSchema);
userRegistry.register("Auth", AuthResponseSchema);
userRegistry.register("Notification", NotificationSchema);

// --- Routes ---

// POST /register
userRegistry.registerPath({
  method: "post", path: "/register", tags: ["Auth"],
  request: { body: { content: { "application/json": { schema: RegisterRequestSchema.shape.body } } } },
  responses: createApiResponse(AuthResponseSchema, "Success", 201),
});
userRouter.post("/register", validateRequest(RegisterRequestSchema), async (req: Request, res: Response) => {
  const result = await userService.register(req.body);
  res.status(result.statusCode).send(result);
});

// POST /login
userRegistry.registerPath({
  method: "post", path: "/login", tags:["Auth"],
  request: { body: { content: { "application/json": { schema: LoginRequestSchema.shape.body } } } },
  responses: createApiResponse(AuthResponseSchema, "Success", 200),
});
userRouter.post("/login", validateRequest(LoginRequestSchema), async (req: Request, res: Response) => {
  const result = await userService.login(req.body);
  res.status(result.statusCode).send(result);
});

// GET /profile (Protected)
userRegistry.registerPath({
  method: "get", path: "/profile", tags: ["User"],
  security: [{ bearerAuth: [] }],
  responses: createApiResponse(UserResponseSchema, "Success", 200),
});
userRouter.get("/profile", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await userService.getProfile(req.user!.userId);
  res.status(result.statusCode).send(result);
});

// GET /inbox (Protected)
userRegistry.registerPath({
  method: "get", path: "/inbox", tags: ["User"],
  security: [{ bearerAuth: [] }],
  responses: createApiResponse(z.array(NotificationSchema), "Success", 200),
});
userRouter.get("/inbox", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await userService.getInbox(req.user!.userId);
  res.status(result.statusCode).send(result);
});

// DELETE /inbox/:id (Protected)
userRegistry.registerPath({
  method: "delete", path: "/inbox/{id}", tags: ["User"],
  security: [{ bearerAuth: [] }],
  responses: createApiResponse(z.null(), "Success", 200),
});
userRouter.delete("/inbox/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await userService.deleteNotification(req.user!.userId, req.params.id as string);
  res.status(result.statusCode).send(result);
});

// PATCH /inbox/:id/read (Protected)
userRegistry.registerPath({
  method: "patch", path: "/inbox/{id}/read", tags: ["User"],
  security: [{ bearerAuth: [] }],
  responses: createApiResponse(NotificationSchema, "Success", 200),
});
userRouter.patch("/inbox/:id/read", requireAuth, async (req: AuthRequest, res: Response) => {
  const result = await userService.markAsRead(req.user!.userId, req.params.id as string);
  res.status(result.statusCode).send(result);
});