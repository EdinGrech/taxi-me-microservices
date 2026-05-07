import { env } from "@/common/utils/envConfig";
import { natsClient } from "@/common/utils/natsClient";
import { app, logger } from "@/server";
import { connectDB } from "./common/utils/db";

const startServer = async () => {
  try {
    await connectDB();
    await natsClient.connect();

    const server = app.listen(env.PORT, () => {
      logger.info(`Location Service running on port http://${env.HOST}:${env.PORT}`);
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

// Execute the start function
startServer();
