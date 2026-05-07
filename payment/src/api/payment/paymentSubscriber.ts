import { natsClient, jc } from "@/common/utils/natsClient";
import { PaymentDiscountModel } from "./paymentModel";
import { logger } from "@/server";

export const startPaymentSubscriber = async () => {
  try {
    const sub = natsClient.connection.subscribe("discount.unlocked");
    logger.info("Subscribed to NATS subject: discount.unlocked");

    // Process messages in the background so we don't block server startup
    (async () => {
      for await (const msg of sub) {
        try {
          const data = jc.decode(msg.data) as { userId: string };
          
          await PaymentDiscountModel.findOneAndUpdate(
            { userId: data.userId },
            { hasDiscount: true },
            { upsert: true }
          );
          
          logger.info(`Discount recorded in Payment Service for user ${data.userId}`);
        } catch (err) {
          logger.error(`Failed to process discount event: ${(err as Error).message}`);
        }
      }
    })();
  } catch (error) {
    logger.error(`NATS Subscription error: ${(error as Error).message}`);
  }
};