import logger from "@/config/logger";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../../src/route/pushNotification/route";

beforeAll(() => {
  logger.level = "silent";
});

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

vi.mock("../../../src/lib/auth", () => ({
  betterAuth: {
    api: {},
  },
  expiresIn: 3600,
}));

vi.mock("../../../src/service/pushNotificationService", () => ({
  pushNotificationService: {
    getSubscriptionsByUserId: vi.fn(),
    addSubscription: vi.fn(),
    removeSubscription: vi.fn(),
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

describe("Push Notification Route", () => {
  const mockUserId = "775A901B-C1EB-49EE-BB73-47726C727A63";
  const mockEndpoint = "https://fcm.googleapis.com/fcm/send/test123";
  const mockSubscription = {
    id: "sub-id",
    userId: mockUserId,
    endpoint: mockEndpoint,
    p256dh: "BNJxwH...",
    auth: "tBH...",
    userAgent: "test-agent",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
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

  describe("GET /api/push/subscribe", () => {
    it("should return 200 with subscriptions", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(
        pushNotificationService.getSubscriptionsByUserId
      ).mockResolvedValue([mockSubscription]);

      const res = await app.request("/api/push/subscribe", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.subscriptions).toBe(1);
      expect(body.endpoints).toContain(mockEndpoint);
    });

    it("should return 200 with empty subscriptions", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(
        pushNotificationService.getSubscriptionsByUserId
      ).mockResolvedValue([]);

      const res = await app.request("/api/push/subscribe", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.subscriptions).toBe(0);
      expect(body.endpoints).toEqual([]);
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/api/push/subscribe", { method: "GET" });
      expect(res.status).toBe(401);
    });

    it("should return 500 on service error", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(
        pushNotificationService.getSubscriptionsByUserId
      ).mockRejectedValue(new Error("Service error"));

      const res = await app.request("/api/push/subscribe", {
        method: "GET",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(500);
    });
  });

  describe("POST /api/push/subscribe", () => {
    it("should subscribe and return 200", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(pushNotificationService.addSubscription).mockResolvedValue();

      const res = await app.request("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          endpoint: mockEndpoint,
          keys: {
            p256dh: "BNJxwH...",
            auth: "tBH...",
          },
          userAgent: "test-agent",
        }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.message).toBe(
        "Successfully subscribed to push notifications"
      );
      expect(pushNotificationService.addSubscription).toHaveBeenCalledWith(
        {
          endpoint: mockEndpoint,
          keys: {
            p256dh: "BNJxwH...",
            auth: "tBH...",
          },
          userId: mockUserId,
        },
        "test-agent"
      );
    });

    it("should subscribe without userAgent and return 200", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(pushNotificationService.addSubscription).mockResolvedValue();

      const res = await app.request("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          endpoint: mockEndpoint,
          keys: {
            p256dh: "BNJxwH...",
            auth: "tBH...",
          },
        }),
      });

      expect(res.status).toBe(200);
      expect(pushNotificationService.addSubscription).toHaveBeenCalledWith(
        {
          endpoint: mockEndpoint,
          keys: {
            p256dh: "BNJxwH...",
            auth: "tBH...",
          },
          userId: mockUserId,
        },
        undefined
      );
    });

    it("should return 401 without auth", async () => {
      const res = await app.request("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: mockEndpoint,
          keys: { p256dh: "test", auth: "test" },
        }),
      });
      expect(res.status).toBe(401);
    });

    it("should return 400 on service error", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(pushNotificationService.addSubscription).mockRejectedValue(
        new Error("Invalid subscription")
      );

      const res = await app.request("/api/push/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          endpoint: mockEndpoint,
          keys: {
            p256dh: "BNJxwH...",
            auth: "tBH...",
          },
        }),
      });

      expect(res.status).toBe(400);
    });
  });

  describe("DELETE /api/push/subscribe/{endpoint}", () => {
    it("should unsubscribe and return 200", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(
        pushNotificationService.getSubscriptionsByUserId
      ).mockResolvedValue([mockSubscription]);
      vi.mocked(pushNotificationService.removeSubscription).mockResolvedValue();

      const encodedEndpoint = encodeURIComponent(mockEndpoint);
      const res = await app.request(`/api/push/subscribe/${encodedEndpoint}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.message).toBe(
        "Successfully unsubscribed from push notifications"
      );
      expect(pushNotificationService.removeSubscription).toHaveBeenCalledWith(
        mockEndpoint
      );
    });

    it("should return 401 without auth", async () => {
      const encodedEndpoint = encodeURIComponent(mockEndpoint);
      const res = await app.request(`/api/push/subscribe/${encodedEndpoint}`, {
        method: "DELETE",
      });
      expect(res.status).toBe(401);
    });

    it("should return 404 when subscription not found", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(
        pushNotificationService.getSubscriptionsByUserId
      ).mockResolvedValue([]);

      const encodedEndpoint = encodeURIComponent(mockEndpoint);
      const res = await app.request(`/api/push/subscribe/${encodedEndpoint}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(404);
    });

    it("should return 404 when subscription belongs to different user", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(
        pushNotificationService.getSubscriptionsByUserId
      ).mockResolvedValue([
        {
          ...mockSubscription,
          endpoint: "different-endpoint",
        },
      ]);

      const encodedEndpoint = encodeURIComponent(mockEndpoint);
      const res = await app.request(`/api/push/subscribe/${encodedEndpoint}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(404);
    });

    it("should return 500 on service error", async () => {
      const { pushNotificationService } = await import(
        "../../../src/service/pushNotificationService"
      );
      vi.mocked(
        pushNotificationService.getSubscriptionsByUserId
      ).mockResolvedValue([mockSubscription]);
      vi.mocked(pushNotificationService.removeSubscription).mockRejectedValue(
        new Error("Service error")
      );

      const encodedEndpoint = encodeURIComponent(mockEndpoint);
      const res = await app.request(`/api/push/subscribe/${encodedEndpoint}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      });

      expect(res.status).toBe(500);
    });
  });
});
