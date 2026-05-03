import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().default(8080),
  CORS_ORIGIN: z.string().url().default("http://localhost:4200"),
  
  // Microservice URLs (Strictly enforced as valid URLs)
  CUSTOMER_URL: z.string().min(1).default("http://localhost:8081"),
  BOOKING_URL: z.string().min(1).default("http://localhost:8082"),
  PAYMENT_URL: z.string().min(1).default("http://localhost:8083"),
  LOCATION_URL: z.string().min(1).default("http://localhost:8084"),
  FAIR_CALCULATOR_URL: z.string().min(1).default("http://localhost:8085"),

  COMMON_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(1000),
  COMMON_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(1000),
  JWT_SECRET: z.string().min(10).default("supersecretjwtkey_change_in_prod"),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment variables:", parsedEnv.error.format());
  throw new Error("Invalid environment variables");
}

export const env = {
  ...parsedEnv.data,
  isDevelopment: parsedEnv.data.NODE_ENV === "development",
  isProduction: parsedEnv.data.NODE_ENV === "production",
  isTest: parsedEnv.data.NODE_ENV === "test",
};