import logger from "@/config/logger";
import { chatService } from "@/service/chatService";
import { createPendingToolCall } from "@/service/pendingToolCallService";
import { randomToolCallId } from "@/tools/toolResultsProcessor";
import type { ConversationData, SSEStream, User } from "@/util/llmChatStream";

export async function createAndSendToolCall(options: {
  toolName: string;
  toolArgs: Record<string, unknown>;
  actionType: string;
  category: string;
  chatroomId: string;
  userId: string;
  responseToConversationId?: string;
  stream: SSEStream;
}): Promise<string> {
  const {
    toolName,
    toolArgs,
    actionType,
    category,
    chatroomId,
    userId,
    responseToConversationId,
    stream,
  } = options;

  const toolCallId = randomToolCallId();

  // Build tool_calls structure (same format as LLM)
  const toolCalls = [
    {
      id: toolCallId,
      type: "function" as const,
      function: {
        name: toolName,
        arguments: JSON.stringify(toolArgs),
      },
    },
  ];

  // Save assistant message with tool_calls to database
  await chatService.upsertConversation({
    chatroomId,
    role: "assistant",
    content: "",
    toolCalls,
    responseToConversationId,
    category,
  });

  // Send tool_call event to frontend
  await stream.writeSSE({
    event: "tool_call",
    data: JSON.stringify({
      id: toolCallId,
      name: toolName,
      arguments: toolArgs,
    }),
  });

  // Create pending tool call (sends conversation + tool_wait event)
  const pendingId = await createPendingToolCall({
    userId,
    toolName,
    toolArgs,
    toolCallId,
    chatroomId,
    responseToConversationId,
    actionType,
    stream,
  });

  return pendingId;
}

/**
 * Helper function to send error message to user
 */
export async function sendErrorMessage(
  stream: SSEStream,
  saveAndSendConversation: (
    conversationData: ConversationData,
    conversationId?: string
  ) => Promise<void>,
  message: string,
  category?: string
): Promise<void> {
  try {
    const conversationData: ConversationData = {
      role: "assistant",
      content: message,
      ...(category && { category }),
    };
    await saveAndSendConversation(conversationData);
  } catch (error) {
    logger.error({ error }, "Failed to send error message");
    // Try to send error event directly
    try {
      await stream.writeSSE({
        event: "error",
        data: JSON.stringify({ error: message }),
      });
    } catch (e) {
      logger.error({ error: e }, "Failed to send error event");
    }
  }
}

/**
 * Helper function to check if user is authenticated
 */
export function requireAuth(
  chatroomId: string | undefined,
  user: User | undefined
): { valid: boolean; errorMessage?: string } {
  if (!chatroomId) {
    return {
      valid: false,
      errorMessage: "กรุณาเข้าสู่ระบบเพื่อใช้บริการนี้ครับ",
    };
  }
  if (!user?.id) {
    return {
      valid: false,
      errorMessage: "กรุณาเข้าสู่ระบบเพื่อใช้บริการนี้ครับ",
    };
  }
  return { valid: true };
}
