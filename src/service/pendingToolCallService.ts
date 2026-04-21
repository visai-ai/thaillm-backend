import logger from "@/config/logger";
import {
  pendingToolCallRepository,
  type PendingToolCallEntity,
} from "@/repository/pendingToolCallRepository";
import { AppError } from "@/util/error";
import type { ConversationData, SSEStream } from "@/util/llmChatStream";

// ============================================================================
// Types
// ============================================================================

export interface CreatePendingToolCallOptions {
  userId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  toolCallId: string;
  chatroomId?: string;
  responseToConversationId?: string;
  actionType: string;
  stream: SSEStream;
}

export interface ProcessToolResponseOptions {
  id: string;
  userId: string;
  cancelled: boolean;
  data?: Record<string, unknown>;
  stream?: SSEStream;
}

export interface ToolResponseResult {
  is_success: boolean;
  instruction: string;
  [key: string]: unknown;
}

export type ToolResponseHandler = (
  userId: string,
  data: Record<string, unknown>
) => Promise<ToolResponseResult>;

export interface ProcessToolResponseResult {
  success: boolean;
  message: string;
  result?: ToolResponseResult;
}

// ============================================================================
// Tool Handler Registry
// ============================================================================

const toolHandlers = new Map<string, ToolResponseHandler>();

/**
 * Register a handler for a specific tool
 * @throws Error if handler is already registered for this tool
 */
export function registerToolHandler(
  toolName: string,
  handler: ToolResponseHandler
): void {
  if (toolHandlers.has(toolName)) {
    logger.warn(
      { toolName },
      "Tool handler already registered, overwriting..."
    );
  }
  toolHandlers.set(toolName, handler);
  logger.debug({ toolName }, "Tool handler registered");
}

/**
 * Create a pending tool call and send UI action to frontend.
 * Returns the pending record id (used by frontend to complete the action).
 */
export async function createPendingToolCall(
  options: CreatePendingToolCallOptions
): Promise<string> {
  const pending = await pendingToolCallRepository.create({
    userId: options.userId,
    toolName: options.toolName,
    toolArgs: options.toolArgs,
    toolCallId: options.toolCallId,
    chatroomId: options.chatroomId,
    responseToConversationId: options.responseToConversationId,
  });

  // Send UI action to open modal/form
  const conversationData: ConversationData = {
    actionType: options.actionType,
  };

  await options.stream.writeSSE({
    event: "conversation",
    data: JSON.stringify({
      ...conversationData,
      id: pending.id,
    }),
  });

  // Send id via SSE event (frontend uses this to submit the tool response)
  await options.stream.writeSSE({
    event: "tool_wait",
    data: JSON.stringify({
      id: pending.id,
      actionType: options.actionType,
    }),
  });

  return pending.id;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Saves tool result to database and sends completion event via SSE
 */
async function saveAndSendToolResult(
  pending: PendingToolCallEntity,
  result: ToolResponseResult,
  stream?: SSEStream
): Promise<void> {
  if (!pending.toolCallId || !pending.chatroomId) {
    return;
  }

  // Send tool_result event if stream is available
  if (stream) {
    try {
      await stream.writeSSE({
        event: "tool_result",
        data: JSON.stringify({
          id: pending.toolCallId,
          name: pending.toolName,
        }),
      });
    } catch (error) {
      logger.error(
        { error, toolCallId: pending.toolCallId },
        "Failed to send tool_result event"
      );
    }
  }
}

/**
 * Handles cancellation of a pending tool call
 */
async function handleCancellation(
  pending: PendingToolCallEntity,
  userId: string,
  stream?: SSEStream
): Promise<ProcessToolResponseResult> {
  const handler = toolHandlers.get(pending.toolName);
  let cancelResult: ToolResponseResult = {
    is_success: false,
    instruction:
      "The user closed the popup or cancelled without completing the action. Acknowledge briefly and in a friendly way (e.g. ไม่เป็นไรครับ) and offer to help with something else. Do not suggest they try the same action again or imply they did something wrong.",
  };

  if (handler) {
    try {
      cancelResult = await handler(userId, { cancelled: true });
      // Ensure cancellation always returns is_success: false
      cancelResult.is_success = false;
    } catch (error) {
      logger.error(
        { error, toolName: pending.toolName },
        "Error in cancellation handler"
      );
      // Use default cancellation result on error
    }
  }

  // Mark as cancelled
  await pendingToolCallRepository.update(pending.id, {
    status: "cancelled",
    result: cancelResult,
  });

  // Save and send completion
  await saveAndSendToolResult(pending, cancelResult, stream);

  return {
    success: true,
    message: "Tool call cancelled",
    result: cancelResult,
  };
}

// ============================================================================
// Main Functions
// ============================================================================

/**
 * Process a tool response from frontend
 */
export async function processToolResponse(
  options: ProcessToolResponseOptions
): Promise<ProcessToolResponseResult> {
  const { id, userId, cancelled, data, stream } = options;

  // Find pending tool call
  const pending = await pendingToolCallRepository.findById(id);
  if (!pending) {
    throw AppError.NOT_FOUND;
  }

  // Verify user owns this pending call
  if (pending.userId !== userId) {
    throw AppError.FORBIDDEN;
  }

  // Check if already processed
  if (pending.status !== "pending") {
    logger.warn(
      { id, status: pending.status },
      "Attempted to process already-processed tool call"
    );
    return {
      success: false,
      message: `Tool call already ${pending.status}`,
      result: pending.result as ToolResponseResult | undefined,
    };
  }

  // Handle cancellation
  if (cancelled) {
    return handleCancellation(pending, userId, stream);
  }

  // Get the handler for this tool
  const handler = toolHandlers.get(pending.toolName);
  if (!handler) {
    logger.error(
      { toolName: pending.toolName, id },
      "No handler registered for tool"
    );
    throw AppError.BAD_REQUEST;
  }

  // Execute the tool
  try {
    const result = await handler(userId, data || {});

    // CAS update: only mark completed if still pending (avoids race condition)
    const updated = await pendingToolCallRepository.updateIfPending(pending.id, {
      status: "completed",
      result,
    });
    if (!updated) {
      logger.warn({ id }, "Tool call was already processed by another request");
      return {
        success: false,
        message: "Tool call already processed",
      };
    }

    // Save and send completion
    await saveAndSendToolResult(pending, result, stream);

    logger.info(
      { toolName: pending.toolName, id, success: result.is_success },
      "Tool executed successfully"
    );

    return {
      success: true,
      message: "Tool executed successfully",
      result,
    };
  } catch (error) {
    logger.error(
      { error, toolName: pending.toolName, id },
      "Error executing tool"
    );

    const errorMessage = error instanceof Error ? error.message : String(error);

    const failResult: ToolResponseResult = {
      is_success: false,
      instruction: errorMessage,
    };

    await pendingToolCallRepository.update(pending.id, {
      status: "completed",
      result: failResult,
    });

    return {
      success: false,
      message: "Tool execution failed",
      result: failResult,
    };
  }
}

// ============================================================================
// Query Functions
// ============================================================================

/**
 * Gets pending tool calls for a user
 * Useful for showing users their pending actions
 */
export async function getUserPendingCalls(
  userId: string
): Promise<PendingToolCallEntity[]> {
  return pendingToolCallRepository.findByUserId(userId, "pending");
}

/**
 * Gets pending tool calls for a chatroom
 * Useful for resuming conversations
 */
export async function getChatroomPendingCalls(
  chatroomId: string
): Promise<PendingToolCallEntity[]> {
  return pendingToolCallRepository.findByChatroomId(chatroomId, "pending");
}
