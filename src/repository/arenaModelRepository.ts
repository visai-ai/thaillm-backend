// backend/src/repository/arenaModelRepository.ts
import { db } from "@/db";
import { arenaModel } from "../../drizzle/schema";
import { eq, sql } from "drizzle-orm";
import { encrypt, decrypt, maskApiKey } from "@/util/crypto";

export type ArenaModelRow = typeof arenaModel.$inferSelect;

export type ArenaModelPublic = {
  id: string;
  name: string;
  baseUrl: string;
  maskedApiKey: string;
  model: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ArenaModelDecrypted = {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
};

class ArenaModelRepository {
  async findAll(): Promise<ArenaModelPublic[]> {
    const rows = await db
      .select()
      .from(arenaModel)
      .orderBy(arenaModel.createdAt);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      baseUrl: r.baseUrl,
      maskedApiKey: maskApiKey(decrypt(r.encryptedApiKey)),
      model: r.model,
      enabled: r.enabled,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  }

  async findEnabled(): Promise<ArenaModelDecrypted[]> {
    const rows = await db
      .select()
      .from(arenaModel)
      .where(eq(arenaModel.enabled, true))
      .orderBy(arenaModel.createdAt);
    return rows.map((r) => ({
      name: r.name,
      baseUrl: r.baseUrl,
      apiKey: decrypt(r.encryptedApiKey),
      model: r.model,
    }));
  }

  async findById(id: string): Promise<ArenaModelRow | undefined> {
    const [row] = await db
      .select()
      .from(arenaModel)
      .where(eq(arenaModel.id, id));
    return row;
  }

  async create(data: {
    name: string;
    baseUrl: string;
    apiKey: string;
    model: string;
    enabled?: boolean;
  }): Promise<ArenaModelRow> {
    const [row] = await db
      .insert(arenaModel)
      .values({
        name: data.name,
        baseUrl: data.baseUrl,
        encryptedApiKey: encrypt(data.apiKey),
        model: data.model,
        enabled: data.enabled ?? true,
      })
      .returning();
    return row;
  }

  async update(
    id: string,
    data: {
      name?: string;
      baseUrl?: string;
      apiKey?: string;
      model?: string;
      enabled?: boolean;
    },
  ): Promise<ArenaModelRow | undefined> {
    const updates: Record<string, unknown> = {
      updatedAt: sql`now()`,
    };
    if (data.name !== undefined) updates.name = data.name;
    if (data.baseUrl !== undefined) updates.baseUrl = data.baseUrl;
    if (data.apiKey !== undefined)
      updates.encryptedApiKey = encrypt(data.apiKey);
    if (data.model !== undefined) updates.model = data.model;
    if (data.enabled !== undefined) updates.enabled = data.enabled;

    const [row] = await db
      .update(arenaModel)
      .set(updates)
      .where(eq(arenaModel.id, id))
      .returning();
    return row;
  }

  async delete(id: string): Promise<boolean> {
    const result = await db
      .delete(arenaModel)
      .where(eq(arenaModel.id, id))
      .returning();
    return result.length > 0;
  }

  async count(): Promise<number> {
    const [result] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(arenaModel);
    return result.count;
  }
}

export const arenaModelRepository = new ArenaModelRepository();
