import { apiKeyUsageService } from "@/service/apiKeyUsageService";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/repository/apiKeyUsageRepository", () => ({
  apiKeyUsageRepository: {
    create: vi.fn(),
    getDailyUsage: vi.fn(),
    getMonthlyUsage: vi.fn(),
  },
}));

vi.mock("@/repository/userApiKeyRepository", () => ({
  userApiKeyRepository: {
    findByApiKey: vi.fn(),
  },
}));

import { apiKeyUsageRepository } from "@/repository/apiKeyUsageRepository";
import { userApiKeyRepository } from "@/repository/userApiKeyRepository";

describe("ApiKeyUsageService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("create", () => {
    it("should create an API key usage record", async () => {
      const mockUsage = {
        id: "usage-1",
        apiKeyId: "key-1",
        userId: "user-1",
        createdAt: new Date().toISOString(),
      };

      (
        apiKeyUsageRepository.create as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockUsage);

      const result = await apiKeyUsageService.create({
        apiKeyId: "key-1",
        userId: "user-1",
      });

      expect(result).toEqual(mockUsage);
      expect(apiKeyUsageRepository.create).toHaveBeenCalledWith({
        apiKeyId: "key-1",
        userId: "user-1",
      });
    });
  });

  describe("validateApiKeyAndCheckLimits", () => {
    it("should return invalid when API key is not found", async () => {
      (
        userApiKeyRepository.findByApiKey as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await apiKeyUsageService.validateApiKeyAndCheckLimits(
        "invalid-key"
      );

      expect(result.isValid).toBe(false);
      expect(result.message).toBe("Invalid API key");
      expect(result.userApiKey).toBeNull();
    });

    it("should return invalid when API key is deactivated", async () => {
      const mockApiKey = {
        id: "key-1",
        apiKey: "test-key",
        userId: "user-1",
        isActivated: false,
        usageLimit: null,
        limitPeriod: null,
      };

      (
        userApiKeyRepository.findByApiKey as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKey);

      const result = await apiKeyUsageService.validateApiKeyAndCheckLimits(
        "test-key"
      );

      expect(result.isValid).toBe(false);
      expect(result.message).toBe("API key is deactivated");
    });

    it("should return valid when no limits are set", async () => {
      const mockApiKey = {
        id: "key-1",
        apiKey: "test-key",
        userId: "user-1",
        isActivated: true,
        usageLimit: null,
        limitPeriod: null,
      };

      (
        userApiKeyRepository.findByApiKey as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKey);

      const result = await apiKeyUsageService.validateApiKeyAndCheckLimits(
        "test-key"
      );

      expect(result.isValid).toBe(true);
      expect(result.limitExceeded).toBe(false);
      expect(result.currentUsage).toBe(0);
    });

    it("should check daily usage limit", async () => {
      const mockApiKey = {
        id: "key-1",
        apiKey: "test-key",
        userId: "user-1",
        isActivated: true,
        usageLimit: 100,
        limitPeriod: "day",
      };

      (
        userApiKeyRepository.findByApiKey as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKey);
      (
        apiKeyUsageRepository.getDailyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(50);

      const result = await apiKeyUsageService.validateApiKeyAndCheckLimits(
        "test-key"
      );

      expect(result.isValid).toBe(true);
      expect(result.currentUsage).toBe(50);
      expect(result.limitExceeded).toBe(false);
    });

    it("should detect when daily limit is exceeded", async () => {
      const mockApiKey = {
        id: "key-1",
        apiKey: "test-key",
        userId: "user-1",
        isActivated: true,
        usageLimit: 100,
        limitPeriod: "day",
      };

      (
        userApiKeyRepository.findByApiKey as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKey);
      (
        apiKeyUsageRepository.getDailyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(100);

      const result = await apiKeyUsageService.validateApiKeyAndCheckLimits(
        "test-key"
      );

      expect(result.isValid).toBe(true);
      expect(result.currentUsage).toBe(100);
      expect(result.limitExceeded).toBe(true);
      expect(result.message).toContain("Usage limit exceeded");
    });

    it("should check monthly usage limit", async () => {
      const mockApiKey = {
        id: "key-1",
        apiKey: "test-key",
        userId: "user-1",
        isActivated: true,
        usageLimit: 1000,
        limitPeriod: "month",
      };

      (
        userApiKeyRepository.findByApiKey as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKey);
      (
        apiKeyUsageRepository.getMonthlyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(500);

      const result = await apiKeyUsageService.validateApiKeyAndCheckLimits(
        "test-key"
      );

      expect(result.isValid).toBe(true);
      expect(result.currentUsage).toBe(500);
      expect(result.limitExceeded).toBe(false);
    });

    it("should detect when monthly limit is exceeded", async () => {
      const mockApiKey = {
        id: "key-1",
        apiKey: "test-key",
        userId: "user-1",
        isActivated: true,
        usageLimit: 1000,
        limitPeriod: "month",
      };

      (
        userApiKeyRepository.findByApiKey as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKey);
      (
        apiKeyUsageRepository.getMonthlyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(1000);

      const result = await apiKeyUsageService.validateApiKeyAndCheckLimits(
        "test-key"
      );

      expect(result.isValid).toBe(true);
      expect(result.currentUsage).toBe(1000);
      expect(result.limitExceeded).toBe(true);
      expect(result.message).toContain("Usage limit exceeded");
    });
  });
});
