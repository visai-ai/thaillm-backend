// publisher.ts
import logger from "@/config/logger";
import amqp, { ChannelModel, ConfirmChannel } from "amqplib";

export class RabbitPublisher {
  private channelModel: ChannelModel | null = null;
  private channel: ConfirmChannel | null = null;
  private queue!: string;

  constructor(private readonly url: string, queue: string) {
    this.queue = queue;
  }

  // Connect and set up queue
  async connect(): Promise<void> {
    try {
      logger.info("Connecting to RabbitMQ...");
      this.channelModel = await amqp.connect(this.url);
      this.channel =
        (await this.channelModel.createConfirmChannel()) as ConfirmChannel;

      // Ensure the queue exists
      await this.channel.assertQueue(this.queue, {
        durable: true, // Keep queue on broker restart
      });

      logger.info(`Connected to RabbitMQ and queue '${this.queue}' is ready.`);
    } catch (error) {
      logger.error("Failed to connect to RabbitMQ", error);
      throw error;
    }
  }

  async publish(message: string | object): Promise<boolean> {
    try {
      if (!this.channel) {
        throw new Error("Publisher not connected. Call connect() first.");
      }

      logger.info(`Publishing message to queue '${this.queue}'...`);

      const msgBuffer = Buffer.from(
        typeof message === "string" ? message : JSON.stringify(message)
      );

      // console.log("msgBuffer", msgBuffer, this.queue);

      const ok = this.channel.sendToQueue(this.queue, msgBuffer, {
        persistent: true,
      });

      await this.channel.waitForConfirms();

      if (ok) {
        logger.info(`Message published successfully to queue '${this.queue}'.`);
      } else {
        logger.warn(
          `Message to queue '${this.queue}' was buffered and will be sent later.`
        );
      }
      // wait for confirm
      logger.info(`Published to '${this.queue}' (confirmed)`);

      return ok;
    } catch (error) {
      logger.error(`Failed to publish message to queue '${this.queue}'`, error);
      throw error;
    }
  }

  async close(): Promise<void> {
    try {
      if (this.channel) {
        await this.channel.close();
        logger.info("RabbitMQ channel closed.");
      }
    } catch (error) {
      logger.error("Error closing RabbitMQ channel", error);
    } finally {
      this.channel = null;
    }

    try {
      if (this.channelModel) {
        await this.channelModel.close();
        logger.info("RabbitMQ connection closed.");
      }
    } catch (error) {
      logger.error("Error closing RabbitMQ connection", error);
    } finally {
      this.channelModel = null;
    }
  }
}
