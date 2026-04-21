import { and, asc, desc, eq, gte, isNull, lt, ne, or, sql } from "drizzle-orm";
import { chatConversation, chatRoom } from "../../drizzle/schema";
import logger from "../config/logger";
import { db } from "../db";

export interface UpsertChatConversationData {
  id?: string;
  chatroomId: string;
  role?: string;
  content?: string;
  actionType?: string;
  choices?: string[];
  selectedChoices?: string[];
  options?: {
    label: string;
    value?: string;
  }[];
  disabled?: boolean;
  title?: string;
  hasInput?: boolean;
  responseToConversationId?: string;
  category?: string;
  toolCalls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
  toolCallId?: string;
  metadata?: Record<string, any>;
}

export interface ChatConversationEntity {
  id: string;
  chatroomId: string;
  role: string;
  content: string;
  actionType?: string | null;
  choices?: string[] | null;
  selectedChoices?: string[] | null;
  options?:
    | {
        label: string;
        value?: string;
      }[]
    | null;
  disabled: boolean;
  title?: string | null;
  hasInput: boolean;
  responseToConversationId?: string | null;
  category?: string | null;
  toolCalls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }> | null;
  toolCallId?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: string;
  deletedAt?: string | null;
}

export interface CategoryStats {
  category: string | null;
  count: number;
  date?: string;
}

