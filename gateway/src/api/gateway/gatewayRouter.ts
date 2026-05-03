import express, { type Router } from "express";
import { createProxyMiddleware, type Options } from "http-proxy-middleware";
import { env } from "@/common/utils/envConfig";

export const gatewayRouter: Router = express.Router();

const createProxyConfig = (target: string): Options => ({
  target,
  changeOrigin: true,
  xfwd: true,
  pathRewrite: (path, req) => {
    const prefix = path.split('/')[2]; 
    return path.replace(`/api/${prefix}`, '');
  },
});

// Route mappings
gatewayRouter.use("/api/customer", createProxyMiddleware(createProxyConfig(env.CUSTOMER_URL)));
gatewayRouter.use("/api/booking", createProxyMiddleware(createProxyConfig(env.BOOKING_URL)));
gatewayRouter.use("/api/payment", createProxyMiddleware(createProxyConfig(env.PAYMENT_URL)));
gatewayRouter.use("/api/location", createProxyMiddleware(createProxyConfig(env.LOCATION_URL)));
gatewayRouter.use("/api/fair-calculator", createProxyMiddleware(createProxyConfig(env.FAIR_CALCULATOR_URL)));