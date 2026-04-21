import {
  and,
  desc,
  eq,
  isNull,
} from "drizzle-orm";
import {
  DayOfMonth,
  DayOfWeek,
  MealPeriod,
  MealTiming,
  MedicalReminderRepeatType,
  medicalReminderSchedule,
  medicalReminderScheduleTime,
  MedicineConsumeSuggestionType,
} from "../../drizzle/schema";
import { db } from "../db";

import {
  CreateMedicalReminderRequestSchema,
  UpdateMedicalReminderRequestSchema,
} from "@/route/medicalReminderSchedule/schema";
import z from "zod";

export interface MedicalReminderScheduleEntity {
  id: string;
  userId?: string | null;
  medicalName: string;
  createdAt?: string;
  repeatType: MedicalReminderRepeatType;
  dose: number;
  startDate?: string; // format "YYYY-MM-DD"
  endDate?: string; // format "YYYY-MM-DD"
  status: string;
  dayOfWeeks?: string[]; // e.g., ["sunday", "monday"]
  dateOfMonths: DayOfMonth[]; // 1-31, 0 for last day of month
  doseUnit: string;
  medicalReminderScheduleTimes?: {
    id: string;
    mealTiming: MealTiming;
    mealPeriod: MealPeriod;
    reminderTime: string; // format "HH:MM"
    notifiedAt?: string | null;
    postponeUntil?: string | null;
  }[];
  recommendation?: MedicineConsumeSuggestionType[];
  userEmail?: string;
}

export type CreateMedicalReminderScheduleData = z.infer<
  typeof CreateMedicalReminderRequestSchema
>;

export interface FindScheduleAndTimesParams {
  userId?: string;
  id?: string;
}

export interface FindScheduleAndTimesByIdParams {
  userId?: string;
}

export type UpdateMedicalReminderScheduleData = z.infer<
  typeof UpdateMedicalReminderRequestSchema
>;

export interface FindByIdfilter {
  userId?: string;
}

export interface MedicalReminderScheduleAndTimes {
  id: string;
  userId: string;
  medicalName: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  repeatType: MedicalReminderRepeatType;
  dose: number;
  notifiedAt?: string | null;
  startDate?: string; // format "YYYY-MM-DD"
  endDate?: string; // format "YYYY-MM-DD"
  status: string;
  dayOfWeeks?: DayOfWeek[]; // e.g., ["sunday", "monday"]
  dateOfMonths: DayOfMonth[]; // 1-31, 0 for last day of month
  doseUnit: string;
  mealTiming: MealTiming;
  timezone?: string | null;
  recommendation: MedicineConsumeSuggestionType[];
  medicalReminderScheduleTimes: {
    id: string;
    mealTiming?: MealTiming;
    mealPeriod: MealPeriod;
    reminderTime: string; // format "HH:MM"
  }[];
}

export interface FindGroupedMedicalReminderParams {
  userId?: string;
}
export class MedicalReminderScheduleRepository {
  async findById(
    id: string,
    filter?: FindByIdfilter
  ): Promise<MedicalReminderScheduleEntity | null> {
    const query = db.select().from(medicalReminderSchedule);
    const conditions = [
      eq(medicalReminderSchedule.id, id),
      isNull(medicalReminderSchedule.deletedAt),
    ];
    if (filter && filter.userId) {
      conditions.push(eq(medicalReminderSchedule.userId, filter.userId));
    }
    const rows = await query.where(and(...conditions)).limit(1);
    if (!rows.length) return null;
    return rows[0] as MedicalReminderScheduleEntity;
  }

  async create(
    data: CreateMedicalReminderScheduleData
  ): Promise<MedicalReminderScheduleEntity> {
    return await db.transaction(async (trx) => {
      const insertData = {
        ...data,
        medicineConsumeSuggestion: data.recommendation || [],
      };
      const rows = await trx
        .insert(medicalReminderSchedule)
        .values(insertData)
        .returning();
      const schedule = rows[0] as MedicalReminderScheduleEntity;
      const ids = [] as {
        id: string;
        mealTiming: MealTiming;
        mealPeriod: MealPeriod;
        reminderTime: string;
      }[];

      for (const time of data.medicalReminderScheduleTimes || []) {
        const item = await trx
          .insert(medicalReminderScheduleTime)
          .values({
            schedulerId: schedule.id,
            mealTiming: time.mealTiming as MealTiming,
            mealPeriod: time.mealPeriod as MealPeriod,
            reminderTime: time.reminderTime,
          })
          .returning({ id: medicalReminderScheduleTime.id });

        if (!item.length) {
          throw new Error("Failed to create medical reminder schedule time");
        }

        ids.push({
          id: item[0].id, // Extract the ID from the returned result
          mealTiming: time.mealTiming,
          mealPeriod: time.mealPeriod,
          reminderTime: time.reminderTime,
        });
      }

      return { ...schedule, medicalReminderScheduleTimes: ids };
    });
  }

  async updateStatus(id: string, status: string): Promise<boolean> {
    const result = await db
      .update(medicalReminderSchedule)
      .set({ status })
      .where(eq(medicalReminderSchedule.id, id))
      .returning();

    return result.length > 0;
  }

