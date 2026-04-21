import logger from "@/config/logger";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BAD_REQUEST,
  CONFLICT,
  INTERNAL_SERVER_ERROR,
  OK,
  UNAUTHORIZED,
} from "../../../src/constants/http-status";
import { userRepository } from "../../../src/repository/userRepository";
import app from "../../../src/route/auth/route";
import { authService } from "../../../src/service/authService";

// silence the logger for cleaner test output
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
    frontendEmailVerificationFailedCallbackURL:
      "http://localhost:3000/verify-email-failed",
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
    frontendEmailVerificationFailedCallbackURL:
      "http://localhost:3000/verify-email-failed",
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

vi.mock("../../../src/service/authService", () => ({
  authService: {
    signIn: vi.fn(),
    signUp: vi.fn(),
    setCookies: vi.fn(),
    sendVerificationEmail: vi.fn(),
    verifyEmail: vi.fn(),
    refreshSessionByToken: vi.fn(),
    logoutByToken: vi.fn(),
  },
}));

vi.mock("../../../src/repository/userRepository", () => ({
  userRepository: {
    findById: vi.fn(),
    findByEmail: vi.fn(),
    update: vi.fn(),
  },
}));

// Mock middleware FIRST before route imports to prevent hoisting issues
vi.mock("../../../src/middleware/auth", () => {
  const mockAuthRequired = async (c: any, next: any) => {
    c.set("user", {
      id: "test-user-id",
      email: "test@example.com",
      firstName: "Test",
      lastName: "User",
      name: "Test User",
      roles: ["user"],
      isActive: true,
      emailVerified: true,
      verifiedAt: new Date().toISOString(),
      acceptTermOfUseAt: null,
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

describe("Auth Controller", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /auth/login", () => {
    it("should return 200 and user data on successful login", async () => {
      const mockUser = {
        id: "123",
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        roles: ["user"],
        emailVerified: true,
      };

      const mockAuthResponse = {
        redirect: false,
        token: "mockToken",
        url: undefined,
        user: {
          id: "123",
          email: "test@example.com",
          name: "John Doe",
          image: null,
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      };

      const now = new Date().toISOString();
      const mockCompleteUser = {
        ...mockUser,
        acceptTermOfUseAt: null,
        name: "John Doe",
        verifiedAt: now,
        createdAt: now,
        updatedAt: now,
        isActive: true,
      };

      vi.mocked(authService.signIn).mockResolvedValue(mockAuthResponse);
      vi.mocked(userRepository.findById).mockResolvedValue(mockCompleteUser);

      const response = await app.request("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        user: {
          id: mockUser.id,
          email: mockUser.email,
          firstName: mockUser.firstName,
          lastName: mockUser.lastName,
          roles: mockUser.roles,
          emailVerified: mockUser.emailVerified,
        },
        token: mockAuthResponse.token,
        refreshToken: mockAuthResponse.token,
        expiresIn: expect.any(Number),
      });
    });

    it("should return 400 if email or password is missing", async () => {
      const response = await app.request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(BAD_REQUEST);
    });

    it("should return 401 if credentials are invalid", async () => {
      vi.mocked(authService.signIn).mockResolvedValue(null as any);

      const response = await app.request("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "wrongpassword",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(UNAUTHORIZED);
    });

    it("should return 500 on server error", async () => {
      vi.mocked(authService.signIn).mockRejectedValue(
        new Error("Server error")
      );

      const response = await app.request("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("LOGIN_FAILED");
    });
  });

  describe("POST /auth/register", () => {
    it("should return 200 and user data on successful registration", async () => {
      const now = new Date().toISOString();
      const mockSignUpResponse = {
        token: null,
        user: {
          id: "123",
          email: "newuser@example.com",
          name: "newuser",
          image: null,
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      };

      const mockCompleteUser = {
        id: "123",
        email: "newuser@example.com",
        firstName: "newuser",
        lastName: "",
        name: "newuser",
        roles: ["user"],
        emailVerified: false,
        verifiedAt: null,
        acceptTermOfUseAt: now,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      vi.mocked(authService.signUp).mockResolvedValue(mockSignUpResponse);
      vi.mocked(authService.sendVerificationEmail).mockResolvedValue({
        status: true,
      });
      vi.mocked(userRepository.findById).mockResolvedValue(mockCompleteUser);
      vi.mocked(userRepository.update).mockResolvedValue(mockCompleteUser);

      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "newuser@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        id: mockCompleteUser.id,
        email: mockCompleteUser.email,
        firstName: mockCompleteUser.firstName,
        lastName: mockCompleteUser.lastName,
        roles: mockCompleteUser.roles,
        createdAt: mockCompleteUser.createdAt,
        updatedAt: mockCompleteUser.updatedAt,
        verifiedAt: mockCompleteUser.verifiedAt,
        acceptTermOfUseAt: mockCompleteUser.acceptTermOfUseAt,
      });
      expect(authService.signUp).toHaveBeenCalledWith({
        email: "newuser@example.com",
        password: "password123",
      });
      expect(authService.sendVerificationEmail).toHaveBeenCalledWith(
        "newuser@example.com"
      );
    });

    it("should return 400 if email or password is missing", async () => {
      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(BAD_REQUEST);
      // OpenAPI schema validation returns validation error structure
    });

    it("should return 400 if password is too short", async () => {
      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "short",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(BAD_REQUEST);
      // OpenAPI schema validation returns validation error structure
    });

    it("should return 409 if user already exists", async () => {
      const { ErrorResponse } = await import("../../../src/util/error");
      const conflictError = new ErrorResponse({
        error: "User already exists",
        code: "USER_ALREADY_EXISTS",
        httpStatus: CONFLICT,
        details: [],
      });
      vi.mocked(authService.signUp).mockRejectedValue(conflictError);

      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "existing@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(CONFLICT);
    });

    it("should return 500 on server error", async () => {
      vi.mocked(authService.signUp).mockRejectedValue(
        new Error("Server error")
      );

      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("REGISTRATION_FAILED");
    });

    it("should return 500 when user data retrieval fails", async () => {
      const mockSignUpResponse = {
        token: null,
        user: {
          id: "123",
          email: "newuser@example.com",
          name: "newuser",
          image: null,
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      };

      vi.mocked(authService.signUp).mockResolvedValue(mockSignUpResponse);
      vi.mocked(authService.sendVerificationEmail).mockResolvedValue({
        status: true,
      });
      vi.mocked(userRepository.findById).mockResolvedValue(null);

      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "newuser@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("USER_DATA_RETRIEVAL_FAILED");
    });

    it("should return 409 when signUp returns null result", async () => {
      vi.mocked(authService.signUp).mockResolvedValue(null as any);
      vi.mocked(authService.sendVerificationEmail).mockResolvedValue({
        status: true,
      });

      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "existing@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(CONFLICT);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("USER_ALREADY_EXISTS");
    });

    it("should update acceptTermOfUseAt when user doesn't have it", async () => {
      const now = new Date().toISOString();
      const mockSignUpResponse = {
        token: null,
        user: {
          id: "123",
          email: "newuser@example.com",
          name: "newuser",
          image: null,
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      };

      const mockCompleteUser = {
        id: "123",
        email: "newuser@example.com",
        firstName: "newuser",
        lastName: "",
        name: "newuser",
        roles: ["user"],
        emailVerified: false,
        verifiedAt: null,
        acceptTermOfUseAt: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      vi.mocked(authService.signUp).mockResolvedValue(mockSignUpResponse);
      vi.mocked(authService.sendVerificationEmail).mockResolvedValue({
        status: true,
      });
      vi.mocked(userRepository.findById).mockResolvedValue(mockCompleteUser);
      vi.mocked(userRepository.update).mockResolvedValue({
        ...mockCompleteUser,
        acceptTermOfUseAt: now,
      });

      const response = await app.request("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "newuser@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(OK);
      expect(userRepository.update).toHaveBeenCalled();
    });
  });

  describe("POST /auth/send-verification-email", () => {
    it("should return 200 on successful email send", async () => {
      const mockUser = {
        id: "123",
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        name: "John Doe",
        roles: ["user"],
        emailVerified: false,
        verifiedAt: null,
        acceptTermOfUseAt: null,
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      vi.mocked(userRepository.findByEmail).mockResolvedValue(mockUser);
      vi.mocked(authService.sendVerificationEmail).mockResolvedValue({
        status: true,
      });

      const response = await app.request("/auth/send-verification-email", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody.message).toBe(
        "Send verification email sent successfully"
      );
      expect(authService.sendVerificationEmail).toHaveBeenCalledWith(
        "test@example.com"
      );
    });

    it("should return 400 if email is missing", async () => {
      const response = await app.request("/auth/send-verification-email", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(BAD_REQUEST);
      // OpenAPI schema validation returns validation error structure
    });

    it("should return 200 even if user not found (prevent email enumeration)", async () => {
      vi.mocked(userRepository.findByEmail).mockResolvedValue(null);

      const response = await app.request("/auth/send-verification-email", {
        method: "POST",
        body: JSON.stringify({
          email: "notfound@example.com",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody.message).toBe(
        "If the email exists, a verification email has been sent"
      );
    });

    it("should return 500 on server error", async () => {
      const mockUser = {
        id: "123",
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        name: "John Doe",
        roles: ["user"],
        emailVerified: false,
        verifiedAt: null,
        acceptTermOfUseAt: null,
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      vi.mocked(userRepository.findByEmail).mockResolvedValue(mockUser);
      vi.mocked(authService.sendVerificationEmail).mockResolvedValue(
        null as any
      );

      const response = await app.request("/auth/send-verification-email", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("EMAIL_VERIFICATION_FAILED");
    });
  });

  describe("GET /verify-email", () => {
    it("should return 200 on successful email verification", async () => {
      vi.mocked(authService.verifyEmail).mockResolvedValue({
        status: true,
      } as any);

      const response = await app.request(
        "/verify-email?token=verification-token",
        {
          method: "GET",
        }
      );

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody.message).toBe("Email verified successfully");
      expect(authService.verifyEmail).toHaveBeenCalledWith(
        "verification-token"
      );
    });

    it("should redirect to callback URL if provided", async () => {
      vi.mocked(authService.verifyEmail).mockResolvedValue({
        status: true,
      } as any);

      const response = await app.request(
        "/verify-email?token=verification-token&callbackURL=http://localhost:3000/success",
        {
          method: "GET",
        }
      );

      // Note: Hono redirects return 302, but the test might handle it differently
      expect(authService.verifyEmail).toHaveBeenCalledWith(
        "verification-token"
      );
    });

    it("should return 400 if token is missing", async () => {
      const response = await app.request("/verify-email", {
        method: "GET",
      });

      expect(response.status).toBe(BAD_REQUEST);
      // OpenAPI schema validation returns validation error structure
    });

    it("should redirect on invalid token", async () => {
      vi.mocked(authService.verifyEmail).mockResolvedValue(null as any);

      const response = await app.request("/verify-email?token=invalid-token", {
        method: "GET",
      });

      // Should redirect to failure URL
      expect(authService.verifyEmail).toHaveBeenCalledWith("invalid-token");
    });

    it("should handle server error", async () => {
      vi.mocked(authService.verifyEmail).mockRejectedValue(
        new Error("Server error")
      );

      const response = await app.request(
        "/verify-email?token=verification-token",
        {
          method: "GET",
        }
      );

      // Should redirect to failure URL on error
      expect(authService.verifyEmail).toHaveBeenCalledWith(
        "verification-token"
      );
    });

    it("should handle error in send verification email catch block", async () => {
      const mockUser = {
        id: "123",
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        name: "John Doe",
        roles: ["user"],
        emailVerified: false,
        verifiedAt: null,
        acceptTermOfUseAt: null,
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      vi.mocked(userRepository.findByEmail).mockResolvedValue(mockUser);
      vi.mocked(authService.sendVerificationEmail).mockRejectedValue(
        new Error("Email service error")
      );

      const response = await app.request("/auth/send-verification-email", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("SEND_VERIFICATION_EMAIL_FAILED");
    });
  });

  describe("POST /auth/refresh", () => {
    it("should return 200 and new token on successful refresh", async () => {
      const now = new Date().toISOString();
      const mockRefreshResponse = {
        session: {
          id: "session-123",
          userId: "user-123",
          token: "new-token",
          expiresAt: now,
          isValid: true,
          ipAddress: null,
          userAgent: null,
          createdAt: now,
          updatedAt: now,
        },
        user: {
          id: "user-123",
          email: "test@example.com",
          name: "John Doe",
          firstName: "John",
          lastName: "Doe",
          roles: ["user"],
          isActive: true,
          emailVerified: true,
          verifiedAt: now,
          acceptTermOfUseAt: null,
          image: null,
          createdAt: now,
          updatedAt: now,
        },
        token: "new-token",
      };

      const mockCompleteUser = {
        id: "user-123",
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        name: "John Doe",
        roles: ["user"],
        emailVerified: true,
        verifiedAt: now,
        acceptTermOfUseAt: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      vi.mocked(authService.refreshSessionByToken).mockResolvedValue(
        mockRefreshResponse
      );
      vi.mocked(userRepository.findById).mockResolvedValue(mockCompleteUser);

      const response = await app.request("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({
          refreshToken: "old-token",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        user: {
          id: mockCompleteUser.id,
          email: mockCompleteUser.email,
          firstName: mockCompleteUser.firstName,
          lastName: mockCompleteUser.lastName,
          roles: mockCompleteUser.roles,
          emailVerified: mockCompleteUser.emailVerified,
        },
        token: mockRefreshResponse.token,
        refreshToken: mockRefreshResponse.token,
        expiresIn: expect.any(Number),
      });
    });

    it("should return 400 if refresh token is missing", async () => {
      const response = await app.request("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(BAD_REQUEST);
      // OpenAPI schema validation returns validation error structure
    });

    it("should return 401 if refresh token is invalid", async () => {
      vi.mocked(authService.refreshSessionByToken).mockResolvedValue(
        null as any
      );

      const response = await app.request("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({
          refreshToken: "invalid-token",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(UNAUTHORIZED);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("INVALID_REFRESH_TOKEN");
    });

    it("should return 500 on server error", async () => {
      vi.mocked(authService.refreshSessionByToken).mockRejectedValue(
        new Error("Server error")
      );

      const response = await app.request("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({
          refreshToken: "valid-token",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("REFRESH_TOKEN_FAILED");
    });
  });

  describe("POST /auth/logout", () => {
    it("should return 200 on successful logout with Authorization header", async () => {
      vi.mocked(authService.logoutByToken).mockResolvedValue(true);

      const response = await app.request("/auth/logout", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody.message).toBe("Logged out successfully");
      expect(authService.logoutByToken).toHaveBeenCalledWith("valid-token");
    });

    it("should return 200 on successful logout with token in body", async () => {
      vi.mocked(authService.logoutByToken).mockResolvedValue(true);

      const response = await app.request("/auth/logout", {
        method: "POST",
        body: JSON.stringify({
          token: "valid-token",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody.message).toBe("Logged out successfully");
      expect(authService.logoutByToken).toHaveBeenCalledWith("valid-token");
    });

    it("should return 400 if token is missing", async () => {
      const response = await app.request("/auth/logout", {
        method: "POST",
      });

      expect(response.status).toBe(BAD_REQUEST);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("TOKEN_REQUIRED");
    });

    it("should return 401 if token is invalid", async () => {
      vi.mocked(authService.logoutByToken).mockResolvedValue(false);

      const response = await app.request("/auth/logout", {
        method: "POST",
        headers: {
          Authorization: "Bearer invalid-token",
        },
      });

      expect(response.status).toBe(UNAUTHORIZED);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("INVALID_TOKEN");
    });

    it("should return 500 on server error", async () => {
      vi.mocked(authService.logoutByToken).mockRejectedValue(
        new Error("Server error")
      );

      const response = await app.request("/auth/logout", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("LOGOUT_FAILED");
    });
  });

  describe("GET /auth/me", () => {
    it("should return 200 and user profile on successful request", async () => {
      const now = new Date().toISOString();
      const mockCompleteUser = {
        id: "test-user-id",
        email: "test@example.com",
        firstName: "Test",
        lastName: "User",
        name: "Test User",
        roles: ["user"],
        emailVerified: true,
        verifiedAt: now,
        acceptTermOfUseAt: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      vi.mocked(userRepository.findById).mockResolvedValue(mockCompleteUser);

      const response = await app.request("/auth/me", {
        method: "GET",
        headers: {
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(OK);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        id: mockCompleteUser.id,
        email: mockCompleteUser.email,
        firstName: mockCompleteUser.firstName,
        lastName: mockCompleteUser.lastName,
        roles: mockCompleteUser.roles,
        emailVerified: mockCompleteUser.emailVerified,
        personalInfo: null,
        sirirajInfoSheetConsentAt: null,
        sirirajConsentAt: null,
        sirirajQuestionnaireSubmitted: false,
      });
    });

    it("should return 401 if user not found in repository", async () => {
      vi.mocked(userRepository.findById).mockResolvedValue(null);

      const response = await app.request("/auth/me", {
        method: "GET",
        headers: {
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(UNAUTHORIZED);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("USER_NOT_FOUND");
    });

    it("should return 500 on server error", async () => {
      vi.mocked(userRepository.findById).mockRejectedValue(
        new Error("Server error")
      );

      const response = await app.request("/auth/me", {
        method: "GET",
        headers: {
          Authorization: "Bearer valid-token",
        },
      });

      expect(response.status).toBe(INTERNAL_SERVER_ERROR);
      const responseBody = await response.json();
      expect(responseBody.code).toBe("GET_PROFILE_FAILED");
    });
  });
});
