import { apiKeyService } from "@/service/apiKeyService";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/repository/apiKeyUsageRepository", () => ({
  apiKeyUsageRepository: {
    getDailyUsage: vi.fn(),
    getMonthlyUsage: vi.fn(),
    getAllTimeUsage: vi.fn(),
  },
}));

vi.mock("@/repository/userApiKeyRepository", () => ({
  userApiKeyRepository: {
    findAll: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    regenerate: vi.fn(),
    delete: vi.fn(),
  },
}));

import { apiKeyUsageRepository } from "@/repository/apiKeyUsageRepository";
import { userApiKeyRepository } from "@/repository/userApiKeyRepository";

const mockApiKeyEntity = {
  id: "key-1",
  userId: "user-1",
  name: "Test API Key",
  apiKey: "test-api-key-123",
  isActivated: true,
  usageLimit: 100,
  limitPeriod: "day",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("ApiKeyService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("list", () => {
    it("should return paginated list of API keys", async () => {
      const mockResult = {
        data: [mockApiKeyEntity],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      };

      (
        userApiKeyRepository.findAll as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockResult);
      (
        apiKeyUsageRepository.getDailyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(50);

      const result = await apiKeyService.list("user-1", { page: 1, limit: 20 });

      expect(result.data).toHaveLength(1);
      expect(result.pagination).toEqual(mockResult.pagination);
      expect(result.data[0]).toHaveProperty("currentUsage");
    });

    it("should calculate all-time usage when no limits are set", async () => {
      const entityWithoutLimits = {
        ...mockApiKeyEntity,
        usageLimit: null,
        limitPeriod: null,
      };

      const mockResult = {
        data: [entityWithoutLimits],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      };

      (
        userApiKeyRepository.findAll as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockResult);
      (
        apiKeyUsageRepository.getAllTimeUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(200);

      const result = await apiKeyService.list("user-1");

      expect(result.data[0].currentUsage).toBe(200);
    });
  });

  describe("getById", () => {
    it("should return API key by id", async () => {
      (
        userApiKeyRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKeyEntity);
      (
        apiKeyUsageRepository.getDailyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(30);

      const result = await apiKeyService.getById("key-1", "user-1");

      expect(result).toBeTruthy();
      expect(result?.id).toBe("key-1");
      expect(result?.currentUsage).toBe(30);
    });

    it("should return null when API key is not found", async () => {
      (
        userApiKeyRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await apiKeyService.getById("key-1", "user-1");

      expect(result).toBeNull();
    });
  });

  describe("create", () => {
    it("should create a new API key", async () => {
      (
        userApiKeyRepository.create as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockApiKeyEntity);
      (
        apiKeyUsageRepository.getAllTimeUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(0);

      const result = await apiKeyService.create({
        userId: "user-1",
        name: "Test API Key",
      });

      expect(result).toBeTruthy();
      expect(result.name).toBe("Test API Key");
      expect(userApiKeyRepository.create).toHaveBeenCalled();
    });
  });

  describe("update", () => {
    it("should update an API key", async () => {
      const updatedEntity = {
        ...mockApiKeyEntity,
        name: "Updated API Key",
      };

      (
        userApiKeyRepository.update as ReturnType<typeof vi.fn>
      ).mockResolvedValue(updatedEntity);
      (
        apiKeyUsageRepository.getDailyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(40);

      const result = await apiKeyService.update("key-1", "user-1", {
        name: "Updated API Key",
      });

      expect(result).toBeTruthy();
      expect(result?.name).toBe("Updated API Key");
    });

    it("should return null when API key is not found", async () => {
      (
        userApiKeyRepository.update as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await apiKeyService.update("key-1", "user-1", {
        name: "Updated API Key",
      });

      expect(result).toBeNull();
    });
  });

  describe("regenerate", () => {
    it("should regenerate an API key", async () => {
      const regeneratedEntity = {
        ...mockApiKeyEntity,
        apiKey: "new-api-key-456",
      };

      (
        userApiKeyRepository.regenerate as ReturnType<typeof vi.fn>
      ).mockResolvedValue(regeneratedEntity);
      (
        apiKeyUsageRepository.getDailyUsage as ReturnType<typeof vi.fn>
      ).mockResolvedValue(0);

      const result = await apiKeyService.regenerate("key-1", "user-1");

      expect(result).toBeTruthy();
      expect(result?.apiKey).toBe("new-api-key-456");
    });

    it("should return null when API key is not found", async () => {
      (
        userApiKeyRepository.regenerate as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await apiKeyService.regenerate("key-1", "user-1");

      expect(result).toBeNull();
    });
  });

  describe("delete", () => {
    it("should delete an API key", async () => {
      (
        userApiKeyRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(true);

      const result = await apiKeyService.delete("key-1", "user-1");

      expect(result).toBe(true);
      expect(userApiKeyRepository.delete).toHaveBeenCalledWith(
        "key-1",
        "user-1"
      );
    });

    it("should return false when deletion fails", async () => {
      (
        userApiKeyRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(false);

      const result = await apiKeyService.delete("key-1", "user-1");

      expect(result).toBe(false);
    });
  });
});
