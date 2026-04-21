import { and, eq } from "drizzle-orm";
import { pendingToolCall } from "../../drizzle/schema";
import { db } from "../db";

// ============================================================================
// Types
// ============================================================================

export type PendingToolCallStatus = "pending" | "completed" | "cancelled";

export interface PendingToolCallEntity {
  id: string;
  userId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  chatroomId: string | null;
  responseToConversationId: string | null;
  toolCallId: string | null;
  status: PendingToolCallStatus;
  result: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePendingToolCallData {
  userId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  chatroomId?: string;
  responseToConversationId?: string;
  toolCallId?: string;
}

export interface UpdatePendingToolCallData {
  status?: PendingToolCallStatus;
  result?: Record<string, unknown>;
  toolArgs?: Record<string, unknown>;
}

export class PendingToolCallRepository {
  /**
   * Creates a new pending tool call record.
   * Returns the entity with the generated id.
   */
  async create(
    data: CreatePendingToolCallData
  ): Promise<PendingToolCallEntity> {
    const [row] = await db
      .insert(pendingToolCall)
      .values({
        userId: data.userId,
        toolName: data.toolName,
        toolArgs: data.toolArgs,
        chatroomId: data.chatroomId,
        responseToConversationId: data.responseToConversationId,
        toolCallId: data.toolCallId,
        status: "pending",
      })
      .returning();

    return row as PendingToolCallEntity;
  }

  /**
   * Finds a pending tool call by its id (primary key)
   */
  async findById(id: string): Promise<PendingToolCallEntity | null> {
    const [row] = await db
      .select()
      .from(pendingToolCall)
      .where(eq(pendingToolCall.id, id))
      .limit(1);

    return row ? (row as PendingToolCallEntity) : null;
  }

  /**
   * Finds all pending tool calls for a specific user
   */
  async findByUserId(
    userId: string,
    status?: PendingToolCallStatus
  ): Promise<PendingToolCallEntity[]> {
    const conditions = [eq(pendingToolCall.userId, userId)];

    if (status) {
      conditions.push(eq(pendingToolCall.status, status));
    }

    const rows = await db
      .select()
      .from(pendingToolCall)
      .where(and(...conditions));

    return rows as PendingToolCallEntity[];
  }

  /**
   * Finds all pending tool calls for a specific chatroom
   */
  async findByChatroomId(
    chatroomId: string,
    status?: PendingToolCallStatus
  ): Promise<PendingToolCallEntity[]> {
    const conditions = [eq(pendingToolCall.chatroomId, chatroomId)];

    if (status) {
      conditions.push(eq(pendingToolCall.status, status));
    }

    const rows = await db
      .select()
      .from(pendingToolCall)
      .where(and(...conditions));

    return rows as PendingToolCallEntity[];
  }

  /**
   * Updates a pending tool call by its id
   */
  async update(
    id: string,
    data: UpdatePendingToolCallData
  ): Promise<PendingToolCallEntity | null> {
    const [row] = await db
      .update(pendingToolCall)
      .set({
        ...data,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(pendingToolCall.id, id))
      .returning();

    return row ? (row as PendingToolCallEntity) : null;
  }

  /**
   * CAS update: only updates if the current status is 'pending'.
   * Returns null if no row was updated (already processed).
   */
  async updateIfPending(
    id: string,
    data: UpdatePendingToolCallData
  ): Promise<PendingToolCallEntity | null> {
    const [row] = await db
      .update(pendingToolCall)
      .set({
        ...data,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(eq(pendingToolCall.id, id), eq(pendingToolCall.status, "pending"))
      )
      .returning();

    return row ? (row as PendingToolCallEntity) : null;
  }
}

export const pendingToolCallRepository = new PendingToolCallRepository();
