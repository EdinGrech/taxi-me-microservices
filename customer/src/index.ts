import { env } from "@/common/utils/envConfig";
import { connectDB } from "@/common/utils/db";
import { natsClient } from "@/common/utils/natsClient";
import { app, logger } from "@/server";
import { startNotificationSubscriber } from "@/api/user/notificationSubscriber";

const startServer = async () => {
  try {
    // 1. Connect to MongoDB
    await connectDB();

    // 2. Connect to NATS
    await natsClient.connect();

    // 3. Start NATS Event Subscribers (non-blocking)
    await startNotificationSubscriber();

    const server = app.listen(env.PORT, () => {
      const { NODE_ENV, HOST, PORT } = env;
      logger.info(
        `Customer Service (${NODE_ENV}) running on http://${HOST}:${PORT}`,
      );
    });

    const onCloseSignal = () => {
      logger.info("sigint received, shutting down");
      server.close(() => {
        logger.info("server closed");
        process.exit();
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };

    process.on("SIGINT", onCloseSignal);
    process.on("SIGTERM", onCloseSignal);
  } catch (error) {
    logger.error(`Failed to start server: ${error}`);
    process.exit(1);
  }
};

startServer();