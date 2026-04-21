import logger from "@/config/logger";
import { RabbitConsumer } from "@/mq/consumer";
import {
  chatConversationRepository,
  UpsertChatConversationData,
} from "@/repository/chatConversationRepository";

interface ChatConversationUpsertPayload {
  type: "upsert";
  data: UpsertChatConversationData;
}

type ChatConversationPayload = ChatConversationUpsertPayload;

function strToChatConversationPayload(
  str: string
): ChatConversationPayload | null {
  try {
    const payload = JSON.parse(str);
    if (payload.type === "upsert" && payload.data) {
      return payload as ChatConversationUpsertPayload;
    }
    return null;
  } catch (error) {
    logger.error({ error, str }, "Failed to parse chat conversation payload");
    return null;
  }
}

export class ChatConversationConsumer {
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
      //   logger.info(
      //     `Received message from queue '${
      //       this.queueName
      //     }': ${msg.content.toString()}`
      //   );
      const payload = strToChatConversationPayload(msg.content.toString());
      if (!payload) {
        logger.warn(
          { queue: this.queueName, content: msg.content.toString() },
          "Invalid payload, dropping message"
        );
        return;
      }

      try {
        if (payload.type === "upsert") {
          await chatConversationRepository.upsert(payload.data);
          // logger.info(
          //   `Chat conversation upserted successfully for chatroomId: ${payload.data.chatroomId}, id: ${payload.data.id || "new"}`
          // );
        }
      } catch (error) {
        logger.error(
          { error, payload },
          `Error processing chat conversation ${payload.type}`
        );
      }
    });
  }

  async stop(): Promise<void> {
    logger.info("Stopping ChatConversationConsumer...");
    await this.consumer.close();
    logger.info("ChatConversationConsumer stopped successfully.");
  }
}
