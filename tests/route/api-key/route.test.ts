import logger from "@/config/logger";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../../src/route/api-key/route";

beforeAll(() => {
  logger.level = "silent";
});

vi.mock("../../../src/lib/auth", () => ({
  betterAuth: {
    api: {},
  },
  expiresIn: 3600,
}));

vi.mock("../../../src/config/appConfig", () => ({
  default: {
    google: {
      clientId: "test-client-id",
      clientSecret: "test-client-secret",
    },
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
  appConfig: {
    google: {
      clientId: "test-client-id",
      clientSecret: "test-client-secret",
    },
    vapidPublicKey: "test-vapid-public-key",
    vapidPrivateKey: "test-vapid-private-key",
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
}));

vi.mock("../../../src/service/pushNotificationService", () => ({
  pushNotificationService: {
    sendNotification: vi.fn(),
    sendNotificationToUser: vi.fn(),
  },
}));

vi.mock("../../../src/service/apiKeyService", () => ({
  apiKeyService: {
    list: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    regenerate: vi.fn(),
    delete: vi.fn(),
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
    c.set("user", {
      id: "775A901B-C1EB-49EE-BB73-47726C727A63",
      email: "test@example.com",
      firstName: "John",
      lastName: "Doe",
      name: "John Doe",
      roles: ["user"],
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

describe("API Key Route", () => {
  const mockUserId = "775A901B-C1EB-49EE-BB73-47726C727A63";
  const mockApiKeyId = "123e4567-e89b-12d3-a456-426614174000";

  const mockApiKey = {
    id: mockApiKeyId,
    userId: mockUserId,
    name: "My Key",
    apiKey: "abc123",
    isActivated: true,
    usageLimit: 1000,
    limitPeriod: "day" as const,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    currentUsage: 0,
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

  describe("GET /api-keys", () => {
    it("should return 200 with paginated list", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.list).mockResolvedValue({
        data: [mockApiKey],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });

      const res = await app.request("/api-keys?page=1&limit=20", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data?.length).toBe(1);
      expect(body.pagination?.total).toBe(1);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/api-keys", { method: "GET" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api-keys/:id", () => {
    it("should return 200 with item", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.getById).mockResolvedValue(mockApiKey);

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe(mockApiKeyId);
    });

    it("should return 404 when not found", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.getById).mockResolvedValue(null);

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api-keys", () => {
    it("should create and return 200", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.create).mockResolvedValue(mockApiKey);

      const res = await app.request("/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ name: "My Key", isActivated: true }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.name).toBe("My Key");
    });

    it("should return 400 when body invalid", async () => {
      const res = await app.request("/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(400);
    });

    it("should return 400 when only usageLimit provided without limitPeriod", async () => {
      const res = await app.request("/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ name: "X", usageLimit: 10 }),
      });
      expect(res.status).toBe(400);
    });

    it("should return 400 when only limitPeriod provided without usageLimit", async () => {
      const res = await app.request("/api-keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ name: "X", limitPeriod: "day" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("PUT /api-keys/:id", () => {
    it("should update and return 200", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.update).mockResolvedValue({
        ...mockApiKey,
        name: "Updated",
      });

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ name: "Updated" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.name).toBe("Updated");
    });

    it("should return 400 when body invalid", async () => {
      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ usageLimit: -1 }),
      });
      expect(res.status).toBe(400);
    });

    it("should return 404 when not found", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.update).mockResolvedValue(null);

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ name: "Updated" }),
      });
      expect(res.status).toBe(404);
    });

    it("should return 400 when only usageLimit provided without limitPeriod", async () => {
      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ usageLimit: 10 }),
      });
      expect(res.status).toBe(400);
    });

    it("should return 400 when only limitPeriod provided without usageLimit", async () => {
      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ limitPeriod: "day" }),
      });
      expect(res.status).toBe(400);
    });

    it("should not allow updating another user's API key (404)", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.update).mockImplementation(
        async (_id: string, userId: string) => {
          expect(userId).toBe(mockUserId);
          // Simulate resource does not belong to this user
          return null;
        }
      );

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ name: "Hacker Try" }),
      });
      expect(res.status).toBe(404);
    });

    it("should clear usageLimit and limitPeriod when passing null", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.update).mockResolvedValue({
        ...mockApiKey,
        usageLimit: null,
        limitPeriod: null as any,
        currentUsage: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ usageLimit: null, limitPeriod: null }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.usageLimit).toBeNull();
      expect(body.limitPeriod).toBeNull();
    });

    it("should clear usageLimit and limitPeriod when passing empty string", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.update).mockResolvedValue({
        ...mockApiKey,
        usageLimit: null,
        limitPeriod: null as any,
        currentUsage: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ usageLimit: "", limitPeriod: "" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.usageLimit).toBeNull();
      expect(body.limitPeriod).toBeNull();
    });
  });

  describe("POST /api-keys/:id/regenerate", () => {
    it("should regenerate and return 200", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.regenerate).mockResolvedValue({
        ...mockApiKey,
        apiKey: "newkey",
      });

      const res = await app.request(`/api-keys/${mockApiKeyId}/regenerate`, {
        method: "POST",
        headers: { Authorization: "Bearer valid-token" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.apiKey).toBe("newkey");
    });

    it("should return 404 when not found", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.regenerate).mockResolvedValue(null);

      const res = await app.request(`/api-keys/${mockApiKeyId}/regenerate`, {
        method: "POST",
        headers: { Authorization: "Bearer valid-token" },
      });
      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api-keys/:id", () => {
    it("should delete and return 200", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.delete).mockResolvedValue(true);

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.message).toBe("API key deleted");
    });

    it("should return 404 when not found", async () => {
      const { apiKeyService } = await import(
        "../../../src/service/apiKeyService"
      );
      vi.mocked(apiKeyService.delete).mockResolvedValue(false);

      const res = await app.request(`/api-keys/${mockApiKeyId}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });
      expect(res.status).toBe(404);
    });
  });
});
