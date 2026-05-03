import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";
import { UserModel, NotificationModel } from "@/api/user/userModel";
import { ServiceResponse } from "@/common/models/serviceResponse";
import { env } from "@/common/utils/envConfig";
import { logger } from "@/server";

export class UserService {
  async register(data: any) {
    try {
      const existingUser = await UserModel.findOne({ email: data.email });
      if (existingUser) {
        return ServiceResponse.failure("Email already in use", null, StatusCodes.CONFLICT);
      }

      const hashedPassword = await bcrypt.hash(data.password, 10);
      const user = await UserModel.create({
        ...data,
        password: hashedPassword,
      });

      const token = jwt.sign({ userId: user._id }, env.JWT_SECRET, { expiresIn: "7d" });

      return ServiceResponse.success("User registered successfully", {
        user: { id: user._id, firstName: user.firstName, surname: user.surname, email: user.email },
        token,
      }, StatusCodes.CREATED);
    } catch (error) {
      logger.error(`Registration error: ${(error as Error).message}`);
      return ServiceResponse.failure("Registration failed", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async login(data: any) {
    try {
      const user = await UserModel.findOne({ email: data.email });
      if (!user) {
        return ServiceResponse.failure("Invalid credentials", null, StatusCodes.UNAUTHORIZED);
      }

      const isMatch = await bcrypt.compare(data.password, user.password);
      if (!isMatch) {
        return ServiceResponse.failure("Invalid credentials", null, StatusCodes.UNAUTHORIZED);
      }

      const token = jwt.sign({ userId: user._id }, env.JWT_SECRET, { expiresIn: "7d" });

      return ServiceResponse.success("Login successful", {
        user: { id: user._id, firstName: user.firstName, surname: user.surname, email: user.email },
        token,
      });
    } catch (error) {
      logger.error(`Login error: ${(error as Error).message}`);
      return ServiceResponse.failure("Login failed", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getProfile(userId: string) {
    try {
      const user = await UserModel.findById(userId);
      if (!user) return ServiceResponse.failure("User not found", null, StatusCodes.NOT_FOUND);
      
      return ServiceResponse.success("Profile fetched", {
        id: user._id, firstName: user.firstName, surname: user.surname, email: user.email
      });
    } catch (error) {
      return ServiceResponse.failure("Error fetching profile", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async getInbox(userId: string) {
    try {
      const notifications = await NotificationModel.find({ userId }).sort({ createdAt: -1 });
      const mapped = notifications.map(n => ({
        id: n._id, message: n.message, read: n.read, createdAt: n.createdAt
      }));
      return ServiceResponse.success("Inbox fetched", mapped);
    } catch (error) {
      return ServiceResponse.failure("Error fetching inbox", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async deleteNotification(userId: string, notificationId: string) {
    try {
      const result = await NotificationModel.findOneAndDelete({ _id: notificationId, userId });
      if (!result) return ServiceResponse.failure("Notification not found", null, StatusCodes.NOT_FOUND);
      return ServiceResponse.success("Notification cleared", null);
    } catch (error) {
      return ServiceResponse.failure("Error clearing notification", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  async markAsRead(userId: string, notificationId: string) {
    try {
      const result = await NotificationModel.findOneAndUpdate(
        { _id: notificationId, userId },
        { read: true },
        { new: true }
      );
      if (!result) return ServiceResponse.failure("Notification not found", null, StatusCodes.NOT_FOUND);
      return ServiceResponse.success("Notification marked as read", result);
    } catch (error) {
      return ServiceResponse.failure("Error marking notification as read", null, StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }
}

export const userService = new UserService();