import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { ServiceResponse } from "@/common/models/serviceResponse";

export interface AuthRequest extends Request {
  user?: { userId: string };
}

export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const userId = req.headers["x-user-id"] as string;

  if (!userId) {
    const response = ServiceResponse.failure("Unauthorized: Gateway missing user ID", null, StatusCodes.UNAUTHORIZED);
    res.status(response.statusCode).send(response);
    return;
  }

  req.user = { userId };
  next();
};