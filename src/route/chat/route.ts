import logger from "@/config/logger";
import { authRequired } from "@/middleware/auth";
import { pendingToolCallRepository } from "@/repository/pendingToolCallRepository";
import {
  ChatConversationStatsQuerySchema,
  ChatWithAIRequestSchema,
  ChatWithAIRoute,
  createChatRoomRoute,
  CreateChatRoomSchema,
  deleteChatRoomRoute,
  getChatConversationStatsRoute,
  getChatRoomsRoute,
  getConversationsRoute,
  getPendingToolCallsRoute,
  ToolResponseRequestSchema,
  toolResponseRoute,
  UpsertChatConversationSchema,
  upsertConversationRoute,
} from "@/route/chat/schema";
import {
  getChatroomPendingCalls,
  processToolResponse,
} from "@/service/pendingToolCallService";
import { getCategoryForTool } from "@/tools";
import { handleChatStream } from "@/util/chatStream";
import { subscribe, unsubscribe, waitForDone } from "@/util/streamBuffer";
import {
  submitPrescreenAnswer,
  prescreenBack,
  prescreenGetStep,
  prescreenCancel,
} from "@/util/prescreenHandler";
import { AppError, ErrorResponse } from "@/util/error";
import { generateUUIDv7 } from "@/util/idgen";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import { streamSSE } from "hono/streaming";
import {
  BAD_REQUEST,
  CREATED,
  HTTP_STATUS,
  OK,
  UNAUTHORIZED,
} from "../../constants/http-status";
import { chatService } from "../../service/chatService";

// ============================================================================
// Shared helper: auth + ownership validation for prescreen endpoints
// ============================================================================

async function requirePendingOwnership(c: any) {
  const user = c.get("user");
  if (!user?.id) return { error: c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED) };

  const pendingId = c.req.param("pendingId");
  const pending = await pendingToolCallRepository.findById(pendingId);
  if (!pending) return { error: c.json(AppError.NOT_FOUND.toJSON(), BAD_REQUEST) };
  if (pending.userId !== user.id) return { error: c.json(AppError.FORBIDDEN.toJSON(), UNAUTHORIZED) };

  return { user, pending };
}

const app = new OpenAPIHono();

// Chat with AI Routes
app.use("/chat/ai/*", authRequired);

