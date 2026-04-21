import { apiKeyUsageRepository } from "@/repository/apiKeyUsageRepository";
import { PaginationParams } from "@/repository/base";
import {
  UserApiKeyEntity,
  userApiKeyRepository,
} from "@/repository/userApiKeyRepository";

export interface ApiKeyResponse {
  id: string;
  userId: string;
  name: string;
  apiKey: string;
  isActivated: boolean;
  usageLimit: number | null;
  limitPeriod: "day" | "month" | null;
  currentUsage: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateApiKeyRequest {
  userId: string;
  name: string;
  isActivated?: boolean;
  usageLimit?: number | null;
  limitPeriod?: "day" | "month" | null;
}

export interface UpdateApiKeyRequest {
  name?: string;
  isActivated?: boolean;
  usageLimit?: number | null;
  limitPeriod?: "day" | "month" | null;
}

export class ApiKeyService {
  async list(userId: string, pagination?: PaginationParams) {
    const result = await userApiKeyRepository.findAll(userId, pagination);
    const mappedData = await Promise.all(
      result.data.map((entity) => this.mapToResponse(entity))
    );
    return {
      data: mappedData,
      pagination: result.pagination,
    };
  }

  async getById(id: string, userId: string) {
    const entity = await userApiKeyRepository.findById(id, userId);
    return entity ? await this.mapToResponse(entity) : null;
  }

  async create(data: CreateApiKeyRequest) {
    const entity = await userApiKeyRepository.create({
      userId: data.userId,
      name: data.name,
      isActivated: data.isActivated,
      usageLimit: data.usageLimit ?? null,
      limitPeriod: (data.limitPeriod as any) ?? null,
    });
    return await this.mapToResponse(entity);
  }

  async update(id: string, userId: string, data: UpdateApiKeyRequest) {
    const entity = await userApiKeyRepository.update(id, userId, data);
    return entity ? await this.mapToResponse(entity) : null;
  }

  async regenerate(id: string, userId: string) {
    const entity = await userApiKeyRepository.regenerate(id, userId);
    return entity ? await this.mapToResponse(entity) : null;
  }

  async delete(id: string, userId: string) {
    return userApiKeyRepository.delete(id, userId);
  }

  private async mapToResponse(
    entity: UserApiKeyEntity
  ): Promise<ApiKeyResponse> {
    // Get current usage
    let currentUsage = 0;
    if (entity.usageLimit && entity.limitPeriod) {
      // If limits are set, get usage for the current period
      const now = new Date();
      if (entity.limitPeriod === "day") {
        const today = now.toISOString().split("T")[0];
        currentUsage = await apiKeyUsageRepository.getDailyUsage(
          entity.id,
          today
        );
      } else if (entity.limitPeriod === "month") {
        const thisMonth = now.toISOString().slice(0, 7);
        currentUsage = await apiKeyUsageRepository.getMonthlyUsage(
          entity.id,
          thisMonth
        );
      }
    } else {
      // If no limits set, get all-time usage
      currentUsage = await apiKeyUsageRepository.getAllTimeUsage(entity.id);
    }

    return {
      id: entity.id,
      userId: entity.userId,
      name: entity.name,
      apiKey: entity.apiKey,
      isActivated: entity.isActivated,
      usageLimit: entity.usageLimit,
      limitPeriod: entity.limitPeriod as any,
      currentUsage,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }
}

export const apiKeyService = new ApiKeyService();
