import amqp, { Channel, ChannelModel } from "amqplib";
import logger from "@/config/logger";

export class RabbitConsumer {
  private channelModel!: ChannelModel;
  private channel!: Channel;

  constructor(private readonly url: string, private readonly queue: string) {}

  // connect to broker and assert queue
  async connect(): Promise<void> {
    this.channelModel = await amqp.connect(this.url);
    this.channel = await this.channelModel.createChannel();

    await this.channel.assertQueue(this.queue, { durable: true });

    // Set prefetch to 1 to process one message at a time
    this.channel.prefetch(1);
  }

  // start consuming with callback
  async consume(
    onMessage: (msg: amqp.ConsumeMessage) => Promise<void> | void
  ): Promise<void> {
    if (!this.channel) {
      throw new Error("Consumer not connected. Call connect() first.");
    }

    await this.channel.consume(
      this.queue,
      async (msg) => {
        if (msg) {
          try {
            await onMessage(msg);
            this.channel.ack(msg); // acknowledge if successful
          } catch (err) {
            const requeue = !msg.fields.redelivered;
            logger.error(
              { error: err, queue: this.queue, requeue, messageContent: msg.content.toString() },
              requeue
                ? "Error handling message, requeuing (first attempt)"
                : "Error handling message, discarding (already redelivered)"
            );
            this.channel.nack(msg, false, requeue);
          }
        }
      },
      { noAck: false }
    );
  }

  async close(): Promise<void> {
    try {
      if (
        this.channel &&
        this.channel.connection &&
        !(this.channel.connection as any).destroyed
      ) {
        await this.channel.close();
      }
    } catch (error) {
      // Channel might already be closed, ignore the error
      console.warn(
        "Channel already closed or error closing channel:",
        (error as Error).message
      );
    }

    try {
      if (
        this.channelModel &&
        !(this.channelModel.connection as any).destroyed
      ) {
        await this.channelModel.close();
      }
    } catch (error) {
      // Connection might already be closed, ignore the error
      console.warn(
        "Connection already closed or error closing connection:",
        (error as Error).message
      );
    }
  }
}
