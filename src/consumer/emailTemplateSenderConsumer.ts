import logger from "@/config/logger";
import { RabbitConsumer } from "@/mq/consumer";
import mailerService, {
  strToEmailTemplatePayload,
} from "@/service/mailerService";

export class EmailTemplateSenderConsumer {
  private consumer: RabbitConsumer;

  constructor(
    private readonly rabbitMQURL: string,
    private readonly queueName: string
  ) {
    this.consumer = new RabbitConsumer(rabbitMQURL, queueName);
  }

  async start(): Promise<void> {
    await this.consumer.connect();

    await this.consumer.consume(async (msg) => {
      // Process the incoming message
      console.info(
        `Received message from queue '${
          this.queueName
        }': ${msg.content.toString()}`
      );
      const payload = strToEmailTemplatePayload(msg.content.toString());
      if (!payload) {
        logger.warn(
          { queue: this.queueName, content: msg.content.toString() },
          "Invalid payload, dropping message"
        );
        return;
      }

      await mailerService.sendTemplateMail({
        to: payload.to,
        subject: payload.subject,
        templateData: payload.templateData,
        templateName: payload.templateName,
      });
      console.info(`Email sent successfully to ${payload.to}`);
    });
  }

  async stop(): Promise<void> {
    console.info("Stopping EmailTemplateSenderConsumer...");
    await this.consumer.close();
    console.info("EmailTemplateSenderConsumer stopped successfully.");
  }
}

// Example usage
// (async () => {
//   const rabbitMQURL = appConfig.rabbitMQ.url;
//   const queueName = appConfig.rabbitMQ.emailTemplateQueue;
//   const consumer = new EmailTemplateSenderConsumer(rabbitMQURL, queueName);
//   await consumer.start();
// })();
