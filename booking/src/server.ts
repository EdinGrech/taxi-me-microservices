import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pino } from "pino";
import { openAPIRouter } from "@/api-docs/openAPIRouter";
import errorHandler from "@/common/middleware/errorHandler";
import requestLogger from "@/common/middleware/requestLogger";
import { env } from "@/common/utils/envConfig";
import { bookingRouter } from "./api/booking/bookingRouter";

const logger = pino({ name: "server start" });
const app: Express = express();

app.set("trust proxy", true);

// 1. JSON parsing MUST come first
app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// 2. Then CORS/Security
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(helmet());

// 3. Then Logging
app.use(requestLogger);

// 4. Then Routes
app.use("/", bookingRouter);

// Swagger UI
app.use(openAPIRouter);

// Error handlers
app.use(errorHandler());

export { app, logger };
