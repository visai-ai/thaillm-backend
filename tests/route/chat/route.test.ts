import logger from "@/config/logger";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../../src/route/chat/route";

beforeAll(() => {
  logger.level = "silent";
});

vi.mock("../../../src/config/appConfig", () => ({
  default: {
    appBaseURL: "http://localhost:3001",
    frontendBaseURL: "http://localhost:3000",
    google: {
      clientId: "test-client-id",
      clientSecret: "test-client-secret",
    },
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
    smtp: {
      host: "localhost",
      port: 1025,
      user: "",
      pass: "",
      fromName: "Test",
      mailFrom: "test@test.com",
      useTLS: false,
    },
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
  appConfig: {
    appBaseURL: "http://localhost:3001",
    frontendBaseURL: "http://localhost:3000",
    google: {
      clientId: "test-client-id",
      clientSecret: "test-client-secret",
    },
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
    smtp: {
      host: "localhost",
      port: 1025,
      user: "",
      pass: "",
      fromName: "Test",
      mailFrom: "test@test.com",
      useTLS: false,
    },
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
}));

vi.mock("../../../src/lib/auth", () => ({
  betterAuth: {
    api: {},
  },
  expiresIn: 3600,
}));

vi.mock("../../../src/service/pushNotificationService", () => ({
  pushNotificationService: {
    sendNotification: vi.fn(),
    sendNotificationToUser: vi.fn(),
  },
}));

vi.mock("../../../src/service/chatService", () => ({
  chatService: {
    createChatRoom: vi.fn(),
    getChatRooms: vi.fn(),
    getChatRoomById: vi.fn(),
    getConversations: vi.fn(),
    upsertConversation: vi.fn(),
    softDeleteChatRoom: vi.fn(),
    getConversationStatsByCategory: vi.fn(),
  },
}));

vi.mock("../../../src/repository/chatRoomRepository", () => ({
  chatRoomRepository: {
    findById: vi.fn(),
    create: vi.fn(),
    findByUserId: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../../../src/util/chatStream", () => ({
  handleChatStream: vi.fn(
    async (stream, prompt, chatroomId, responseToConversationId, user) => {
      // Mock SSE stream - try different methods
      try {
        if (stream && typeof stream.writeSSE === "function") {
          await stream.writeSSE({
            data: JSON.stringify({ content: "test response" }),
          });
        } else if (stream && typeof stream.write === "function") {
          await stream.write({
            data: JSON.stringify({ content: "test response" }),
          });
        }
      } catch (e) {
        // Ignore stream errors in tests
      }
    }
  ),
}));

// Mock messages as a mutable array - must be inside factory to avoid hoisting issues
vi.mock("../../../src/util/ai", () => {
  const mockMessages: any[] = [];
  return {
    messages: mockMessages,
  };
});

vi.mock("../../../src/util/idgen", () => ({
  generateUUIDv7: vi.fn(() => "generated-uuid-v7"),
}));

vi.mock("../../../src/publisher/chatConversationPublisher", () => ({
  chatConversationPublisherInstance: {
    publish: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("../../../src/service/authService", () => ({
  authService: {
    validateSession: vi.fn(),
  },
}));

// Mock middleware FIRST before route imports to prevent hoisting issues
vi.mock("../../../src/middleware/auth", () => {
  const mockAuthRequired = async (c: any, next: any) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return c.json({ message: "Unauthorized" }, 401);
    }
    // Check for admin token to set admin role
    const isAdmin = authHeader === "Bearer admin-token";
    c.set("user", {
      id: "775A901B-C1EB-49EE-BB73-47726C727A63",
      email: isAdmin ? "admin@example.com" : "test@example.com",
      firstName: "John",
      lastName: "Doe",
      name: "John Doe",
      roles: isAdmin ? ["admin"] : ["user"],
      isActive: true,
      emailVerified: true,
      verifiedAt: new Date().toISOString(),
      acceptTermOfUseAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    await next();
  };
  return {
    authRequired: mockAuthRequired,
    apiKeyRequired: vi.fn(async (c: any, next: any) => await next()),
  };
});

describe("Chat Route", () => {
  const mockUserId = "775A901B-C1EB-49EE-BB73-47726C727A63";
  const mockChatRoomId = "123e4567-e89b-12d3-a456-426614174000";
  const mockConversationId = "123e4567-e89b-12d3-a456-426614174001";

  const mockChatRoom = {
    id: mockChatRoomId,
    title: "Test Chat Room",
    description: "Test description",
    userId: mockUserId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockConversation = {
    id: mockConversationId,
    chatroomId: mockChatRoomId,
    role: "user",
    content: "Test message",
    disabled: false,
    hasInput: true,
    createdAt: new Date().toISOString(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const { authService } = await import("../../../src/service/authService");
    vi.mocked(authService.validateSession).mockResolvedValue({
      session: {
        id: "session-id",
        userId: mockUserId,
        token: "valid-token",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        isValid: true,
        ipAddress: "127.0.0.1",
        userAgent: "test-agent",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      user: {
        id: mockUserId,
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        name: "John Doe",
        roles: ["user"],
        emailVerified: true,
        isActive: true,
        verifiedAt: new Date().toISOString(),
        acceptTermOfUseAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  });

  describe("POST /chat/ai", () => {
    it("should return SSE stream for chat", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.upsertConversation).mockResolvedValue();

      const res = await app.request("/chat/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          prompt: "Hello",
          chatroomId: mockChatRoomId,
        }),
      });

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/event-stream");
    });

    it("should return 400 when chatroomId missing", async () => {
      const res = await app.request("/chat/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          prompt: "Hello",
        }),
      });

      expect(res.status).toBe(400);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/chat/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "Hello",
          chatroomId: mockChatRoomId,
        }),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("POST /chat/rooms", () => {
    it("should create chat room and return 201", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.createChatRoom).mockResolvedValue(mockChatRoom);

      const res = await app.request("/chat/rooms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          title: "Test Chat Room",
          description: "Test description",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe(mockChatRoomId);
    });

    it("should return 400 when body invalid", async () => {
      // CreateChatRoomSchema has all optional fields, so we need to test with invalid data
      // Test with invalid UUID for id field
      const res = await app.request("/chat/rooms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ id: "invalid-uuid" }),
      });

      expect(res.status).toBe(400);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/chat/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Test" }),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /chat/rooms", () => {
    it("should return 200 with chat rooms", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.getChatRooms).mockResolvedValue([mockChatRoom]);

      const res = await app.request("/chat/rooms", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body[0].id).toBe(mockChatRoomId);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/chat/rooms", { method: "GET" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /chat/rooms/:id/conversations", () => {
    it("should return 200 with conversations", async () => {
      const { chatRoomRepository } = await import(
        "../../../src/repository/chatRoomRepository"
      );
      const { chatService } = await import("../../../src/service/chatService");

      // Mock repository to return a room owned by the user
      vi.mocked(chatRoomRepository.findById).mockResolvedValue({
        id: mockChatRoomId,
        userId: mockUserId,
        title: "Test Room",
        description: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      } as any);

      vi.mocked(chatService.getConversations).mockResolvedValue([
        mockConversation,
      ]);

      const res = await app.request(
        `/chat/rooms/${mockChatRoomId}/conversations`,
        {
          method: "GET",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request(
        `/chat/rooms/${mockChatRoomId}/conversations`,
        { method: "GET" }
      );
      expect(res.status).toBe(401);
    });
  });

  describe("PUT /chat/conversations", () => {
    it("should create conversation and return 201", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.getChatRoomById).mockResolvedValue({
        id: mockChatRoomId,
        userId: mockUserId,
        title: "Test Room",
        description: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      } as any);
      vi.mocked(chatService.upsertConversation).mockResolvedValue();

      const res = await app.request("/chat/conversations", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          chatroomId: mockChatRoomId,
          role: "user",
          content: "Test message",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("should update conversation and return 200", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.getChatRoomById).mockResolvedValue({
        id: mockChatRoomId,
        userId: mockUserId,
        title: "Test Room",
        description: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      } as any);
      vi.mocked(chatService.upsertConversation).mockResolvedValue();

      const res = await app.request("/chat/conversations", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          id: mockConversationId,
          chatroomId: mockChatRoomId,
          role: "user",
          content: "Updated message",
        }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("should return 400 when body invalid", async () => {
      const res = await app.request("/chat/conversations", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({}),
      });

      expect(res.status).toBe(400);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/chat/conversations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatroomId: mockChatRoomId,
          role: "user",
          content: "Test",
        }),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /chat/rooms/:id", () => {
    it("should delete chat room and return 200", async () => {
      const { chatRoomRepository } = await import(
        "../../../src/repository/chatRoomRepository"
      );
      const { chatService } = await import("../../../src/service/chatService");

      // Mock repository to return a room owned by the user
      vi.mocked(chatRoomRepository.findById).mockResolvedValue({
        id: mockChatRoomId,
        userId: mockUserId,
        title: "Test Room",
        description: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      } as any);
      vi.mocked(chatRoomRepository.delete).mockResolvedValue(true);

      vi.mocked(chatService.softDeleteChatRoom).mockResolvedValue(true);

      const res = await app.request(`/chat/rooms/${mockChatRoomId}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request(`/chat/rooms/${mockChatRoomId}`, {
        method: "DELETE",
      });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /chat/conversation-stats", () => {
    it("should return 200 with stats for admin", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      const mockStats = {
        success: true,
        data: [],
        total: 0,
        summary: {
          totalConversations: 0,
          categories: {},
        },
        timeRange: {},
      };
      vi.mocked(chatService.getConversationStatsByCategory).mockResolvedValue(
        mockStats
      );

      const res = await app.request("/chat/conversation-stats", {
        method: "GET",
        headers: { Authorization: "Bearer admin-token" },
      });

      expect(res.status).toBe(200);
    });

    it("should return 403 for non-admin user", async () => {
      const res = await app.request("/chat/conversation-stats", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      // Should be 403 since default mock user has roles: ["user"]
      expect(res.status).toBe(403);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/chat/conversation-stats", {
        method: "GET",
      });
      expect(res.status).toBe(401);
    });

    it("should return 400 for invalid query parameters", async () => {
      const res = await app.request(
        "/chat/conversation-stats?startTime=invalid&endTime=invalid",
        {
          method: "GET",
          headers: { Authorization: "Bearer admin-token" },
        }
      );

      expect(res.status).toBe(400);
    });

    it("should return 400 when startTime is after endTime", async () => {
      const future = new Date(Date.now() + 86400000).toISOString();
      const past = new Date(Date.now() - 86400000).toISOString();

      const res = await app.request(
        `/chat/conversation-stats?startTime=${future}&endTime=${past}`,
        {
          method: "GET",
          headers: { Authorization: "Bearer admin-token" },
        }
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("startTime must be before endTime");
    });

    it("should return 400 for invalid startTime format", async () => {
      const res = await app.request(
        "/chat/conversation-stats?startTime=not-a-date",
        {
          method: "GET",
          headers: { Authorization: "Bearer admin-token" },
        }
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("Invalid startTime format");
    });

    it("should return 400 for invalid endTime format", async () => {
      const res = await app.request(
        "/chat/conversation-stats?endTime=not-a-date",
        {
          method: "GET",
          headers: { Authorization: "Bearer admin-token" },
        }
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("Invalid endTime format");
    });
  });

  describe("GET /chat/rooms/:id/conversations error handling", () => {
    it("should return 404 when chat room not found", async () => {
      const { chatRoomRepository } = await import(
        "../../../src/repository/chatRoomRepository"
      );
      const { chatService } = await import("../../../src/service/chatService");
      const { ErrorResponse } = await import("../../../src/util/error");

      vi.mocked(chatRoomRepository.findById).mockResolvedValue(null);
      vi.mocked(chatService.getConversations).mockRejectedValue(
        new ErrorResponse({
          error: "Chat room not found",
          code: "NOT_FOUND",
          httpStatus: 404,
          details: [],
        })
      );

      const res = await app.request(
        `/chat/rooms/${mockChatRoomId}/conversations`,
        {
          method: "GET",
          headers: { Authorization: "Bearer valid-token" },
        }
      );

      expect(res.status).toBe(404);
    });

    it("should return 500 on service error", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.getChatRooms).mockRejectedValue(
        new Error("Database error")
      );

      const res = await app.request("/chat/rooms", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(500);
    });

    it("should return 500 when createChatRoom fails", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.createChatRoom).mockRejectedValue(
        new Error("Database error")
      );

      const res = await app.request("/chat/rooms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          title: "Test Chat Room",
          description: "Test description",
        }),
      });

      expect(res.status).toBe(500);
    });

    it("should return 500 when upsertConversation fails", async () => {
      const { chatService } = await import("../../../src/service/chatService");
      vi.mocked(chatService.getChatRoomById).mockResolvedValue({
        id: mockChatRoomId,
        userId: mockUserId,
        title: "Test Room",
        description: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      } as any);
      vi.mocked(chatService.upsertConversation).mockRejectedValue(
        new Error("Database error")
      );

      const res = await app.request("/chat/conversations", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          chatroomId: mockChatRoomId,
          role: "user",
          content: "Test message",
        }),
      });

      expect(res.status).toBe(500);
    });
  });
});
