import logger from "@/config/logger";
import { extractCitationReferencesFromToolResult } from "@/util/citationReferences";
import { AppError } from "@/util/error";
import { chatConversationPublisherInstance } from "../publisher/chatConversationPublisher";
import {
  CategoryStats,
  ChatConversationEntity,
  chatConversationRepository,
  UpsertChatConversationData,
} from "../repository/chatConversationRepository";
import {
  ChatRoomEntity,
  chatRoomRepository,
} from "../repository/chatRoomRepository";

export interface CreateChatRoomRequest {
  id?: string;
  title?: string;
  description?: string;
  userId: string;
}

export interface ChatRoomResponse {
  id: string;
  title: string;
  description?: string | null;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatConversationResponse {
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
  metadata?: Record<string, any> | null;
  createdAt: string;
}

export type ChatRoomsResponse = ChatRoomResponse[];
export type ChatConversationsResponse = ChatConversationResponse[];

export interface ChatConversationStatsResponse {
  success: boolean;
  data: CategoryStats[];
  total: number;
  summary: {
    totalConversations: number;
    categories: Record<string, number>;
  };
  timeRange: {
    startTime?: string;
    endTime?: string;
  };
}

export class ChatService {
  // Chat Room methods
  async createChatRoom(
    userId: string,
    data: CreateChatRoomRequest
  ): Promise<ChatRoomResponse> {
    // Auto-generate title if not provided
    let title = data.title;
    if (!title) {
      const totalChatCount = await chatRoomRepository.countByUserId(userId);
      title = `แชทใหม่ ${totalChatCount + 1}`;
    }

    const room = await chatRoomRepository.create({
      ...data,
      title,
      userId,
    });
    return this.mapRoomToResponse(room);
  }

  async getChatRooms(userId: string): Promise<ChatRoomsResponse> {
    const rooms = await chatRoomRepository.findByUserId(userId);
    return rooms.map((room) => this.mapRoomToResponse(room));
  }

  async getChatRoomById(chatroomId: string): Promise<ChatRoomResponse | null> {
    const room = await chatRoomRepository.findById(chatroomId);
    if (!room) {
      return null;
    }
    return this.mapRoomToResponse(room);
  }

  // Chat Conversation methods
  async upsertConversation(data: UpsertChatConversationData): Promise<void> {
    // Publish to queue
    await chatConversationPublisherInstance.publish({
      type: "upsert",
      data,
    });
    logger.info(
      `Published upsert conversation message to queue for chatroomId: ${
        data.chatroomId
      }, id: ${data.id || "new"} {data: ${JSON.stringify(data)}}`
    );
  }

  async getConversations(
    chatroomId: string,
    userId: string
  ): Promise<ChatConversationsResponse> {
    // First verify user owns this chat room
    const room = await chatRoomRepository.findById(chatroomId);
    if (!room) {
      throw AppError.NOT_FOUND;
    }

    if (room.userId !== userId) {
      throw AppError.FORBIDDEN;
    }

    const allConvs = await chatConversationRepository.findByChatroomId(
      chatroomId
    );
    const result: ChatConversationsResponse = [];
    for (const c of allConvs) {
      if (c.role === "tool") continue;

      let citationRefs:
        | Record<number, { url: string; title?: string }>
        | undefined;
      if (c.role === "assistant" && c.responseToConversationId) {
        const linkedTools = allConvs.filter(
          (t) =>
            t.role === "tool" &&
            t.responseToConversationId === c.responseToConversationId
        );
        for (const tool of linkedTools) {
          citationRefs = extractCitationReferencesFromToolResult(tool.content);
          if (citationRefs) break;
        }
      }
      result.push(this.mapConversationToResponse(c, citationRefs));
    }
    return result;
  }

  async softDeleteChatRoom(
    chatroomId: string,
    userId: string
  ): Promise<boolean> {
    // First verify user owns this chat room
    const room = await chatRoomRepository.findById(chatroomId);
    if (!room || room.userId !== userId) {
      throw AppError.FORBIDDEN;
    }

    // Soft delete all conversations in the chat room first
    await chatConversationRepository.softDeleteByChatroomId(chatroomId);

    // Then soft delete the chat room
    const success = await chatRoomRepository.delete(chatroomId);
    return success;
  }

  // Admin methods
  async getConversationStatsByCategory(
    startTime?: string,
    endTime?: string
  ): Promise<ChatConversationStatsResponse> {
    try {
      // Get stats grouped by category and date
      const statsByCategoryAndDate =
        await chatConversationRepository.getConversationStatsByCategoryAndDate(
          startTime,
          endTime
        );

      // Get stats grouped by category only for summary
      const statsByCategoryOnly =
        await chatConversationRepository.getConversationStatsByCategory(
          startTime,
          endTime
        );

      // Calculate total conversations
      const totalConversations = statsByCategoryOnly.reduce(
        (sum, stat) => sum + stat.count,
        0
      );

      // Create categories summary
      const categories: Record<string, number> = {};
      statsByCategoryOnly.forEach((stat) => {
        const categoryKey = stat.category || "uncategorized";
        categories[categoryKey] = stat.count;
      });

      return {
        success: true,
        data: statsByCategoryAndDate,
        total: statsByCategoryAndDate.length,
        summary: {
          totalConversations,
          categories,
        },
        timeRange: {
          startTime,
          endTime,
        },
      };
    } catch (error) {
      throw new Error("Failed to get conversation statistics");
    }
  }

  // Helper methods
  private mapRoomToResponse(room: ChatRoomEntity): ChatRoomResponse {
    return {
      id: room.id,
      title: room.title,
      description: room.description,
      userId: room.userId,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    };
  }

  private mapConversationToResponse(
    conversation: ChatConversationEntity,
    citationReferences?: Record<number, { url: string; title?: string }>
  ): ChatConversationResponse {
    return {
      id: conversation.id,
      chatroomId: conversation.chatroomId,
      role: conversation.role,
      content: conversation.content,
      actionType: conversation.actionType,
      choices: conversation.choices,
      selectedChoices: conversation.selectedChoices,
      options: conversation.options,
      disabled: conversation.disabled,
      title: conversation.title,
      hasInput: conversation.hasInput,
      responseToConversationId: conversation.responseToConversationId,
      category: conversation.category,
      toolCalls: conversation.toolCalls,
      metadata: conversation.metadata,
      ...(citationReferences && { citationReferences }),
      createdAt: conversation.createdAt,
    };
  }
}

export const chatService = new ChatService();
