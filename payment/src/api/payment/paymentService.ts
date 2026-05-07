import { StatusCodes } from "http-status-codes";
import { PaymentModel, PaymentDiscountModel } from "./paymentModel";
import { ServiceResponse } from "@/common/models/serviceResponse";
import { logger } from "@/server";
import { env } from "@/common/utils/envConfig";

export class PaymentService {
  
  private async retrieveAmountFromLockedBooking(userId: string, bookingId: string): Promise<number> {
    try {
      const bookingUrl = env.BOOKING_URL;
      
      const response = await fetch(`${bookingUrl}/${bookingId}`, {
        headers: {
          "x-user-id": userId
        }
      });

      const resBody = await response.json();
      if (resBody.success && resBody.responseObject) {
        return resBody.responseObject.price;
      }
      throw new Error(resBody.message || "Could not retrieve booking details.");
    } catch (error) {
      logger.error(`Error resolving locked booking amount: ${(error as Error).message}`);
      throw error;
    }
  }

  async processPayment(userId: string, data: any) {
    try {
      const finalAmount = await this.retrieveAmountFromLockedBooking(userId, data.bookingId);

      const payment = await PaymentModel.create({
        userId,
        bookingId: data.bookingId,
        cabType: data.cabType,
        amount: finalAmount,
        status: "completed"
      });

      await PaymentDiscountModel.findOneAndUpdate({ userId }, { hasDiscount: false });

      const { natsClient } = await import("@/common/utils/natsClient");
      natsClient.publish("discount.consumed", { userId });

      return ServiceResponse.success("Payment processed successfully", payment, StatusCodes.CREATED);
    } catch (error) {
      logger.error(`Payment processing error: ${(error as Error).message}`);
      return ServiceResponse.failure("Failed to process payment", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getPaymentHistory(userId: string) {
    try {
      const payments = await PaymentModel.find({ userId }).sort({ createdAt: -1 });
      return ServiceResponse.success("Payment history fetched", payments);
    } catch (error) {
      return ServiceResponse.failure("Error fetching history", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }
}

export const paymentService = new PaymentService();