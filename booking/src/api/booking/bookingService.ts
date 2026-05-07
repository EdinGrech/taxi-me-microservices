import { StatusCodes } from "http-status-codes";
import { BookingModel, DiscountTrackerModel } from "@/api/booking/bookingModel";
import { ServiceResponse } from "@/common/models/serviceResponse";
import { natsClient } from "@/common/utils/natsClient";
import { logger } from "@/server";
import { env } from "@/common/utils/envConfig";

export class BookingService {
  async createBooking(userId: string, data: any) {
    try {
      const calcUrl = env.FAIR_CALCULATOR_URL;
      let finalPrice = 15.00;

      try {
        const response = await fetch(`${calcUrl}/estimate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": userId
          },
          body: JSON.stringify({
            startLocation: data.startLocation,
            endLocation: data.endLocation,
            dateTime: data.dateTime,
            passengers: Number(data.passengers),
            cabType: data.cabType
          })
        });

        const calcBody = await response.json();
        if (calcBody.success && calcBody.responseObject) {
          finalPrice = calcBody.responseObject.estimatedPrice;
          logger.info(`Locked secure price of €${finalPrice} for user ${userId}`);
        } else {
          logger.warn(`Fair calculation failed; fallback to default: ${calcBody.message}`);
        }
      } catch (err) {
        logger.error(`Failed to connect to Fair-Calculator service: ${(err as Error).message}`);
      }

      const booking = await BookingModel.create({ 
        ...data, 
        userId, 
        price: finalPrice 
      });

      // ---------------------------------------------------------
      // TASK 5: Check for Discount (Triggered after 3 bookings)
      // ---------------------------------------------------------
      const bookingCount = await BookingModel.countDocuments({ userId, status: "current" });
      
      if (bookingCount === 3) {
        const tracker = await DiscountTrackerModel.findOneAndUpdate(
          { userId },
          { $setOnInsert: { userId, discountUnlocked: true } },
          { upsert: true, new: true }
        );

        if (tracker && tracker.discountUnlocked) {
          natsClient.publish("user.notification", {
            userId,
            message: "🎉 Congratulations! You have completed 3 bookings. A discount is now available for your next ride!",
          });
          logger.info(`Task 5: Discount unlocked for user ${userId}`);
        }

        natsClient.publish("discount.unlocked", { userId });
      }

      // ---------------------------------------------------------
      // TASK 6: Ride Ready Notification (Triggered after 3 minutes)
      // ---------------------------------------------------------
      setTimeout(() => {
        natsClient.publish("user.notification", {
          userId,
          message: `🚕 Your ${data.cabType} cab is ready to pick you up at ${data.startLocation}!`,
        });
        logger.info(`Task 6: Ride ready notification sent for booking ${booking._id}`);
      }, 3 * 60 * 1000);

      return ServiceResponse.success("Booking created successfully", booking, StatusCodes.CREATED);
    } catch (error) {
      logger.error(`Error creating booking: ${(error as Error).message}`);
      return ServiceResponse.failure("Failed to create booking", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getBookingById(bookingId: string) {
    try {
      const booking = await BookingModel.findById(bookingId);
      if (!booking) {
        return ServiceResponse.failure("Booking not found", null, StatusCodes.NOT_FOUND);
      }
      return ServiceResponse.success("Booking retrieved successfully", booking);
    } catch (error) {
      return ServiceResponse.failure("Error fetching booking", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async updateBookingStatus(userId: string, bookingId: string, status: "current" | "past") {
    try {
      const booking = await BookingModel.findOneAndUpdate(
        { _id: bookingId, userId },
        { status },
        { new: true }
      );
      if (!booking) {
        return ServiceResponse.failure("Booking not found", null, StatusCodes.NOT_FOUND);
      }
      return ServiceResponse.success("Booking status updated successfully", booking);
    } catch (error) {
      return ServiceResponse.failure("Failed to update status", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getCurrentBookings(userId: string) {
    try {
      const bookings = await BookingModel.find({ userId, status: "current" }).sort({ dateTime: 1 });
      return ServiceResponse.success("Current bookings fetched", bookings);
    } catch (error) {
      return ServiceResponse.failure("Failed to fetch current bookings", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getPastBookings(userId: string) {
    try {
      const bookings = await BookingModel.find({ userId, status: "past" }).sort({ dateTime: -1 });
      return ServiceResponse.success("Past bookings fetched", bookings);
    } catch (error) {
      return ServiceResponse.failure("Failed to fetch past bookings", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }
}

export const bookingService = new BookingService();