import { and, asc, count, desc, eq, gte, inArray, isNull, lte, ne } from "drizzle-orm";
import {
  MealPeriod,
  MealTiming,
  MedicalReminderInstanceStatus,
  medicalReminderInstance,
  user,
} from "../../drizzle/schema";
import { db } from "../db";
import { PaginatedResult, PaginationParams } from "./base";

export interface MedicalReminderInstanceEntity {
  id: string;
  scheduleId: string;
  scheduleTimeId: string;
  userId: string;
  reminderDate: string;
  reminderTime: string;
  medicalName: string;
  dose: number;
  doseUnit: string;
  mealTiming: MealTiming;
  mealPeriod: MealPeriod;
  status: MedicalReminderInstanceStatus;
  respondedAt?: string | null;
  notifiedAt?: string | null;
  userEmail?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateInstanceData {
  scheduleId: string;
  scheduleTimeId: string;
  userId: string;
  reminderDate: string;
  reminderTime: string;
  medicalName: string;
  dose: number;
  doseUnit: string;
  mealTiming: MealTiming;
  mealPeriod: MealPeriod;
}

export class MedicalReminderInstanceRepository {
  async findById(id: string): Promise<MedicalReminderInstanceEntity | null> {
    const rows = await db
      .select()
      .from(medicalReminderInstance)
      .where(eq(medicalReminderInstance.id, id))
      .limit(1);
    if (!rows.length) return null;
    return rows[0] as MedicalReminderInstanceEntity;
  }

  async findByUserAndDate(
    userId: string,
    reminderDate: string
  ): Promise<MedicalReminderInstanceEntity[]> {
    const rows = await db
      .select()
      .from(medicalReminderInstance)
      .where(
        and(
          eq(medicalReminderInstance.userId, userId),
          eq(medicalReminderInstance.reminderDate, reminderDate)
        )
      )
      .orderBy(asc(medicalReminderInstance.reminderTime));
    return rows as MedicalReminderInstanceEntity[];
  }

  /**
   * Atomically claim pending instances by setting notifiedAt, then return them
   * with user email. This prevents duplicate notifications from concurrent cron runs.
   */
  async claimPendingByDateAndTime(
    reminderDate: string,
    reminderTime: string
  ): Promise<MedicalReminderInstanceEntity[]> {
    // Step 1: Atomically claim unclaimed instances by setting notifiedAt
    const claimed = await db
      .update(medicalReminderInstance)
      .set({ notifiedAt: new Date().toISOString() })
      .where(
        and(
          eq(medicalReminderInstance.reminderDate, reminderDate),
          eq(medicalReminderInstance.status, "pending"),
          lte(medicalReminderInstance.reminderTime, reminderTime),
          isNull(medicalReminderInstance.notifiedAt)
        )
      )
      .returning();

    if (!claimed.length) return [];

    // Step 2: Fetch user emails for claimed instances
    const claimedIds = claimed.map((c) => c.id);
    const rows = await db
      .select({
        instance: medicalReminderInstance,
        userEmail: user.email,
      })
      .from(medicalReminderInstance)
      .leftJoin(user, eq(medicalReminderInstance.userId, user.id))
      .where(inArray(medicalReminderInstance.id, claimedIds));

    return claimed.map((c) => {
      const row = rows.find((r) => (r.instance as any).id === c.id);
      return {
        ...(c as MedicalReminderInstanceEntity),
        userEmail: row?.userEmail || undefined,
      };
    });
  }

  async updateInstance(
    id: string,
    status: MedicalReminderInstanceStatus,
    extra?: {
      respondedAt?: string | null;
      notifiedAt?: string | null;
      reminderDate?: string;
      reminderTime?: string;
    }
  ): Promise<MedicalReminderInstanceEntity | null> {
    const setData: Record<string, unknown> = {
      status,
      updatedAt: new Date().toISOString(),
    };
    if (extra?.respondedAt !== undefined)
      setData.respondedAt = extra.respondedAt;
    if (extra?.notifiedAt !== undefined)
      setData.notifiedAt = extra.notifiedAt;
    if (extra?.reminderDate !== undefined)
      setData.reminderDate = extra.reminderDate;
    if (extra?.reminderTime !== undefined)
      setData.reminderTime = extra.reminderTime;

    const rows = await db
      .update(medicalReminderInstance)
      .set(setData)
      .where(eq(medicalReminderInstance.id, id))
      .returning();
    return rows.length
      ? (rows[0] as MedicalReminderInstanceEntity)
      : null;
  }

  async markNotified(id: string): Promise<void> {
    await db
      .update(medicalReminderInstance)
      .set({ notifiedAt: new Date().toISOString() })
      .where(eq(medicalReminderInstance.id, id));
  }

  async bulkCreate(instances: CreateInstanceData[]): Promise<void> {
    if (!instances.length) return;
    await db
      .insert(medicalReminderInstance)
      .values(instances)
      .onConflictDoNothing();
  }

  async findByScheduleTimeAndDate(
    scheduleTimeId: string,
    reminderDate: string
  ): Promise<MedicalReminderInstanceEntity | null> {
    const rows = await db
      .select()
      .from(medicalReminderInstance)
      .where(
        and(
          eq(medicalReminderInstance.scheduleTimeId, scheduleTimeId),
          eq(medicalReminderInstance.reminderDate, reminderDate)
        )
      )
      .limit(1);
    return rows.length ? (rows[0] as MedicalReminderInstanceEntity) : null;
  }

  async deleteByScheduleTimeAndDate(
    scheduleTimeId: string,
    reminderDate: string
  ): Promise<void> {
    await db
      .delete(medicalReminderInstance)
      .where(
        and(
          eq(medicalReminderInstance.scheduleTimeId, scheduleTimeId),
          eq(medicalReminderInstance.reminderDate, reminderDate),
          eq(medicalReminderInstance.status, "pending")
        )
      );
  }

  async deleteByScheduleId(scheduleId: string): Promise<void> {
    await db
      .delete(medicalReminderInstance)
      .where(eq(medicalReminderInstance.scheduleId, scheduleId));
  }

  async deleteFuturePendingByScheduleId(
    scheduleId: string,
    fromDate: string
  ): Promise<void> {
    await db
      .delete(medicalReminderInstance)
      .where(
        and(
          eq(medicalReminderInstance.scheduleId, scheduleId),
          eq(medicalReminderInstance.status, "pending"),
          gte(medicalReminderInstance.reminderDate, fromDate)
        )
      );
  }

  async getHistory(
    userId: string,
    pagination: PaginationParams
  ): Promise<PaginatedResult<MedicalReminderInstanceEntity>> {
    const page = pagination?.page || 1;
    const limit = pagination?.limit || 10;
    const offset = (page - 1) * limit;

    const sortFn =
      pagination?.sortOrder === "asc" ? asc : desc;

    const conditions = [
      eq(medicalReminderInstance.userId, userId),
      ne(medicalReminderInstance.status, "pending"),
    ];

    const [rows, totalResult] = await Promise.all([
      db
        .select()
        .from(medicalReminderInstance)
        .where(and(...conditions))
        .orderBy(sortFn(medicalReminderInstance.updatedAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: count() })
        .from(medicalReminderInstance)
        .where(and(...conditions)),
    ]);

    const total = totalResult[0]?.count || 0;
    return {
      data: rows as MedicalReminderInstanceEntity[],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

export const medicalReminderInstanceRepository =
  new MedicalReminderInstanceRepository();
