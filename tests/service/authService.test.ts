import { authService } from "@/service/authService";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/appConfig", () => ({
  default: {
    frontendEmailVerificationCallbackURL: "http://localhost:3000/verify",
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      signUpEmail: vi.fn(),
      signInEmail: vi.fn(),
      verifyEmail: vi.fn(),
      sendVerificationEmail: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

vi.mock("@/repository/userRepository", () => ({
  userRepository: {
    findByEmail: vi.fn(),
  },
}));

vi.mock("@/repository/sessionRepository", () => ({
  sessionRepository: {
    findByTokenWithUser: vi.fn(),
    extendSession: vi.fn(),
    invalidateSession: vi.fn(),
    cleanupExpiredSessions: vi.fn(),
  },
}));

import { auth } from "@/lib/auth";
import { sessionRepository } from "@/repository/sessionRepository";
import { userRepository } from "@/repository/userRepository";

const mockUser = {
  id: "user-1",
  email: "test@example.com",
  firstName: "Test",
  lastName: "User",
  name: "Test User",
  roles: ["user"],
  emailVerified: true,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockSession = {
  id: "session-1",
  userId: "user-1",
  token: "test-token",
  expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  isValid: true,
  ipAddress: "127.0.0.1",
  userAgent: "test-agent",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("AuthService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("signUp", () => {
    it("should sign up a new user", async () => {
      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);
      (
        auth.api.signUpEmail as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        token: null,
        user: mockUser,
      });

      const result = await authService.signUp({
        email: "test@example.com",
        password: "password123",
      });

      expect(result.user).toBeDefined();
      expect(auth.api.signUpEmail).toHaveBeenCalled();
    });

    it("should throw error when user already exists", async () => {
      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockUser);

      await expect(
        authService.signUp({
          email: "test@example.com",
          password: "password123",
        })
      ).rejects.toThrow();
    });

    it("should create name from email when not provided", async () => {
      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);
      (
        auth.api.signUpEmail as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        token: null,
        user: mockUser,
      });

      await authService.signUp({
        email: "testuser@example.com",
        password: "password123",
      });

      expect(auth.api.signUpEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            name: "testuser",
          }),
        })
      );
    });
  });

  describe("signIn", () => {
    it("should sign in a user successfully", async () => {
      (
        auth.api.signInEmail as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        user: mockUser,
        session: mockSession,
      });
      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockUser);

      const result = await authService.signIn({
        email: "test@example.com",
        password: "password123",
      });

      expect(result).toBeDefined();
      expect(auth.api.signInEmail).toHaveBeenCalled();
    });

    it("should throw FORBIDDEN when user is inactive", async () => {
      (
        auth.api.signInEmail as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        user: mockUser,
        session: mockSession,
      });
      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockUser,
        isActive: false,
      });

      await expect(
        authService.signIn({
          email: "test@example.com",
          password: "password123",
        })
      ).rejects.toThrow();
    });

    it("should throw INVALID_CREDENTIALS for invalid email/password", async () => {
      const error = {
        body: {
          code: "INVALID_EMAIL_OR_PASSWORD",
          error: "Invalid credentials",
        },
      };

      (
        auth.api.signInEmail as unknown as ReturnType<typeof vi.fn>
      ).mockRejectedValue(error);

      await expect(
        authService.signIn({
          email: "test@example.com",
          password: "wrongpassword",
        })
      ).rejects.toThrow();
    });

    it("should throw SignInError for other errors", async () => {
      (
        auth.api.signInEmail as unknown as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Network error"));

      await expect(
        authService.signIn({
          email: "test@example.com",
          password: "password123",
        })
      ).rejects.toThrow();
    });
  });

  describe("verifyEmail", () => {
    it("should verify email with token", async () => {
      (
        auth.api.verifyEmail as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        success: true,
      });

      const result = await authService.verifyEmail("verification-token");

      expect(result).toBeDefined();
      expect(auth.api.verifyEmail).toHaveBeenCalledWith({
        query: {
          token: "verification-token",
        },
      });
    });

    it("should handle verification errors", async () => {
      (
        auth.api.verifyEmail as unknown as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Invalid token"));

      await expect(authService.verifyEmail("invalid-token")).rejects.toThrow();
    });
  });

  describe("sendVerificationEmail", () => {
    it("should send verification email", async () => {
      (
        auth.api.sendVerificationEmail as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        success: true,
      });

      const result = await authService.sendVerificationEmail(
        "test@example.com"
      );

      expect(result).toBeDefined();
      expect(auth.api.sendVerificationEmail).toHaveBeenCalledWith({
        body: {
          email: "test@example.com",
          callbackURL: "http://localhost:3000/verify",
        },
      });
    });

    it("should handle errors when sending verification email", async () => {
      (
        auth.api.sendVerificationEmail as unknown as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Network error"));

      await expect(
        authService.sendVerificationEmail("test@example.com")
      ).rejects.toThrow();
    });
  });

  describe("signOut", () => {
    it("should sign out a user", async () => {
      (
        auth.api.signOut as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        success: true,
      });

      const result = await authService.signOut({
        cookie: "session-token",
      });

      expect(result).toBeDefined();
      expect(auth.api.signOut).toHaveBeenCalled();
    });

    it("should handle sign out errors", async () => {
      (
        auth.api.signOut as unknown as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Sign out failed"));

      await expect(
        authService.signOut({ cookie: "session-token" })
      ).rejects.toThrow();
    });
  });

  describe("refreshSession", () => {
    it("should refresh a session", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockSession,
        user: mockUser,
      });
      (
        sessionRepository.extendSession as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      const result = await authService.refreshSession("test-token");

      expect(result).toBeDefined();
      expect(result.session).toBeDefined();
      expect(result.user).toBeDefined();
    });

    it("should throw error when session is invalid", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      await expect(authService.refreshSession("invalid-token")).rejects.toThrow(
        "No valid session to refresh"
      );
    });
  });

  describe("refreshSessionByToken", () => {
    it("should refresh session by token", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockSession,
        user: mockUser,
      });
      (
        sessionRepository.extendSession as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      const result = await authService.refreshSessionByToken("test-token");

      expect(result).toBeDefined();
      expect(result.session).toBeDefined();
    });

    it("should throw error when session not found", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      await expect(
        authService.refreshSessionByToken("invalid-token")
      ).rejects.toThrow("Invalid or expired session token");
    });
  });

  describe("logoutByToken", () => {
    it("should logout by invalidating session token", async () => {
      (
        sessionRepository.invalidateSession as ReturnType<typeof vi.fn>
      ).mockResolvedValue(true);

      const result = await authService.logoutByToken("test-token");

      expect(result).toBe(true);
      expect(sessionRepository.invalidateSession).toHaveBeenCalledWith(
        "test-token"
      );
    });

    it("should return false when session not found", async () => {
      (
        sessionRepository.invalidateSession as ReturnType<typeof vi.fn>
      ).mockResolvedValue(false);

      const result = await authService.logoutByToken("invalid-token");

      expect(result).toBe(false);
    });

    it("should handle errors during logout", async () => {
      (
        sessionRepository.invalidateSession as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Database error"));

      await expect(authService.logoutByToken("test-token")).rejects.toThrow();
    });
  });

  describe("validateSession", () => {
    it("should validate a valid session", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockSession,
        user: mockUser,
      });
      (
        sessionRepository.extendSession as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      const result = await authService.validateSession("test-token");

      expect(result).toBeDefined();
      expect(result?.session.isValid).toBe(true);
      expect(result?.user).toBeDefined();
    });

    it("should return null for invalid session", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await authService.validateSession("invalid-token");

      expect(result).toBeNull();
    });

    it("should return null on error", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Database error"));

      const result = await authService.validateSession("test-token");

      expect(result).toBeNull();
    });
  });

  describe("getSessionByToken", () => {
    it("should get session by token and extend it", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockSession,
        updatedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
        user: mockUser,
      });
      (
        sessionRepository.extendSession as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      const result = await authService.getSessionByToken("test-token");

      expect(result).toBeDefined();
      expect(result?.session.id).toBe("session-1");
      expect(result?.user.id).toBe("user-1");
      expect(sessionRepository.extendSession).toHaveBeenCalled();
    });

    it("should return null when session not found", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await authService.getSessionByToken("invalid-token");

      expect(result).toBeNull();
    });

    it("should return null on error", async () => {
      (
        sessionRepository.findByTokenWithUser as ReturnType<typeof vi.fn>
      ).mockRejectedValue(new Error("Database error"));

      const result = await authService.getSessionByToken("test-token");

      expect(result).toBeNull();
    });
  });

  describe("setCookies", () => {
    it("should set cookies from better-auth response", () => {
      const mockContext = {
        header: vi.fn(),
      };

      const mockResult = {
        headers: {
          "set-cookie": "session=token; Path=/",
        },
      };

      authService.setCookies(mockContext as any, mockResult);

      expect(mockContext.header).toHaveBeenCalledWith(
        "Set-Cookie",
        "session=token; Path=/"
      );
    });

    it("should handle array of cookies", () => {
      const mockContext = {
        header: vi.fn(),
      };

      const mockResult = {
        headers: {
          "set-cookie": ["session=token1; Path=/", "refresh=token2; Path=/"],
        },
      };

      authService.setCookies(mockContext as any, mockResult);

      expect(mockContext.header).toHaveBeenCalledTimes(2);
    });

    it("should not set cookies when headers are missing", () => {
      const mockContext = {
        header: vi.fn(),
      };

      authService.setCookies(mockContext as any, {});

      expect(mockContext.header).not.toHaveBeenCalled();
    });
  });
});
