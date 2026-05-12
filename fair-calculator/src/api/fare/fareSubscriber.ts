import { natsClient, jc } from "@/common/utils/natsClient";
import { FairDiscountModel } from "./fareModel";
import { logger } from "@/server";

export const startFareSubscriber = async () => {
  try {
    const sub = natsClient.connection.subscribe("discount.unlocked");
    logger.info("Subscribed to NATS: discount.unlocked (Fair-Calculator)");

    (async () => {
      for await (const msg of sub) {
        try {
          const data = jc.decode(msg.data) as { userId: string };
          await FairDiscountModel.findOneAndUpdate(
            { userId: data.userId },
            { hasDiscount: true },
            { upsert: true }
          );
          logger.info(`Discount logged in Fair Calculator for user ${data.userId}`);
        } catch (err) {
          logger.error(`Discount parsing error in Fair-Calculator: ${(err as Error).message}`);
        }
      }
    })();

    const consumeSub = natsClient.connection.subscribe("discount.consumed");
    (async () => {
      for await (const msg of consumeSub) {
        try {
          const data = jc.decode(msg.data) as { userId: string };
          await FairDiscountModel.findOneAndUpdate(
            { userId: data.userId },
            { hasDiscount: false }
          );
          logger.info(`Discount consumed in Fair Calculator for user ${data.userId}`);
        } catch (err) {
          logger.error(`Failed to record discount consume event: ${(err as Error).message}`);
        }
      }
    })();
  } catch (error) {
    logger.error(`NATS Subscription connection failed: ${(error as Error).message}`);
  }
};