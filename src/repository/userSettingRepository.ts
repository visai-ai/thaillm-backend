import { eq } from "drizzle-orm";
import { userSetting } from "../../drizzle/schema";
import { db } from "../db";

export interface UserSettingEntity {
  id: string;
  userId: string;
  enableEmailNotification: boolean;
  updatedAt: string;
}

export interface CreateUserSettingData {
  userId: string;
  enableEmailNotification?: boolean;
}

export interface UpdateUserSettingData {
  enableEmailNotification?: boolean;
}

export class UserSettingRepository {
  async findById(id: string): Promise<UserSettingEntity | null> {
    const rows = await db
      .select()
      .from(userSetting)
      .where(eq(userSetting.id, id))
      .limit(1);
    return rows.length ? (rows[0] as UserSettingEntity) : null;
  }

  async findByUserId(userId: string): Promise<UserSettingEntity | null> {
    const rows = await db
      .select()
      .from(userSetting)
      .where(eq(userSetting.userId, userId))
      .limit(1);
    return rows.length ? (rows[0] as UserSettingEntity) : null;
  }

  async create(data: CreateUserSettingData): Promise<UserSettingEntity> {
    const insertData = {
      userId: data.userId,
      enableEmailNotification: data.enableEmailNotification ?? true,
    };

    const [result] = await db
      .insert(userSetting)
      .values(insertData)
      .returning();
    return result as UserSettingEntity;
  }

  async update(
    id: string,
    data: UpdateUserSettingData
  ): Promise<UserSettingEntity | null> {
    const [result] = await db
      .update(userSetting)
      .set({
        ...data,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(userSetting.id, id))
      .returning();
    return result ? (result as UserSettingEntity) : null;
  }

  async updateByUserId(
    userId: string,
    data: UpdateUserSettingData
  ): Promise<UserSettingEntity | null> {
    const [result] = await db
      .update(userSetting)
      .set({
        ...data,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(userSetting.userId, userId))
      .returning();
    return result ? (result as UserSettingEntity) : null;
  }

  async upsert(
    data: CreateUserSettingData & UpdateUserSettingData
  ): Promise<UserSettingEntity> {
    const existing = await this.findByUserId(data.userId);

    if (existing) {
      const updated = await this.updateByUserId(data.userId, {
        enableEmailNotification: data.enableEmailNotification,
      });
      return updated || existing;
    } else {
      return await this.create({
        userId: data.userId,
        enableEmailNotification: data.enableEmailNotification,
      });
    }
  }

  async delete(id: string): Promise<boolean> {
    const result = await db.delete(userSetting).where(eq(userSetting.id, id));
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async deleteByUserId(userId: string): Promise<boolean> {
    const result = await db
      .delete(userSetting)
      .where(eq(userSetting.userId, userId));
    return result.rowCount ? result.rowCount > 0 : false;
  }
}

export const userSettingRepository = new UserSettingRepository();
