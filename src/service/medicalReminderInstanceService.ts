import dayjs from "dayjs";
import logger from "@/config/logger";
import { getCurrentDate } from "@/util/util";
import {
  CreateInstanceData,
  medicalReminderInstanceRepository,
} from "@/repository/medicalReminderInstanceRepository";
import { MedicalReminderScheduleAndTimes } from "@/repository/medicalReminderScheduleRepository";
import { MealTiming } from "drizzle/schema";

const ROLLING_WINDOW_DAYS = 30;

export class MedicalReminderInstanceService {
  /**
   * Generate all instances for a schedule from today onward.
   * Uses onConflictDoNothing so it's safe to call multiple times.
   */
  async generateInstances(
    schedule: MedicalReminderScheduleAndTimes
  ): Promise<number> {
    const tz = schedule.timezone || "Asia/Bangkok";
    const dates = this.expandDates(schedule, tz);
    const instances: CreateInstanceData[] = [];

    const todayStr = dayjs().tz(tz).format("YYYY-MM-DD");
    const currentTimeHHMM = dayjs().tz(tz).format("HH:mm");

    for (const dateStr of dates) {
      for (const slot of schedule.medicalReminderScheduleTimes) {
        // Skip instances where the time has already passed today
        if (dateStr === todayStr && slot.reminderTime.substring(0, 5) < currentTimeHHMM) {
          continue;
        }

        instances.push({
          scheduleId: schedule.id,
          scheduleTimeId: slot.id,
          userId: schedule.userId,
          reminderDate: dateStr,
          reminderTime: slot.reminderTime,
          medicalName: schedule.medicalName,
          dose: schedule.dose,
          doseUnit: schedule.doseUnit,
          mealTiming: (slot.mealTiming || schedule.mealTiming) as MealTiming,
          mealPeriod: slot.mealPeriod,
        });
      }
    }

    if (instances.length > 0) {
      for (let i = 0; i < instances.length; i += 500) {
        await medicalReminderInstanceRepository.bulkCreate(
          instances.slice(i, i + 500)
        );
      }
      logger.info(
        { scheduleId: schedule.id, count: instances.length },
        "Generated reminder instances"
      );
    }

    return instances.length;
  }

  /**
   * On schedule update: delete future pending instances and regenerate.
   */
  async regenerateInstances(
    schedule: MedicalReminderScheduleAndTimes
  ): Promise<number> {
    const tz = schedule.timezone || "Asia/Bangkok";
    const today = dayjs().tz(tz).format("YYYY-MM-DD");

    await medicalReminderInstanceRepository.deleteFuturePendingByScheduleId(
      schedule.id,
      today
    );

    return this.generateInstances(schedule);
  }

  /**
   * Expand a schedule's repeat rules into date strings (YYYY-MM-DD).
   * Only generates from today onward (never in the past).
   */
  private expandDates(
    schedule: MedicalReminderScheduleAndTimes,
    tz: string
  ): string[] {
    const today = dayjs().tz(tz).startOf("day");
    const start = schedule.startDate
      ? dayjs(schedule.startDate).tz(tz).startOf("day")
      : today;

    // Open-ended recurring schedules use a 30-day rolling window
    // does_not_repeat/daily without endDate defaults to startDate (single day)
    const end = schedule.endDate
      ? dayjs(schedule.endDate).tz(tz).startOf("day")
      : (schedule.repeatType === "does_not_repeat" || schedule.repeatType === "daily")
        ? start
        : today.add(ROLLING_WINDOW_DAYS, "day");

    // Don't generate instances before today
    const effectiveStart = start.isBefore(today, "day") ? today : start;

    const dates: string[] = [];
    let cursor = effectiveStart;

    while (
      cursor.isSame(end, "day") ||
      cursor.isBefore(end, "day")
    ) {
      if (this.shouldIncludeDate(schedule, cursor)) {
        dates.push(cursor.format("YYYY-MM-DD"));
      }
      cursor = cursor.add(1, "day");
    }

    return dates;
  }

  /**
   * Check if a specific date matches the schedule's repeat rules.
   */
  private shouldIncludeDate(
    schedule: MedicalReminderScheduleAndTimes,
    date: dayjs.Dayjs
  ): boolean {
    switch (schedule.repeatType) {
      case "does_not_repeat":
        return true;

      case "daily":
        return true;

      case "weekly": {
        const dayName = date.format("dddd").toLowerCase();
        return (schedule.dayOfWeeks || []).includes(dayName as any);
      }

      case "monthly": {
        const dayOfMonth = date.date();
        const lastDay = date.endOf("month").date();
        return (schedule.dateOfMonths || []).some((d) => {
          if (d === 0) return dayOfMonth === lastDay;
          if (d > lastDay) return dayOfMonth === lastDay;
          return d === dayOfMonth;
        });
      }

      default:
        return false;
    }
  }
}

export const medicalReminderInstanceService =
  new MedicalReminderInstanceService();
