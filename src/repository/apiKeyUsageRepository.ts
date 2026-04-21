import { db } from "@/db";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { apiKeyUsage } from "../../drizzle/schema";
import { PaginatedResult, PaginationParams } from "./base";

export interface ApiKeyUsageEntity {
  id: string;
  apiKeyId: string;
  userId: string;
  usedAt: string;
  createdAt: string;
}

export interface CreateApiKeyUsageData {
  apiKeyId: string;
  userId: string;
}

export class ApiKeyUsageRepository {
  async create(data: CreateApiKeyUsageData): Promise<ApiKeyUsageEntity> {
    const rows = await db.insert(apiKeyUsage).values(data).returning();
    return rows[0] as ApiKeyUsageEntity;
  }

  async findByApiKeyId(
    apiKeyId: string,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<ApiKeyUsageEntity>> {
    const page = pagination?.page || 1;
    const limit = pagination?.limit || 20;
    const offset = (page - 1) * limit;

    const totalResult = await db
      .select({ count: count() })
      .from(apiKeyUsage)
      .where(eq(apiKeyUsage.apiKeyId, apiKeyId));
    const total = totalResult[0]?.count || 0;

    const rows = await db
      .select()
      .from(apiKeyUsage)
      .where(eq(apiKeyUsage.apiKeyId, apiKeyId))
      .orderBy(desc(apiKeyUsage.usedAt))
      .limit(limit)
      .offset(offset);

    return {
      data: rows as ApiKeyUsageEntity[],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getDailyUsage(apiKeyId: string, date: string): Promise<number> {
    const result = await db
      .select({ count: count() })
      .from(apiKeyUsage)
      .where(
        and(
          eq(apiKeyUsage.apiKeyId, apiKeyId),
          sql`${apiKeyUsage.usedAt}::date = ${date}::date`
        )
      );
    return result[0]?.count || 0;
  }

  async getMonthlyUsage(apiKeyId: string, month: string): Promise<number> {
    const result = await db
      .select({ count: count() })
      .from(apiKeyUsage)
      .where(
        and(
          eq(apiKeyUsage.apiKeyId, apiKeyId),
          sql`${apiKeyUsage.usedAt}::date >= ${month + "-01"}::date AND ${
            apiKeyUsage.usedAt
          }::date < ${month + "-01"}::date + INTERVAL '1 month'`
        )
      );

    return result[0]?.count || 0;
  }

  async getAllTimeUsage(apiKeyId: string): Promise<number> {
    const result = await db
      .select({ count: count() })
      .from(apiKeyUsage)
      .where(eq(apiKeyUsage.apiKeyId, apiKeyId));
    return result[0]?.count || 0;
  }
}

export const apiKeyUsageRepository = new ApiKeyUsageRepository();