export class ChatConversationRepository {
  async findByChatroomId(
    chatroomId: string
  ): Promise<ChatConversationEntity[]> {
    try {
      const conversations = await db
        .select()
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.chatroomId, chatroomId),
            isNull(chatConversation.deletedAt)
          )
        )
        .orderBy(asc(chatConversation.createdAt));

      return conversations.map((conv) => ({
        id: conv.id,
        chatroomId: conv.chatroomId,
        role: conv.role,
        content: conv.content,
        actionType: conv.actionType,
        choices: conv.choices,
        selectedChoices: conv.selectedChoices,
        options: conv.options,
        disabled: conv.disabled || false,
        title: conv.title,
        hasInput: conv.hasInput || false,
        responseToConversationId: conv.responseToConversationId,
        category: conv.category,
        toolCalls: conv.toolCalls,
        createdAt: conv.createdAt,
        deletedAt: conv.deletedAt,
        toolCallId: conv.toolCallId,
        metadata: conv.metadata,
      }));
    } catch (error) {
      logger.error(
        { error, chatroomId },
        "Error finding conversations by chatroom id"
      );
      return [];
    }
  }

  async countUserMessagesByChatroomId(chatroomId: string): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(chatConversation)
      .where(
        and(
          eq(chatConversation.chatroomId, chatroomId),
          eq(chatConversation.role, "user"),
          isNull(chatConversation.deletedAt),
        ),
      );
    return result[0]?.count ?? 0;
  }

  async upsert(
    data: UpsertChatConversationData
  ): Promise<ChatConversationEntity> {
    try {
      // Build insert values with defaults
      const insertValues = {
        id: data.id,
        chatroomId: data.chatroomId,
        role: data.role || "user",
        content: data.content || "",
        actionType: data.actionType ?? null,
        choices: data.choices ?? null,
        selectedChoices: data.selectedChoices ?? null,
        options: data.options ?? null,
        disabled: data.disabled ?? false,
        title: data.title ?? null,
        hasInput: data.hasInput ?? false,
        responseToConversationId: data.responseToConversationId ?? null,
        category: data.category ?? null,
        toolCalls: data.toolCalls ?? null,
        toolCallId: data.toolCallId ?? null,
        metadata: data.metadata ?? null,
      };

      // Build set data for conflict update - exclude id and chatroomId to prevent moving conversations
      const setData = Object.fromEntries(
        Object.entries(data).filter(
          ([key, value]) => key !== "id" && key !== "chatroomId" && value !== undefined
        )
      ) as Partial<Omit<UpsertChatConversationData, "id">>;

      const [conversation] = await db
        .insert(chatConversation)
        .values(insertValues)
        .onConflictDoUpdate({
          target: chatConversation.id,
          set: setData,
        })
        .returning();

      return {
        ...conversation,
        disabled: conversation.disabled || false,
        hasInput: conversation.hasInput || false,
      };
    } catch (error) {
      logger.error(
        { error, chatroomId: data.chatroomId, id: data.id },
        "Error upserting chat conversation"
      );
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      // Soft delete
      await db
        .update(chatConversation)
        .set({
          deletedAt: new Date().toISOString(),
        })
        .where(eq(chatConversation.id, id));
      return true;
    } catch (error) {
      logger.error(
        { error, conversationId: id },
        "Error deleting chat conversation"
      );
      return false;
    }
  }

  async softDeleteByChatroomId(chatroomId: string): Promise<boolean> {
    try {
      // Soft delete all conversations in a chat room
      await db
        .update(chatConversation)
        .set({
          deletedAt: new Date().toISOString(),
        })
        .where(
          and(
            eq(chatConversation.chatroomId, chatroomId),
            isNull(chatConversation.deletedAt)
          )
        );
      return true;
    } catch (error) {
      logger.error(
        { error, chatroomId },
        "Error soft deleting conversations by chatroom id"
      );
      return false;
    }
  }

  async getConversationStatsByCategoryAndDate(
    startTime?: string,
    endTime?: string
  ): Promise<CategoryStats[]> {
    try {
      // Build where conditions
      const whereConditions = [
        eq(chatConversation.role, "assistant"),
        ne(chatConversation.content, ""),
      ];

      // Add timestamp range filters if provided
      if (startTime) {
        whereConditions.push(gte(chatConversation.createdAt, startTime));
      }
      if (endTime) {
        whereConditions.push(lt(chatConversation.createdAt, endTime));
      }

      // Count as 1 per distinct responseToConversationId (multiple assistant messages
      // replying to the same user message count as one chat); rows with null
      // responseToConversationId count 1 each.
      const countExpr = sql<number>`(COUNT(DISTINCT ${chatConversation.responseToConversationId}) + COUNT(*) FILTER (WHERE ${chatConversation.responseToConversationId} IS NULL))::int`;

      const stats = await db
        .select({
          category: chatConversation.category,
          count: countExpr.as("count"),
          date: sql<string>`DATE(${chatConversation.createdAt})`.as("date"),
        })
        .from(chatConversation)
        .where(and(...whereConditions))
        .groupBy(
          chatConversation.category,
          sql`DATE(${chatConversation.createdAt})`
        )
        .orderBy(
          asc(chatConversation.category),
          asc(sql`DATE(${chatConversation.createdAt})`)
        );

      return stats.map((stat) => ({
        category: stat.category,
        count: stat.count,
        date: stat.date,
      }));
    } catch (error) {
      logger.error(
        { error, startTime, endTime },
        "Error getting conversation stats by category"
      );
      return [];
    }
  }

  async getConversationStatsByCategory(
    startTime?: string,
    endTime?: string
  ): Promise<CategoryStats[]> {
    try {
      // Build where conditions
      const whereConditions = [
        eq(chatConversation.role, "assistant"),
        ne(chatConversation.content, ""),
      ];

      // Add timestamp range filters if provided
      if (startTime) {
        whereConditions.push(gte(chatConversation.createdAt, startTime));
      }
      if (endTime) {
        whereConditions.push(lt(chatConversation.createdAt, endTime));
      }

      // Count as 1 per distinct responseToConversationId (multiple assistant messages
      // replying to the same user message count as one chat); rows with null
      // responseToConversationId count 1 each.
      const countExpr = sql<number>`(COUNT(DISTINCT ${chatConversation.responseToConversationId}) + COUNT(*) FILTER (WHERE ${chatConversation.responseToConversationId} IS NULL))::int`;

      const stats = await db
        .select({
          category: chatConversation.category,
          count: countExpr.as("count"),
        })
        .from(chatConversation)
        .where(and(...whereConditions))
        .groupBy(chatConversation.category)
        .orderBy(asc(chatConversation.category));

      return stats.map((stat) => ({
        category: stat.category,
        count: stat.count,
      }));
    } catch (error) {
      logger.error(
        { error, startTime, endTime },
        "Error getting conversation stats by category only"
      );
      return [];
    }
  }

  async findLatestPrescreenWithDiagnoses(
    userId: string
  ): Promise<{ metadata: Record<string, any> } | null> {
    try {
      const rows = await db
        .select({ metadata: chatConversation.metadata })
        .from(chatConversation)
        .innerJoin(chatRoom, eq(chatConversation.chatroomId, chatRoom.id))
        .where(
          and(
            eq(chatRoom.userId, userId),
            eq(chatConversation.actionType, "prescreen-result"),
            isNull(chatConversation.deletedAt),
            isNull(chatRoom.deletedAt),
            or(
              sql`jsonb_array_length(COALESCE(${chatConversation.metadata}->'step'->'diagnoses', '[]'::jsonb)) > 0`,
              sql`jsonb_array_length(COALESCE(${chatConversation.metadata}->'step'->'departments', '[]'::jsonb)) > 0`
            )
          )
        )
        .orderBy(desc(chatConversation.createdAt))
        .limit(1);

      if (rows.length === 0 || !rows[0].metadata) return null;
      return { metadata: rows[0].metadata as Record<string, any> };
    } catch (error) {
      logger.error(
        { error, userId },
        "Error finding latest prescreen with diagnoses"
      );
      return null;
    }
  }

  async findAllPrescreenResults(
    userId: string
  ): Promise<
    Array<{
      id: string;
      chatroomId: string;
      chatRoomTitle: string;
      metadata: Record<string, any>;
      createdAt: string;
    }>
  > {
    try {
      const rows = await db
        .select({
          id: chatConversation.id,
          chatroomId: chatConversation.chatroomId,
          chatRoomTitle: chatRoom.title,
          metadata: chatConversation.metadata,
          createdAt: chatConversation.createdAt,
        })
        .from(chatConversation)
        .innerJoin(chatRoom, eq(chatConversation.chatroomId, chatRoom.id))
        .where(
          and(
            eq(chatRoom.userId, userId),
            eq(chatConversation.actionType, "prescreen-result"),
            isNull(chatConversation.deletedAt),
            isNull(chatRoom.deletedAt),
            or(
              sql`jsonb_array_length(COALESCE(${chatConversation.metadata}->'step'->'diagnoses', '[]'::jsonb)) > 0`,
              sql`jsonb_array_length(COALESCE(${chatConversation.metadata}->'step'->'departments', '[]'::jsonb)) > 0`
            )
          )
        )
        .orderBy(desc(chatConversation.createdAt))
        .limit(50);

      return rows.map((r) => ({
          id: r.id,
          chatroomId: r.chatroomId,
          chatRoomTitle: r.chatRoomTitle,
          metadata: r.metadata as Record<string, any>,
          createdAt: r.createdAt,
        }));
    } catch (error) {
      logger.error(
        { error, userId },
        "Error finding all prescreen results"
      );
      return [];
    }
  }
}

export const chatConversationRepository = new ChatConversationRepository();
