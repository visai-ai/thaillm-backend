import logger from "@/config/logger";
import { AppError } from "@/util/error";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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
    smtp: {
      host: "localhost",
      port: 1025,
      user: "",
      pass: "",
      fromName: "Test",
      mailFrom: "test@test.com",
      useTLS: false,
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
    smtp: {
      host: "localhost",
      port: 1025,
      user: "",
      pass: "",
      fromName: "Test",
      mailFrom: "test@test.com",
      useTLS: false,
    },
  },
}));

vi.mock("../../../src/lib/auth", () => ({
  betterAuth: {},
  expiresIn: 3600,
}));

vi.mock("../../../src/service/pushNotificationService", () => ({
  pushNotificationService: {
    sendNotification: vi.fn(),
    sendNotificationToUser: vi.fn(),
  },
}));

vi.mock("@/mq/publisher", () => ({
  RabbitPublisher: vi.fn().mockImplementation(() => ({
    connect: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
  })),
}));

vi.mock("@/publisher/emailTemplateSenderPublisher", () => ({
  emailTemplateSenderPublisherInstance: {
    connect: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
  },
}));

vi.mock("../../../src/service/userService", () => ({
  userService: {
    acceptTermsOfUse: vi.fn(),
    deleteUser: vi.fn(),
    updateUser: vi.fn(),
    getAllUsersPaginated: vi.fn(),
    setUserActive: vi.fn(),
    getUserSetting: vi.fn(),
    upsertUserSetting: vi.fn(),
  },
}));

vi.mock("../../../src/service/authService", () => ({
  authService: {
    validateSession: vi.fn(),
  },
}));

vi.mock("../../../src/repository/SessionRepository", () => ({
  sessionRepository: {
    findByTokenWithUser: vi.fn(),
  },
}));

vi.mock("../../../src/util/authUtils", () => ({
  extractTokenFromHeaders: (c: any) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return null;
    }
    return authHeader.replace("Bearer ", "");
  },
}));

vi.mock("../../../src/middleware/auth", async () => {
  const mockAuthRequired = async (c: any, next: any) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return c.json(
        { error: "Authorization required", code: "AUTHORIZATION_REQUIRED" },
        401
      );
    }

    const token = authHeader.replace("Bearer ", "");

    const { authService } = await import("../../../src/service/authService");
    const validation = await authService.validateSession(token);

    if (!validation || !validation.user) {
      return c.json({ error: "Invalid token", code: "INVALID_TOKEN" }, 401);
    }

    if (validation.user.isActive === false) {
      return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
    }

    c.set("user", validation.user);
    await next();
  };

  return {
    authRequired: mockAuthRequired,
    apiKeyRequired: vi.fn(async (c: any, next: any) => await next()),
  };
});

// Import after mocks
import { userService } from "@/service";
import app from "../../../src/route/user/route";

