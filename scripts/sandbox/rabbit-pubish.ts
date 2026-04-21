import { RabbitPublisher } from "@/mq/publisher";
import { SendTemplateMailType } from "@/service/mailerService";

async function main() {
  const rabbitMQURL = "amqp://guest:guest@localhost:5672";
  const queueName = "bdi.email.template.queue";
  const publisher = new RabbitPublisher(rabbitMQURL, queueName);

  try {
    console.info(
      `Connecting to RabbitMQ at '${rabbitMQURL}' and queue '${queueName}'...`
    );
    await publisher.connect();
    console.info(`Connected to RabbitMQ and queue '${queueName}'.`);

    // Publish message
    const message: SendTemplateMailType = {
      to: "patient@example.com",
      subject: "แจ้งเตือนการทานยา",
      templateName: "medical-reminder",
      templateData: {
        patientName: "John Doe",
        medicalName: "Paracetamol",
        dose: "500mg",
        scheduleDate: "2025-08-26",
        scheduleTime: "08:00 AM",
        mealTiming: "Before Breakfast",
        note: "Take with a glass of water.",
        detailsUrl: "https://example.com/medical-reminder/details",
        year: 2025, // Current year
      },
    };
    console.info(`Publishing message: ${JSON.stringify(message)}`);

    const resp = await publisher.publish(message);
    if (resp) {
      console.info(`Message successfully sent to queue '${queueName}'.`);
    } else {
      console.warn(`Message was buffered and not immediately sent to queue '${queueName}'.`);
    }
  } catch (error) {
    console.error("Error during RabbitMQ operations", error);
  } finally {
    console.info("RabbitMQ connection closed.");
  }
}

main()
  .catch((error) => {
    console.error("Error running script", error);
    process.exit(1);
  })
  .then(() => {
    process.exit(0);
  });