  async update(
    id: string,
    data: UpdateMedicalReminderScheduleData
  ): Promise<MedicalReminderScheduleEntity | null> {
    return await db.transaction(async (trx) => {
      // Update the main schedule
      const updatedRows = await trx
        .update(medicalReminderSchedule)
        .set(data)
        .where(eq(medicalReminderSchedule.id, id))
        .returning();

      if (!updatedRows.length) return null;

      const updatedSchedule = updatedRows[0] as MedicalReminderScheduleEntity;

      // Soft-delete existing schedule times to preserve response history
      await trx
        .update(medicalReminderScheduleTime)
        .set({ deletedAt: new Date().toISOString() })
        .where(eq(medicalReminderScheduleTime.schedulerId, id));

      // Insert new schedule times if provided
      const newTimes = [];
      for (const time of data.medicalReminderScheduleTimes || []) {
        const insertedTime = await trx
          .insert(medicalReminderScheduleTime)
          .values({
            schedulerId: id,
            mealTiming: time.mealTiming as MealTiming,
            mealPeriod: time.mealPeriod as MealPeriod,
            reminderTime: time.reminderTime,
          })
          .returning({ id: medicalReminderScheduleTime.id });

        if (!insertedTime.length) {
          throw new Error("Failed to update medical reminder schedule times");
        }

        newTimes.push({
          id: insertedTime[0].id,
          mealTiming: time.mealTiming,
          mealPeriod: time.mealPeriod,
          reminderTime: time.reminderTime,
        });
      }

      return { ...updatedSchedule, medicalReminderScheduleTimes: newTimes };
    });
  }

  async delete(
    id: string,
    deleteParams?: { userId: string }
  ): Promise<boolean> {
    return await db.transaction(async (trx) => {
      const deletedAt = new Date().toISOString();

      // Soft delete the schedule
      const scheduleResult = await trx
        .update(medicalReminderSchedule)
        .set({ deletedAt })
        .where(eq(medicalReminderSchedule.id, id))
        .returning();

      if (scheduleResult.length === 0) {
        return false;
      }

      // Soft delete all related schedule times
      await trx
        .update(medicalReminderScheduleTime)
        .set({ deletedAt })
        .where(eq(medicalReminderScheduleTime.schedulerId, id));

      return true;
    });
  }

  async findScheduleAndTimes(
    params: FindScheduleAndTimesParams
  ): Promise<MedicalReminderScheduleAndTimes[] | null> {
    const { userId } = params;

    const query = db
      .select({
        schedule: medicalReminderSchedule,
        times: medicalReminderScheduleTime,
      })
      .from(medicalReminderSchedule)
      .leftJoin(
        medicalReminderScheduleTime,
        and(
          eq(
            medicalReminderSchedule.id,
            medicalReminderScheduleTime.schedulerId
          ),
          isNull(medicalReminderScheduleTime.deletedAt)
        )
      );

    const conditions = [isNull(medicalReminderSchedule.deletedAt)];
    if (userId) {
      conditions.push(eq(medicalReminderSchedule.userId, userId));
    }
    if (params.id) {
      conditions.push(eq(medicalReminderSchedule.id, params.id));
    }

    if (conditions.length > 0) {
      query.where(and(...conditions));
    }

    query.orderBy(desc(medicalReminderSchedule.createdAt));

    const rows = await query;

    if (!rows.length) return null;

    const groupedSchedules: Record<string, MedicalReminderScheduleAndTimes> =
      {};

    rows.forEach((row) => {
      const scheduleId = row.schedule.id;
      const mealTiming = row.times?.mealTiming as MealTiming;
      if (!groupedSchedules[scheduleId]) {
        groupedSchedules[scheduleId] = {
          id: row.schedule.id,
          mealTiming: mealTiming,
          timezone: row.schedule.timezone ?? undefined,
          recommendation: row.schedule.medicineConsumeSuggestion || [],
          userId: row.schedule.userId!,
          medicalName: row.schedule.medicalName || "",
          createdAt: row.schedule.createdAt!,
          repeatType: row.schedule.repeatType!,
          dose: row.schedule.dose || 0,
          startDate: row.schedule.startDate!,
          endDate: row.schedule.endDate!,
          status: row.schedule.status!,
          dayOfWeeks: row.schedule.dayOfWeeks as DayOfWeek[] | undefined,
          dateOfMonths: row.schedule.dateOfMonths!,
          doseUnit: row.schedule.doseUnit!,
          medicalReminderScheduleTimes: [],
        };
      }

      if (row.times) {
        groupedSchedules[scheduleId].medicalReminderScheduleTimes.push({
          id: row.times.id,
          mealTiming: row.times.mealTiming as MealTiming,
          mealPeriod: row.times.mealPeriod,
          reminderTime: row.times.reminderTime as string,
        });
      }
    });

    return Object.values(groupedSchedules);
  }
  async findScheduleAndTimesById(
    id: string,
    params: FindScheduleAndTimesByIdParams
  ): Promise<MedicalReminderScheduleAndTimes | null> {
    const rows = await this.findScheduleAndTimes({
      id,
      userId: params.userId,
    });
    if (!rows || rows.length === 0) return null;
    return rows[0];
  }

}

export const medicalReminderScheduleRepository =
  new MedicalReminderScheduleRepository();