describe("User Route", () => {
  const mockID = "775A901B-C1EB-49EE-BB73-47726C727A63";
  const mockUser = {
    id: mockID,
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
  };

  beforeEach(async () => {
    // Reset all mocks before each test
    vi.clearAllMocks();

    // Mock successful authentication by default
    const { authService } = await import("../../../src/service/authService");
    vi.mocked(authService.validateSession).mockResolvedValue({
      session: {
        id: "session-id",
        userId: mockID,
        token: "valid-token",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        isValid: true,
        ipAddress: "127.0.0.1",
        userAgent: "test-agent",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      user: mockUser,
    });
  });

  describe(`POST /users/${mockID}/set-active`, () => {
    it("should return 200 and updated user when admin sets active status", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue({
        session: {
          id: "session-id",
          userId: mockID,
          token: "valid-token",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          isValid: true,
          ipAddress: "127.0.0.1",
          userAgent: "test-agent",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: { ...mockUser, roles: ["admin"] },
      });

      const updatedUser = {
        id: mockID,
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        roles: ["user"],
        isActive: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        verifiedAt: null,
        acceptTermOfUseAt: null,
      };

      vi.mocked(userService.setUserActive).mockResolvedValue(
        updatedUser as any
      );

      const response = await app.request(`/users/${mockID}/set-active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ isActive: false }),
      });

      expect(response.status).toBe(200);
      const json = await response.json();
      expect(json.isActive).toBe(false);
    });

    it("should return 400 when body is invalid", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue({
        session: {
          id: "session-id",
          userId: mockID,
          token: "valid-token",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          isValid: true,
          ipAddress: "127.0.0.1",
          userAgent: "test-agent",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: { ...mockUser, roles: ["admin"] },
      });

      const response = await app.request(`/users/${mockID}/set-active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        // missing body or invalid
        body: JSON.stringify({}),
      });

      expect(response.status).toBe(400);
    });

    it("should return 403 when non-admin attempts to set active status", async () => {
      const response = await app.request(`/users/${mockID}/set-active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ isActive: true }),
      });
      expect(response.status).toBe(403);
    });

    it("should return 404 when user not found", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue({
        session: {
          id: "session-id",
          userId: mockID,
          token: "valid-token",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          isValid: true,
          ipAddress: "127.0.0.1",
          userAgent: "test-agent",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: { ...mockUser, roles: ["admin"] },
      });

      vi.mocked(userService.setUserActive).mockResolvedValue(null as any);

      const response = await app.request(`/users/${mockID}/set-active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ isActive: true }),
      });

      expect(response.status).toBe(404);
    });

    it("should return 401 when no authorization header provided", async () => {
      const response = await app.request(`/users/${mockID}/set-active`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      });

      expect(response.status).toBe(401);
    });

    it("should return 401 when invalid token provided", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue(null as any);

      const response = await app.request(`/users/${mockID}/set-active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invalid-token",
        },
        body: JSON.stringify({ isActive: true }),
      });

      expect(response.status).toBe(401);
    });

    it("should return 500 when service throws", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue({
        session: {
          id: "session-id",
          userId: mockID,
          token: "valid-token",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          isValid: true,
          ipAddress: "127.0.0.1",
          userAgent: "test-agent",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: { ...mockUser, roles: ["admin"] },
      });

      vi.mocked(userService.setUserActive).mockRejectedValue(
        new Error("Database error")
      );

      const response = await app.request(`/users/${mockID}/set-active`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ isActive: false }),
      });

      expect(response.status).toBe(500);
    });
  });

  describe(`POST /users/${mockID}/accept-terms`, () => {
    it("should return 200 on successful terms acceptance", async () => {
      const mockDate = new Date();
      const mockResponse = {
        id: mockID,
        email: `test@example.com`,
        firstName: "John",
        lastName: "Doe",
        roles: ["user"],
        isActive: true,
        createdAt: mockDate.toISOString(),
        updatedAt: mockDate.toISOString(),
        verifiedAt: mockDate.toISOString(),
        acceptTermOfUseAt: mockDate.toISOString(),
        dob: null,
        gender: null,
        phone: null,
      };

      vi.mocked(userService.acceptTermsOfUse).mockResolvedValue(mockResponse);

      const response = await app.request(`/users/${mockID}/accept-terms`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData.id).toBe(mockID);
      expect(responseData.acceptTermOfUseAt).toBe(mockDate.toISOString());
    });

    it("should return 404 when user not found", async () => {
      vi.mocked(userService.acceptTermsOfUse).mockResolvedValue(null);

      const response = await app.request(`/users/${mockID}/accept-terms`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(404);
    });

    it("should return 500 on server error", async () => {
      vi.mocked(userService.acceptTermsOfUse).mockRejectedValue(
        new Error("Database error")
      );

      const response = await app.request(`/users/${mockID}/accept-terms`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(500);
    });
  });

  describe(`DELETE /users/${mockID}`, () => {
    it("should return 200 on successful user deletion", async () => {
      const mockDate = new Date();
      const mockResponse = {
        id: mockID,
        email: `test@example.com`,
        firstName: "John",
        lastName: "Doe",
        roles: ["user"],
        isActive: true,
        createdAt: mockDate.toISOString(),
        updatedAt: mockDate.toISOString(),
        verifiedAt: mockDate.toISOString(),
        acceptTermOfUseAt: mockDate.toISOString(),
      };

      vi.mocked(userService.deleteUser).mockResolvedValue(mockResponse);

      const response = await app.request(`/users/${mockID}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData.message).toBe("User deleted successfully");
    });

    it("should return 403 when user tries to delete another user", async () => {
      const differentUserID = "12345678-1234-1234-1234-123456789012";

      vi.mocked(userService.deleteUser).mockRejectedValue(AppError.FORBIDDEN);

      const response = await app.request(`/users/${differentUserID}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(403);
    });

    it("should return 404 when user not found", async () => {
      vi.mocked(userService.deleteUser).mockResolvedValue(null);

      const response = await app.request(`/users/${mockID}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(404);
    });

    it("should return 401 when no authorization header provided", async () => {
      const response = await app.request(`/users/${mockID}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      expect(response.status).toBe(401);
    });

    it("should return 401 when invalid token provided", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue(null);

      const response = await app.request(`/users/${mockID}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invalid-token",
        },
      });

      expect(response.status).toBe(401);
    });

    it("should return 500 on internal server error", async () => {
      vi.mocked(userService.deleteUser).mockRejectedValue(
        new Error("Database error")
      );

      const response = await app.request(`/users/${mockID}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(500);
    });
  });

  describe(`PUT /users/${mockID}`, () => {
    it("should return 200 on successful user update", async () => {
      const mockDate = new Date();
      const mockResponse = {
        id: mockID,
        email: "test@example.com",
        firstName: "Jane",
        lastName: "Smith",
        roles: ["user"],
        isActive: true,
        createdAt: mockDate.toISOString(),
        updatedAt: mockDate.toISOString(),
        verifiedAt: mockDate.toISOString(),
        acceptTermOfUseAt: mockDate.toISOString(),
      };

      vi.mocked(userService.updateUser).mockResolvedValue(mockResponse);

      const updateData = {
        firstName: "Jane",
        lastName: "Smith",
        phone: "123-456-7890",
        dob: "1990-01-01",
        gender: "female",
      };

      const response = await app.request(`/users/${mockID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify(updateData),
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData.firstName).toBe("Jane");
      expect(responseData.lastName).toBe("Smith");
    });

    it("should return 400 when request body is invalid", async () => {
      const invalidData = {
        personalInfo: {
          age: 999,
        },
      };

      const response = await app.request(`/users/${mockID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify(invalidData),
      });

      expect(response.status).toBe(400);
    });

    it("should return 403 when user tries to update another user", async () => {
      const differentUserID = "12345678-1234-1234-1234-123456789012";
      const updateData = {
        firstName: "Jane",
        lastName: "Smith",
        phone: "123-456-7890",
        dob: "1990-01-01",
        gender: "female",
      };

      vi.mocked(userService.updateUser).mockRejectedValue(AppError.FORBIDDEN);

      const response = await app.request(`/users/${differentUserID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify(updateData),
      });

      expect(response.status).toBe(403);
    });

    it("should return 404 when user not found", async () => {
      vi.mocked(userService.updateUser).mockResolvedValue(null);

      const updateData = {
        firstName: "Jane",
        lastName: "Smith",
        phone: "123-456-7890",
        dob: "1990-01-01",
        gender: "female",
      };

      const response = await app.request(`/users/${mockID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify(updateData),
      });

      expect(response.status).toBe(404);
    });

    it("should return 401 when no authorization header provided", async () => {
      const updateData = {
        firstName: "Jane",
        lastName: "Smith",
        phone: "123-456-7890",
        dob: "1990-01-01",
        gender: "female",
      };

      const response = await app.request(`/users/${mockID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateData),
      });

      expect(response.status).toBe(401);
    });

    it("should return 401 when invalid token provided", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue(null);

      const updateData = {
        firstName: "Jane",
        lastName: "Smith",
      };

      const response = await app.request(`/users/${mockID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invalid-token",
        },
        body: JSON.stringify(updateData),
      });

      expect(response.status).toBe(401);
    });

    it("should return 500 on internal server error", async () => {
      vi.mocked(userService.updateUser).mockRejectedValue(
        new Error("Database error")
      );

      const updateData = {
        firstName: "Jane",
        lastName: "Smith",
        phone: "123-456-7890",
        dob: "1990-01-01",
        gender: "female",
      };

      const response = await app.request(`/users/${mockID}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify(updateData),
      });

      expect(response.status).toBe(500);
    });
  });

  describe("GET /users (admin only)", () => {
    it("should return 200 and paginated list when admin", async () => {
      const { authService } = await import("../../../src/service/authService");
      // Make the authenticated user an admin for this test
      vi.mocked(authService.validateSession).mockResolvedValue({
        session: {
          id: "session-id",
          userId: mockID,
          token: "valid-token",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          isValid: true,
          ipAddress: "127.0.0.1",
          userAgent: "test-agent",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: { ...mockUser, roles: ["admin"] },
      });

      const mockResult = {
        list: [
          {
            id: mockID,
            email: "admin@example.com",
            firstName: "Admin",
            lastName: "User",
            roles: ["admin"],
            isActive: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            verifiedAt: null,
            acceptTermOfUseAt: null,
          },
        ],
        pagination: {
          page: 2,
          limit: 10,
          totalItems: 25,
          totalPages: 3,
          hasNextPage: true,
          hasPrevPage: true,
        },
      };

      vi.mocked(userService.getAllUsersPaginated).mockResolvedValue(mockResult);

      const response = await app.request(`/users?page=2&limit=10`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(200);
      const json = await response.json();
      expect(json.list).toHaveLength(1);
      expect(json.pagination.page).toBe(2);
      expect(json.pagination.limit).toBe(10);
      expect(userService.getAllUsersPaginated).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          limit: 10,
        })
      );
    });

    it("should apply default pagination when no query provided", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue({
        session: {
          id: "session-id",
          userId: mockID,
          token: "valid-token",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          isValid: true,
          ipAddress: "127.0.0.1",
          userAgent: "test-agent",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: { ...mockUser, roles: ["admin"] },
      });

      const mockResult = {
        list: [],
        pagination: {
          page: 1,
          limit: 20,
          totalItems: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };

      vi.mocked(userService.getAllUsersPaginated).mockResolvedValue(mockResult);

      const response = await app.request(`/users`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(200);
      await response.json();
      expect(userService.getAllUsersPaginated).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          limit: 20,
        })
      );
    });

    it("should return 403 when user is not admin", async () => {
      // Default mock user has roles ["user"] from beforeEach
      const response = await app.request(`/users`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });
      expect(response.status).toBe(403);
    });

    it("should return 401 when no authorization header provided", async () => {
      const response = await app.request(`/users`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      expect(response.status).toBe(401);
    });

    it("should pass search query to service when provided", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue({
        session: {
          id: "session-id",
          userId: mockID,
          token: "valid-token",
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          isValid: true,
          ipAddress: "127.0.0.1",
          userAgent: "test-agent",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        user: { ...mockUser, roles: ["admin"] },
      });

      const mockResult = {
        list: [],
        pagination: {
          page: 1,
          limit: 10,
          totalItems: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };

      vi.mocked(userService.getAllUsersPaginated).mockResolvedValue(mockResult);

      const response = await app.request(`/users?page=1&limit=10&search=john`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(200);
      await response.json();
      expect(userService.getAllUsersPaginated).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 10, search: "john" })
      );
    });
  });

  describe("GET /users/setting", () => {
    it("should return 200 and user settings on successful request", async () => {
      const mockSetting = {
        id: "setting-id",
        userId: mockID,
        enableEmailNotification: true,
        updatedAt: new Date().toISOString(),
      };

      vi.mocked(userService.getUserSetting).mockResolvedValue(mockSetting);

      const response = await app.request("/users/setting", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData.userId).toBe(mockID);
      expect(responseData.enableEmailNotification).toBe(true);
      expect(userService.getUserSetting).toHaveBeenCalledWith(mockID);
    });

    it("should return default settings when no settings exist", async () => {
      const mockDefaultSetting = {
        id: "",
        userId: mockID,
        enableEmailNotification: false,
        updatedAt: "",
      };

      vi.mocked(userService.getUserSetting).mockResolvedValue(
        mockDefaultSetting
      );

      const response = await app.request("/users/setting", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData.userId).toBe(mockID);
      expect(responseData.enableEmailNotification).toBe(false);
    });

    it("should return 401 when no authorization header provided", async () => {
      const response = await app.request("/users/setting", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      expect(response.status).toBe(401);
    });

    it("should return 401 when invalid token provided", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue(null);

      const response = await app.request("/users/setting", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invalid-token",
        },
      });

      expect(response.status).toBe(401);
    });

    it("should return 500 on server error", async () => {
      vi.mocked(userService.getUserSetting).mockRejectedValue(
        new Error("Database error")
      );

      const response = await app.request("/users/setting", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(500);
    });
  });

  describe("PUT /users/setting", () => {
    it("should return 200 and updated settings on successful upsert", async () => {
      const mockUpdatedSetting = {
        id: "setting-id",
        userId: mockID,
        enableEmailNotification: true,
        updatedAt: new Date().toISOString(),
      };

      vi.mocked(userService.upsertUserSetting).mockResolvedValue(undefined);
      vi.mocked(userService.getUserSetting).mockResolvedValue(
        mockUpdatedSetting
      );

      const response = await app.request("/users/setting", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          enableEmailNotification: true,
        }),
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData.userId).toBe(mockID);
      expect(responseData.enableEmailNotification).toBe(true);
      expect(userService.upsertUserSetting).toHaveBeenCalledWith(mockID, {
        enableEmailNotification: true,
      });
      expect(userService.getUserSetting).toHaveBeenCalledWith(mockID);
    });

    it("should return 200 when disabling email notifications", async () => {
      const mockUpdatedSetting = {
        id: "setting-id",
        userId: mockID,
        enableEmailNotification: false,
        updatedAt: new Date().toISOString(),
      };

      vi.mocked(userService.upsertUserSetting).mockResolvedValue(undefined);
      vi.mocked(userService.getUserSetting).mockResolvedValue(
        mockUpdatedSetting
      );

      const response = await app.request("/users/setting", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          enableEmailNotification: false,
        }),
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData.enableEmailNotification).toBe(false);
    });

    it("should return 200 when body is empty (optional fields)", async () => {
      const mockSetting = {
        id: "setting-id",
        userId: mockID,
        enableEmailNotification: false,
        updatedAt: new Date().toISOString(),
      };

      vi.mocked(userService.upsertUserSetting).mockResolvedValue(undefined);
      vi.mocked(userService.getUserSetting).mockResolvedValue(mockSetting);

      const response = await app.request("/users/setting", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({}),
      });

      expect(response.status).toBe(200);
      expect(userService.upsertUserSetting).toHaveBeenCalledWith(mockID, {});
    });

    it("should return 401 when no authorization header provided", async () => {
      const response = await app.request("/users/setting", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          enableEmailNotification: true,
        }),
      });

      expect(response.status).toBe(401);
    });

    it("should return 401 when invalid token provided", async () => {
      const { authService } = await import("../../../src/service/authService");
      vi.mocked(authService.validateSession).mockResolvedValue(null);

      const response = await app.request("/users/setting", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invalid-token",
        },
        body: JSON.stringify({
          enableEmailNotification: true,
        }),
      });

      expect(response.status).toBe(401);
    });

    it("should return 500 on server error during upsert", async () => {
      vi.mocked(userService.upsertUserSetting).mockRejectedValue(
        new Error("Database error")
      );

      const response = await app.request("/users/setting", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          enableEmailNotification: true,
        }),
      });

      expect(response.status).toBe(500);
    });

    it("should return 500 on server error during get after upsert", async () => {
      vi.mocked(userService.upsertUserSetting).mockResolvedValue(undefined);
      vi.mocked(userService.getUserSetting).mockRejectedValue(
        new Error("Database error")
      );

      const response = await app.request("/users/setting", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          enableEmailNotification: true,
        }),
      });

      expect(response.status).toBe(500);
    });
  });
});
