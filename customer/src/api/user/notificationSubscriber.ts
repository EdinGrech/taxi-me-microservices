import { natsClient, jc } from "@/common/utils/natsClient";
import { NotificationModel } from "@/api/user/userModel";
import { logger } from "@/server";

export const startNotificationSubscriber = async () => {
  try {
    const sub = natsClient.connection.subscribe("user.notification");
    logger.info("Subscribed to NATS subject: user.notification");

    // Process messages in the background so we don't block server startup
    (async () => {
      for await (const msg of sub) {
        try {
          const data = jc.decode(msg.data) as { userId: string; message: string };
          
          await NotificationModel.create({
            userId: data.userId,
            message: data.message,
          });
          
          logger.info(`Notification saved for user ${data.userId}: ${data.message}`);
        } catch (err) {
          logger.error(`Failed to process NATS message: ${(err as Error).message}`);
        }
      }
    })();
  } catch (error) {
    logger.error(`NATS Subscription error: ${(error as Error).message}`);
  }
};