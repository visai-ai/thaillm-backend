import { RabbitPublisher } from "@/mq/publisher";
import appConfig from "@/config/appConfig";

export class EmailTemplateSenderPublisher {
  private publisher: RabbitPublisher;

  constructor() {
    this.publisher = new RabbitPublisher(
      appConfig.rabbitMQ.url,
      appConfig.rabbitMQ.emailTemplateQueue
    );
  }

  async connect(): Promise<void> {
    await this.publisher.connect();
  }

  async publish(message: string | object): Promise<boolean> {
    return this.publisher.publish(message);
  }

  async close(): Promise<void> {
    await this.publisher.close();
  }
}

class EmailTemplateSenderPublisherSingleton {
  private static instance: EmailTemplateSenderPublisher;

  static getInstance(): EmailTemplateSenderPublisher {
    if (!EmailTemplateSenderPublisherSingleton.instance) {
      EmailTemplateSenderPublisherSingleton.instance =
        new EmailTemplateSenderPublisher();
    }
    return EmailTemplateSenderPublisherSingleton.instance;
  }
}

export const emailTemplateSenderPublisherInstance =
  EmailTemplateSenderPublisherSingleton.getInstance();
