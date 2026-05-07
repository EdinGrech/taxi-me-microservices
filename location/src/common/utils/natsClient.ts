import { connect, JSONCodec, type NatsConnection } from "nats";
import { logger } from "@/server";
import { env } from "./envConfig";

export const jc = JSONCodec();

class NatsClient {
  private nc?: NatsConnection;

  async connect() {
    try {
      this.nc = await connect({ servers: env.NATS_URL });
      logger.info("Connected to NATS");
    } catch (error) {
      logger.error(`NATS Connection Error: ${error}`);
    }
  }

  get connection() {
    if (!this.nc) throw new Error("NATS not connected");
    return this.nc;
  }

  publish<T>(subject: string, data: T) {
    this.connection.publish(subject, jc.encode(data));
  }
}

export const natsClient = new NatsClient();
