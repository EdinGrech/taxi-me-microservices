import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import jwt from "jsonwebtoken";
import { env } from "@/common/utils/envConfig";

// Endpoints that don't require a token
const PUBLIC_ROUTES =[
  "/api/customer/login",
  "/api/customer/register",
  "/health-check"
];

export const gatewayAuth = (req: Request, res: Response, next: NextFunction) => {
  // 1. Allow public routes to pass through immediately
  if (PUBLIC_ROUTES.some((route) => req.path.startsWith(route))) {
    return next();
  }

  // 2. Check for Token on protected routes
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(StatusCodes.UNAUTHORIZED).json({
      success: false,
      message: "Gateway: Unauthorized - No token provided",
      statusCode: StatusCodes.UNAUTHORIZED
    });
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    // 3. Verify Token
    const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: string };
    
    // 4. Inject the userId into the headers for the microservices to use!
    req.headers["x-user-id"] = decoded.userId;
    
    next();
  } catch (error) {
    res.status(StatusCodes.UNAUTHORIZED).json({
      success: false,
      message: "Gateway: Unauthorized - Invalid or expired token",
      statusCode: StatusCodes.UNAUTHORIZED
    });
  }
};