import { RabbitConsumer } from "@/mq/consumer";
import mailerService, {
  strToEmailTemplatePayload,
} from "@/service/mailerService";

async function main() {
  const rabbitMQURL = "amqp://guest:guest@localhost:5672";
  const queueName = "bdi.email.template.queue";
  const consumer = new RabbitConsumer(rabbitMQURL, queueName);
  await consumer.connect();

  // Graceful shutdown on signals
  const shutdown = async () => {
    console.info("Shutting down consumer...");
    await consumer.close();
    console.info("Consumer shut down successfully.");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await consumer.consume(async (msg) => {
    // Process the incoming message
    console.info(
      `Received message from queue '${queueName}': ${msg.content.toString()}`
    );
    const payload = strToEmailTemplatePayload(msg.content.toString());
    if (!payload) {
      console.error(
        `Invalid payload received from queue '${queueName}': ${msg.content.toString()}`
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

main().catch((error) => {
  console.error("Error running script", error);
  process.exit(1);
});