app.openapi(toolResponseRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const body = await c.req.json();
    const parseResult = ToolResponseRequestSchema.safeParse(body);

    if (!parseResult.success) {
      const err = AppError.BAD_REQUEST;
      err.details = parseResult.error.errors.map((e) => ({
        field: e.path.join("."),
        message: e.message,
      }));
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    const { id, cancelled, data } = parseResult.data;

    // Get pending tool call to retrieve chatroomId before processing
    const pending = await pendingToolCallRepository.findById(id);

    if (!pending) {
      return c.json(AppError.NOT_FOUND.toJSON(), BAD_REQUEST);
    }

    // Verify user owns this pending call
    if (pending.userId !== user.id) {
      return c.json(AppError.FORBIDDEN.toJSON(), UNAUTHORIZED);
    }

    // Process tool response using the general service
    // This saves the tool result to the database
    const result = await processToolResponse({
      id,
      userId: user.id,
      cancelled: cancelled || false,
      data,
    });

    // Always return SSE response (as per API contract)
    // Set recommended SSE headers
    c.header("Content-Type", "text/event-stream");
    c.header("Cache-Control", "no-cache");
    c.header("X-Accel-Buffering", "no");

    return streamSSE(c, async (stream) => {
      if (pending.chatroomId) {
        const category = getCategoryForTool(pending.toolName);
        await handleChatStream(
          stream,
          "", // Empty prompt - tool result is already in database
          pending.chatroomId!,
          pending.responseToConversationId || undefined,
          user,
          [
            {
              role: "tool",
              content: JSON.stringify(result.result),
              tool_call_id: pending.toolCallId || "",
              responseToConversationId:
                pending.responseToConversationId || undefined,
              category,
            },
          ],
          category
        );
      } else {
        // If no chatroomId, send completion event and close
        // This shouldn't happen in normal flow, but handle gracefully
        await stream.writeSSE({
          event: "status",
          data: "[DONE]",
        });
      }
    });
  } catch (error) {
    logger.error({ error }, "Error processing tool response");

    if (error instanceof ErrorResponse) {
      return c.json(
        error.toJSON(),
        error.httpStatus || HTTP_STATUS.INTERNAL_SERVER_ERROR
      );
    }

    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(ChatWithAIRoute, async (c: Context) => {
  const body = await c.req.json();
  // validate
  const parseResult = ChatWithAIRequestSchema.safeParse(body);
  if (parseResult.success === false) {
    const errRes = AppError.BAD_REQUEST;
    errRes.details = parseResult.error.errors;
    errRes.error = "Invalid request body";
    return c.json(errRes.toJSON(), BAD_REQUEST);
  }

  // Validate chatroomId is provided for authenticated chat route
  if (!parseResult.data.chatroomId) {
    const errRes = AppError.BAD_REQUEST;
    errRes.error = "chatroomId is required";
    return c.json(errRes.toJSON(), BAD_REQUEST);
  }

  // Set recommended SSE headers
  c.header("Cache-Control", "no-cache");
  c.header("X-Accel-Buffering", "no");

  const user = c.get("user");
  let userConversationId: string | undefined;
  if (parseResult.data.userConversationId) {
    // If frontend provided an ID, use it
    userConversationId = parseResult.data.userConversationId;
  } else {
    // Generate an ID if not provided
    userConversationId = generateUUIDv7();
  }

  try {
    await chatService.upsertConversation({
      id: userConversationId,
      chatroomId: parseResult.data.chatroomId!,
      role: "user",
      content: parseResult.data.prompt,
    });
  } catch (error) {
    logger.error({ error }, "Failed to save user conversation");
  }

  return streamSSE(c, async (stream) => {
    await handleChatStream(
      stream,
      parseResult.data.prompt,
      parseResult.data.chatroomId!,
      userConversationId, // Use saved user conversation ID as responseToConversationId
      user
    );
  });
});

// Stream reconnect endpoint
app.use("/chat/stream/*", authRequired);

app.get("/chat/stream/:chatroomId", async (c: Context) => {
  const user = c.get("user");
  if (!user?.id) {
    return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
  }

  const chatroomId = c.req.param("chatroomId");

  // Lightweight ownership check — only loads the room, not all conversations
  const room = await chatService.getChatRoomById(chatroomId);
  if (!room) {
    return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
  }
  if (room.userId !== user.id) {
    return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
  }

  c.header("Cache-Control", "no-cache");
  c.header("X-Accel-Buffering", "no");

  return streamSSE(c, async (stream) => {
    const buffer = subscribe(chatroomId, stream);

    if (!buffer || buffer.status === "done") {
      // No active buffer or stream already finished — frontend loads from DB
      await stream.writeSSE({ event: "status", data: "[DONE]" });
      if (buffer) unsubscribe(chatroomId, stream);
      return;
    }

    // Stream is still active — send all buffered content at once
    if (buffer.content) {
      await stream.writeSSE({
        event: "stream_resume",
        data: JSON.stringify({ content: buffer.content }),
      });
    }

    // Keep connection open until the LLM finishes (markDone sends [DONE] to subscribers)
    stream.onAbort(() => {
      unsubscribe(chatroomId, stream);
    });

    await waitForDone(chatroomId);
  });
});

// Chat Room Routes
app.use("/chat/rooms", authRequired);

app.openapi(createChatRoomRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const body = await c.req.json();
    const parseResult = CreateChatRoomSchema.safeParse(body);
    if (!parseResult.success) {
      const err = AppError.BAD_REQUEST;
      err.details = parseResult.error.errors;
      err.error = "Invalid request body";
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    const chatRoom = await chatService.createChatRoom(user.id, {
      ...parseResult.data,
      userId: user.id,
    });
    return c.json(chatRoom, CREATED);
  } catch (error) {
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(getChatRoomsRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const result = await chatService.getChatRooms(user.id);
    return c.json(result, OK);
  } catch (error) {
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

// Conversation Routes
app.use("/chat/rooms/:id/conversations", authRequired);

// Pending Tool Calls Route
app.use("/chat/rooms/:id/pending-tool-calls", authRequired);

app.openapi(getPendingToolCallsRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const roomId = c.req.param("id");

    // Verify the chatroom exists and belongs to the user
    const chatRoom = await chatService.getChatRoomById(roomId);
    if (!chatRoom) {
      return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
    }
    if (chatRoom.userId !== user.id) {
      return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
    }

    // Get pending tool calls for this chatroom
    const pendingCalls = await getChatroomPendingCalls(roomId);

    return c.json(pendingCalls, OK);
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === HTTP_STATUS.NOT_FOUND) {
        return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
      } else if (error.httpStatus === HTTP_STATUS.FORBIDDEN) {
        return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
      }
    }
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(getConversationsRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const roomId = c.req.param("id");
    const result = await chatService.getConversations(roomId, user.id);
    return c.json(result, OK);
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === HTTP_STATUS.NOT_FOUND) {
        return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
      } else if (error.httpStatus === HTTP_STATUS.FORBIDDEN) {
        return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
      }
    }
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.use("/chat/conversations", authRequired);

app.openapi(upsertConversationRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const body = await c.req.json();
    const parseResult = UpsertChatConversationSchema.safeParse(body);
    if (!parseResult.success) {
      const err = AppError.BAD_REQUEST;
      err.details = parseResult.error.errors;
      err.error = "Invalid request body";
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    // Verify ownership of the chatroom
    const chatRoom = await chatService.getChatRoomById(parseResult.data.chatroomId);
    if (!chatRoom) {
      return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
    }
    if (chatRoom.userId !== user.id) {
      return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
    }

    // Generate ID if not provided
    const conversationId = parseResult.data.id || generateUUIDv7();
    const conversationDataWithId = { ...parseResult.data, id: conversationId };

    await chatService.upsertConversation(conversationDataWithId);

    // Determine if it was a create or update based on whether id was provided
    const wasUpdate = !!parseResult.data.id;

    return c.json(
      {
        success: true,
        message: wasUpdate
          ? "Conversation updated successfully"
          : "Conversation created successfully",
      },
      wasUpdate ? OK : CREATED
    );
  } catch (error) {
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

// Delete Chat Room Route
app.use("/chat/rooms/:id", authRequired);

app.openapi(deleteChatRoomRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const roomId = c.req.param("id");
    const success = await chatService.softDeleteChatRoom(roomId, user.id);

    if (!success) {
      return c.json(AppError.INTERNAL_SERVER_ERROR.toJSON(), 500);
    }

    return c.json(
      {
        success: true,
        message: "Chat room deleted successfully",
      },
      OK
    );
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === HTTP_STATUS.NOT_FOUND) {
        return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
      } else if (error.httpStatus === HTTP_STATUS.FORBIDDEN) {
        return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
      }
    }
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

// Admin Chat Stats Route
app.use("/chat/conversation-stats", authRequired);

app.openapi(getChatConversationStatsRoute, async (c: Context) => {
  try {
    // Check if user is admin
    const authUser = c.get("user");
    if (!authUser) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const isAdmin = (authUser.roles || []).includes("admin");
    if (!isAdmin) {
      return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
    }

    // Parse query parameters
    const query = c.req.query();
    const parseResult = ChatConversationStatsQuerySchema.safeParse(query);

    if (!parseResult.success) {
      const err = AppError.BAD_REQUEST;
      err.details = parseResult.error.errors.map((e) => ({
        field: e.path.join("."),
        message: e.message,
      }));
      err.error = "Invalid query parameters";
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    const { startTime, endTime } = parseResult.data;

    // Validate timestamp format if provided
    if (startTime && isNaN(Date.parse(startTime))) {
      const err = AppError.BAD_REQUEST;
      err.error =
        "Invalid startTime format. Use ISO timestamp (YYYY-MM-DDTHH:mm:ss.sssZ)";
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    if (endTime && isNaN(Date.parse(endTime))) {
      const err = AppError.BAD_REQUEST;
      err.error =
        "Invalid endTime format. Use ISO timestamp (YYYY-MM-DDTHH:mm:ss.sssZ)";
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    // Validate timestamp range
    if (startTime && endTime && new Date(startTime) >= new Date(endTime)) {
      const err = AppError.BAD_REQUEST;
      err.error =
        "startTime must be before endTime (using [start, end) interval)";
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    // Get conversation statistics
    const stats = await chatService.getConversationStatsByCategory(
      startTime,
      endTime
    );

    return c.json(stats, OK);
  } catch (error) {
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

// ============================================================================
// Prescreen API — direct API for modal Q&A flow
// ============================================================================

app.use("/chat/ai/prescreen/*", authRequired);

// Submit prescreen answer
app.post("/chat/ai/prescreen/:pendingId/answer", async (c) => {
  try {
    const ownership = await requirePendingOwnership(c);
    if ("error" in ownership) return ownership.error;
    const { user, pending } = ownership;

    const { answer } = await c.req.json();

    const result = await submitPrescreenAnswer(
      pending,
      user.id,
      answer
    );
    return c.json(result, OK);
  } catch (error) {
    logger.error({ error }, "Error submitting prescreen answer");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

// Step back
app.post("/chat/ai/prescreen/:pendingId/back", async (c) => {
  try {
    const ownership = await requirePendingOwnership(c);
    if ("error" in ownership) return ownership.error;
    const { user, pending } = ownership;

    const result = await prescreenBack(pending, user.id);
    return c.json(result, OK);
  } catch (error) {
    logger.error({ error }, "Error in prescreen step back");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

// Get current step (for resume on page refresh)
app.get("/chat/ai/prescreen/:pendingId/step", async (c) => {
  try {
    const ownership = await requirePendingOwnership(c);
    if ("error" in ownership) return ownership.error;
    const { user, pending } = ownership;

    const result = await prescreenGetStep(pending, user.id);
    return c.json(result, OK);
  } catch (error) {
    logger.error({ error }, "Error getting prescreen step");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

// Cancel prescreen session
app.post("/chat/ai/prescreen/:pendingId/cancel", async (c) => {
  try {
    const ownership = await requirePendingOwnership(c);
    if ("error" in ownership) return ownership.error;
    const { user, pending } = ownership;

    await prescreenCancel(pending, user.id);
    return c.json({ success: true }, OK);
  } catch (error) {
    logger.error({ error }, "Error cancelling prescreen");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

export default app;
