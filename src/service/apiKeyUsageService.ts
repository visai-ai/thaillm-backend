import logger from "@/config/logger";
import { apiKeyUsageRepository } from "@/repository/apiKeyUsageRepository";
import { userApiKeyRepository } from "@/repository/userApiKeyRepository";

export interface ApiKeyValidationResult {
  isValid: boolean;
  userApiKey: any;
  currentUsage: number;
  limitExceeded: boolean;
  message?: string;
}

export interface CreateApiKeyUsageRequest {
  apiKeyId: string;
  userId: string;
}

export class ApiKeyUsageService {
  async create(data: CreateApiKeyUsageRequest) {
    return apiKeyUsageRepository.create(data);
  }

  async validateApiKeyAndCheckLimits(
    apiKey: string
  ): Promise<ApiKeyValidationResult> {
    // Find the API key
    const userApiKey = await userApiKeyRepository.findByApiKey(apiKey);
    if (!userApiKey) {
      return {
        isValid: false,
        userApiKey: null,
        currentUsage: 0,
        limitExceeded: false,
        message: "Invalid API key",
      };
    }

    // Check if API key is activated
    if (!userApiKey.isActivated) {
      return {
        isValid: false,
        userApiKey,
        currentUsage: 0,
        limitExceeded: false,
        message: "API key is deactivated",
      };
    }

    // If no limits set, allow usage
    if (userApiKey.usageLimit === null || userApiKey.limitPeriod === null) {
      return {
        isValid: true,
        userApiKey,
        currentUsage: 0,
        limitExceeded: false,
      };
    }

    // Check current usage based on period
    let currentUsage = 0;
    const now = new Date();

    if (userApiKey.limitPeriod === "day") {
      const today = now.toISOString().split("T")[0];
      currentUsage = await this.getDailyUsage(userApiKey.id, today);
    } else if (userApiKey.limitPeriod === "month") {
      const thisMonth = now.toISOString().slice(0, 7);
      currentUsage = await this.getMonthlyUsage(userApiKey.id, thisMonth);
    }

    const limitExceeded = currentUsage >= userApiKey.usageLimit;

    logger.info(
      {
        apiKeyId: userApiKey.id,
        currentUsage,
        usageLimit: userApiKey.usageLimit,
      },
      "Validate API key and check limits"
    );

    return {
      isValid: true,
      userApiKey,
      currentUsage,
      limitExceeded,
      message: limitExceeded
        ? `Usage limit exceeded. Current: ${currentUsage}, Limit: ${userApiKey.usageLimit}`
        : undefined,
    };
  }

  private async getDailyUsage(apiKeyId: string, date: string): Promise<number> {
    return apiKeyUsageRepository.getDailyUsage(apiKeyId, date);
  }

  private async getMonthlyUsage(
    apiKeyId: string,
    month: string
  ): Promise<number> {
    return apiKeyUsageRepository.getMonthlyUsage(apiKeyId, month);
  }
}

export const apiKeyUsageService = new ApiKeyUsageService();
