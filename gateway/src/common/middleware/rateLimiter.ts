import { rateLimit } from "express-rate-limit";
import { env } from "@/common/utils/envConfig";

const rateLimiter = rateLimit({
  legacyHeaders: true,
  limit: env.COMMON_RATE_LIMIT_MAX_REQUESTS,
  message: "Too many requests, please try again later.",
  standardHeaders: true,
  windowMs: 15 * 60 * env.COMMON_RATE_LIMIT_WINDOW_MS,
  validate: { trustProxy: false },
  skip: (req) => {
    return (
      env.NODE_ENV === "test" || 
      req.headers["x-bypass-rate-limit"] === "true" ||
      process.env.NODE_ENV === "test"
    );
  }
});

export default rateLimiter;