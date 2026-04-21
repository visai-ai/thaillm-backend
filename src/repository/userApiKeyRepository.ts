import { db } from "@/db";
import { generateUUIDv4 } from "@/util/idgen";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { userApiKey } from "../../drizzle/schema";
import { PaginatedResult, PaginationParams } from "./base";

export type LimitPeriod = "day" | "month";

export interface UserApiKeyEntity {
  id: string;
  userId: string;
  name: string;
  apiKey: string;
  isActivated: boolean;
  usageLimit: number | null;
  limitPeriod: LimitPeriod | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserApiKeyData {
  userId: string;
  name: string;
  isActivated?: boolean;
  usageLimit?: number | null;
  limitPeriod?: LimitPeriod | null;
}

export interface UpdateUserApiKeyData {
  name?: string;
  isActivated?: boolean;
  usageLimit?: number | null;
  limitPeriod?: LimitPeriod | null;
}

export class UserApiKeyRepository {
  async findAll(
    userId: string,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<UserApiKeyEntity>> {
    const page = pagination?.page || 1;
    const limit = pagination?.limit || 20;
    const offset = (page - 1) * limit;
    const sortBy = pagination?.sortBy;
    const sortOrder = pagination?.sortOrder;

    const totalResult = await db
      .select({ count: count() })
      .from(userApiKey)
      .where(eq(userApiKey.userId, userId));
    const total = totalResult[0]?.count || 0;

    // Build the query with proper typing
    let baseQuery = db
      .select()
      .from(userApiKey)
      .where(eq(userApiKey.userId, userId));

    // Apply sorting and execute
    let rows;
    if (sortBy) {
      let orderByClause;
      switch (sortBy) {
        case "name":
          orderByClause =
            sortOrder === "asc" ? asc(userApiKey.name) : desc(userApiKey.name);
          break;
        case "isActivated":
          orderByClause =
            sortOrder === "asc"
              ? asc(userApiKey.isActivated)
              : desc(userApiKey.isActivated);
          break;
        case "createdAt":
        default:
          orderByClause =
            sortOrder === "asc"
              ? asc(userApiKey.createdAt)
              : desc(userApiKey.createdAt);
          break;
      }
      rows = await baseQuery.orderBy(orderByClause).limit(limit).offset(offset);
    } else {
      // Default sorting when no sort is specified
      rows = await baseQuery
        .orderBy(desc(userApiKey.createdAt))
        .limit(limit)
        .offset(offset);
    }

    return {
      data: rows as UserApiKeyEntity[],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findById(id: string, userId: string): Promise<UserApiKeyEntity | null> {
    const rows = await db
      .select()
      .from(userApiKey)
      .where(and(eq(userApiKey.id, id), eq(userApiKey.userId, userId)))
      .limit(1);
    if (!rows.length) return null;
    return rows[0] as UserApiKeyEntity;
  }

  async findByApiKey(apiKey: string): Promise<UserApiKeyEntity | null> {
    const rows = await db
      .select()
      .from(userApiKey)
      .where(eq(userApiKey.apiKey, apiKey))
      .limit(1);
    if (!rows.length) return null;
    return rows[0] as UserApiKeyEntity;
  }

  private async generateUniqueKey(): Promise<string> {
    return generateUUIDv4();
  }

  async create(data: CreateUserApiKeyData): Promise<UserApiKeyEntity> {
    const token = await this.generateUniqueKey();
    const insertData = {
      userId: data.userId,
      name: data.name,
      apiKey: token,
      isActivated: data.isActivated ?? true,
      usageLimit: data.usageLimit ?? null,
      limitPeriod: (data.limitPeriod as any) ?? null,
    };
    const rows = await db.insert(userApiKey).values(insertData).returning();
    return rows[0] as UserApiKeyEntity;
  }

  async update(
    id: string,
    userId: string,
    data: UpdateUserApiKeyData
  ): Promise<UserApiKeyEntity | null> {
    const rows = await db
      .update(userApiKey)
      .set({
        name: data.name ?? undefined,
        isActivated: data.isActivated ?? undefined,
        usageLimit: data.usageLimit === undefined ? undefined : data.usageLimit,
        limitPeriod:
          (data.limitPeriod as any) === undefined
            ? undefined
            : (data.limitPeriod as any),
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(userApiKey.id, id), eq(userApiKey.userId, userId)))
      .returning();
    return rows.length ? (rows[0] as UserApiKeyEntity) : null;
  }

  async regenerate(
    id: string,
    userId: string
  ): Promise<UserApiKeyEntity | null> {
    const token = await this.generateUniqueKey();
    const rows = await db
      .update(userApiKey)
      .set({ apiKey: token, updatedAt: new Date().toISOString() })
      .where(and(eq(userApiKey.id, id), eq(userApiKey.userId, userId)))
      .returning();
    return rows.length ? (rows[0] as UserApiKeyEntity) : null;
  }

  async delete(id: string, userId: string): Promise<boolean> {
    const rows = await db
      .delete(userApiKey)
      .where(and(eq(userApiKey.id, id), eq(userApiKey.userId, userId)))
      .returning({ id: userApiKey.id });
    return rows.length > 0;
  }
}

export const userApiKeyRepository = new UserApiKeyRepository();
