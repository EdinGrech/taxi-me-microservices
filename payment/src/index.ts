import { env } from "@/common/utils/envConfig";
import { natsClient } from "@/common/utils/natsClient";
import { app, logger } from "@/server";
import { connectDB } from "./common/utils/db";
import { startPaymentSubscriber } from "./api/payment/paymentSubscriber";

const startServer = async () => {
  try {
    await connectDB();
    await natsClient.connect();
    await startPaymentSubscriber();

    const server = app.listen(env.PORT, () => {
      const { NODE_ENV, HOST, PORT } = env;
      logger.info(`Payment Service (${NODE_ENV}) running on port http://${HOST}:${PORT}`);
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
