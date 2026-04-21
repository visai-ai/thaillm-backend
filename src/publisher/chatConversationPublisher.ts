import appConfig from "@/config/appConfig";
import { RabbitPublisher } from "@/mq/publisher";

export class ChatConversationPublisher {
  private publisher: RabbitPublisher;

  constructor() {
    this.publisher = new RabbitPublisher(
      appConfig.rabbitMQ.url,
      appConfig.rabbitMQ.chatConversationQueue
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

class ChatConversationPublisherSingleton {
  private static instance: ChatConversationPublisher;

  static getInstance(): ChatConversationPublisher {
    if (!ChatConversationPublisherSingleton.instance) {
      ChatConversationPublisherSingleton.instance =
        new ChatConversationPublisher();
    }
    return ChatConversationPublisherSingleton.instance;
  }
}

export const chatConversationPublisherInstance =
  ChatConversationPublisherSingleton.getInstance();
