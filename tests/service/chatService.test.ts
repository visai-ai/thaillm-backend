import { chatService } from "@/service/chatService";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/appConfig", () => ({
  default: {},
}));

vi.mock("@/publisher/chatConversationPublisher", () => ({
  chatConversationPublisherInstance: {
    publish: vi.fn(),
  },
}));

vi.mock("@/repository/chatRoomRepository", () => ({
  chatRoomRepository: {
    create: vi.fn(),
    findByUserId: vi.fn(),
    findById: vi.fn(),
    delete: vi.fn(),
    countByUserId: vi.fn(),
  },
}));

vi.mock("@/repository/chatConversationRepository", () => ({
  chatConversationRepository: {
    findByChatroomId: vi.fn(),
    softDeleteByChatroomId: vi.fn(),
    getConversationStatsByCategoryAndDate: vi.fn(),
    getConversationStatsByCategory: vi.fn(),
  },
}));

import { chatConversationPublisherInstance } from "@/publisher/chatConversationPublisher";
import { chatConversationRepository } from "@/repository/chatConversationRepository";
import { chatRoomRepository } from "@/repository/chatRoomRepository";

const mockChatRoom = {
  id: "room-1",
  userId: "user-1",
  title: "Test Chat",
  description: "Test Description",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const mockConversation = {
  id: "conv-1",
  chatroomId: "room-1",
  role: "user",
  content: "Hello",
  actionType: null,
  choices: null,
  selectedChoices: null,
  options: null,
  disabled: false,
  title: null,
  hasInput: false,
  responseToConversationId: null,
  category: null,
  toolCalls: null,
  createdAt: new Date().toISOString(),
};

describe("ChatService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createChatRoom", () => {
    it("should create a chat room with provided title", async () => {
      (chatRoomRepository.create as ReturnType<typeof vi.fn>).mockResolvedValue(
        {
          ...mockChatRoom,
          title: "My Chat Room",
        }
      );

      const result = await chatService.createChatRoom("user-1", {
        title: "My Chat Room",
        description: "Test Description",
        userId: "user-1",
      });

      expect(result.id).toBe("room-1");
      expect(result.title).toBe("My Chat Room");
      expect(chatRoomRepository.create).toHaveBeenCalled();
    });

    it("should auto-generate title when not provided", async () => {
      (
        chatRoomRepository.countByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue(2);
      (chatRoomRepository.create as ReturnType<typeof vi.fn>).mockResolvedValue(
        {
          ...mockChatRoom,
          title: "แชทใหม่ 3",
        }
      );

      const result = await chatService.createChatRoom("user-1", {
        userId: "user-1",
      });

      expect(result.title).toBe("แชทใหม่ 3");
    });
  });

  describe("getChatRooms", () => {
    it("should return chat rooms for a user", async () => {
      (
        chatRoomRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([mockChatRoom]);

      const result = await chatService.getChatRooms("user-1");

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("room-1");
      expect(chatRoomRepository.findByUserId).toHaveBeenCalledWith("user-1");
    });

    it("should return empty array when no rooms found", async () => {
      (
        chatRoomRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([]);

      const result = await chatService.getChatRooms("user-1");

      expect(result).toEqual([]);
    });
  });

  describe("upsertConversation", () => {
    it("should publish conversation to queue", async () => {
      (
        chatConversationPublisherInstance.publish as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await chatService.upsertConversation({
        chatroomId: "room-1",
        role: "user",
        content: "Hello",
      });

      expect(chatConversationPublisherInstance.publish).toHaveBeenCalledWith({
        type: "upsert",
        data: {
          chatroomId: "room-1",
          role: "user",
          content: "Hello",
        },
      });
    });
  });

  describe("getConversations", () => {
    it("should return conversations for a chat room", async () => {
      (
        chatRoomRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockChatRoom);
      (
        chatConversationRepository.findByChatroomId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([mockConversation]);

      const result = await chatService.getConversations("room-1", "user-1");

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("conv-1");
    });

    it("should filter out tool conversations", async () => {
      const toolConversation = {
        ...mockConversation,
        role: "tool",
        toolCalls: [
          {
            id: "tool-1",
            type: "function",
            function: { name: "test", arguments: "{}" },
          },
        ],
      };

      (
        chatRoomRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockChatRoom);
      (
        chatConversationRepository.findByChatroomId as ReturnType<typeof vi.fn>
      ).mockResolvedValue([mockConversation, toolConversation]);

      const result = await chatService.getConversations("room-1", "user-1");

      expect(result).toHaveLength(1);
      expect(result[0].role).not.toBe("tool");
    });

    it("should throw NOT_FOUND when chat room doesn't exist", async () => {
      (
        chatRoomRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      await expect(
        chatService.getConversations("room-1", "user-1")
      ).rejects.toThrow();
    });

    it("should throw FORBIDDEN when user doesn't own the chat room", async () => {
      (
        chatRoomRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockChatRoom,
        userId: "user-2",
      });

      await expect(
        chatService.getConversations("room-1", "user-1")
      ).rejects.toThrow();
    });
  });

  describe("softDeleteChatRoom", () => {
    it("should soft delete chat room and conversations", async () => {
      (
        chatRoomRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockChatRoom);
      (
        chatConversationRepository.softDeleteByChatroomId as ReturnType<
          typeof vi.fn
        >
      ).mockResolvedValue(undefined);
      (chatRoomRepository.delete as ReturnType<typeof vi.fn>).mockResolvedValue(
        true
      );

      const result = await chatService.softDeleteChatRoom("room-1", "user-1");

      expect(result).toBe(true);
      expect(
        chatConversationRepository.softDeleteByChatroomId
      ).toHaveBeenCalledWith("room-1");
      expect(chatRoomRepository.delete).toHaveBeenCalledWith("room-1");
    });

    it("should throw FORBIDDEN when user doesn't own the chat room", async () => {
      (
        chatRoomRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockChatRoom,
        userId: "user-2",
      });

      await expect(
        chatService.softDeleteChatRoom("room-1", "user-1")
      ).rejects.toThrow();
    });

    it("should throw FORBIDDEN when chat room doesn't exist", async () => {
      (
        chatRoomRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      await expect(
        chatService.softDeleteChatRoom("room-1", "user-1")
      ).rejects.toThrow();
    });
  });

  describe("getConversationStatsByCategory", () => {
    it("should return conversation statistics", async () => {
      const mockStatsByCategoryAndDate = [
        {
          category: "appointment",
          date: "2024-01-01",
          count: 10,
        },
      ];

      const mockStatsByCategory = [
        {
          category: "appointment",
          count: 10,
        },
      ];

      (
        chatConversationRepository.getConversationStatsByCategoryAndDate as ReturnType<
          typeof vi.fn
        >
      ).mockResolvedValue(mockStatsByCategoryAndDate);
      (
        chatConversationRepository.getConversationStatsByCategory as ReturnType<
          typeof vi.fn
        >
      ).mockResolvedValue(mockStatsByCategory);

      const result = await chatService.getConversationStatsByCategory(
        "2024-01-01",
        "2024-01-31"
      );

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.summary.totalConversations).toBe(10);
      expect(result.summary.categories).toHaveProperty("appointment");
    });

    it("should handle uncategorized conversations", async () => {
      const mockStatsByCategoryAndDate = [
        {
          category: null,
          date: "2024-01-01",
          count: 5,
        },
      ];

      const mockStatsByCategory = [
        {
          category: null,
          count: 5,
        },
      ];

      (
        chatConversationRepository.getConversationStatsByCategoryAndDate as ReturnType<
          typeof vi.fn
        >
      ).mockResolvedValue(mockStatsByCategoryAndDate);
      (
        chatConversationRepository.getConversationStatsByCategory as ReturnType<
          typeof vi.fn
        >
      ).mockResolvedValue(mockStatsByCategory);

      const result = await chatService.getConversationStatsByCategory();

      expect(result.summary.categories).toHaveProperty("uncategorized");
      expect(result.summary.categories.uncategorized).toBe(5);
    });

    it("should throw error when repository fails", async () => {
      (
        chatConversationRepository.getConversationStatsByCategoryAndDate as ReturnType<
          typeof vi.fn
        >
      ).mockRejectedValue(new Error("Database error"));

      await expect(
        chatService.getConversationStatsByCategory()
      ).rejects.toThrow("Failed to get conversation statistics");
    });
  });
});
