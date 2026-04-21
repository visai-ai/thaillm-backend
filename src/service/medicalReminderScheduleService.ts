import appConfig from "@/config/appConfig";
import logger from "@/config/logger";
import { medicalReminderInstanceRepository } from "@/repository/medicalReminderInstanceRepository";
import { notificationRepository } from "@/repository/notificationRepository";
import {
  CreateMedicalReminderRequestSchema,
  UpComingMedicalReminderScheduleTime,
  UpdateMedicalReminderRequestSchema,
} from "@/route/medicalReminderSchedule/schema";
import { ErrorResponse } from "@/util/error";
import { HTTP_STATUS } from "@/constants/http-status";
import dayjs from "dayjs";
import { getCurrentDate } from "@/util/util";
import { MedicineConsumeSuggestionType } from "drizzle/schema";

import { PaginatedResult, PaginationParams } from "../repository/base";
import {
  CreateMedicalReminderScheduleData,
  FindGroupedMedicalReminderParams,
  FindScheduleAndTimesByIdParams,
  MedicalReminderScheduleAndTimes,
  MedicalReminderScheduleEntity,
  medicalReminderScheduleRepository,
  UpdateMedicalReminderScheduleData,
} from "../repository/medicalReminderScheduleRepository";
import { medicalReminderInstanceService } from "./medicalReminderInstanceService";
import mailerService from "./mailerService";
import { pushNotificationService } from "./pushNotificationService";

export interface MedicalReminderHistory {
  id: string;
  medicalName: string;
  scheduleTimeStatus: string;
  mealPeriod: string;
  mealTiming: string;
  scheduleTimeId: string;
  updatedAt: string;
}

export class MedicalReminderScheduleService {
  private isProcessingReminders = false;

  // ─── CRUD ───────────────────────────────────────────────

  async getMedicalReminderById(
    id: string,
    params: FindScheduleAndTimesByIdParams
  ): Promise<MedicalReminderScheduleAndTimes | null> {
    const resp =
      await medicalReminderScheduleRepository.findScheduleAndTimesById(
        id,
        params
      );
    if (resp === null) {
      throw new ErrorResponse({
        error: "Medical reminder not found",
        code: "NOT_FOUND",
        httpStatus: HTTP_STATUS.NOT_FOUND,
      });
    }
    return resp;
  }

  async listMedicalReminders(
    params: FindGroupedMedicalReminderParams
  ): Promise<MedicalReminderScheduleAndTimes[]> {
    const resp =
      await medicalReminderScheduleRepository.findScheduleAndTimes(params);
    return resp || [];
  }

  async createMedicalReminder(
    data: CreateMedicalReminderScheduleData
  ): Promise<MedicalReminderScheduleEntity> {
    if (!data || typeof data !== "object") {
      throw new ErrorResponse({
        error: "Invalid data provided",
        code: "BAD_REQUEST",
        httpStatus: HTTP_STATUS.BAD_REQUEST,
      });
    }

    const check = CreateMedicalReminderRequestSchema.safeParse(data);
    if (!check.success) {
      throw new ErrorResponse({
        error: check.error.errors.map((e) => e.message).join(", "),
        code: "BAD_REQUEST",
        httpStatus: HTTP_STATUS.BAD_REQUEST,
      });
    }

    const validatedData = this.validateMedicalReminderData(data);

    const schedule = await medicalReminderScheduleRepository.create(validatedData);

    const fullSchedule =
      await medicalReminderScheduleRepository.findScheduleAndTimesById(
        schedule.id,
        { userId: schedule.userId || undefined }
      );
    if (fullSchedule) {
      await medicalReminderInstanceService.generateInstances(fullSchedule);
    }

    return schedule;
  }

  async updateMedicalReminder(
    id: string,
    data: UpdateMedicalReminderScheduleData
  ): Promise<MedicalReminderScheduleEntity | null> {
    const check = UpdateMedicalReminderRequestSchema.safeParse(data);
    if (!check.success) {
      throw new ErrorResponse({
        error: check.error.errors.map((e) => e.message).join(", "),
        code: "BAD_REQUEST",
        httpStatus: HTTP_STATUS.BAD_REQUEST,
      });
    }

    const validatedData = this.validateMedicalReminderData(data);

    const updated = await medicalReminderScheduleRepository.update(id, validatedData);
    if (!updated) return null;

    const fullSchedule =
      await medicalReminderScheduleRepository.findScheduleAndTimesById(id, {
        userId: updated.userId || undefined,
      });
    if (fullSchedule) {
      await medicalReminderInstanceService.regenerateInstances(fullSchedule);
    }

    return updated;
  }

  async deleteMedicalReminder(id: string, userId: string): Promise<boolean> {
    const reminder = await medicalReminderScheduleRepository.findById(id);
    if (!reminder) {
      throw new ErrorResponse({
        error: "Medical reminder not found",
        code: "NOT_FOUND",
        httpStatus: HTTP_STATUS.NOT_FOUND,
      });
    }
    if (reminder.userId !== userId) {
      throw new ErrorResponse({
        error: "You do not have permission to delete this medical reminder",
        code: "FORBIDDEN",
        httpStatus: HTTP_STATUS.FORBIDDEN,
      });
    }

    // Only delete future pending instances — keep responded ones for history
    await medicalReminderInstanceRepository.deleteFuturePendingByScheduleId(
      id,
      getCurrentDate()
    );
    return medicalReminderScheduleRepository.delete(id);
  }

  // ─── Validation ─────────────────────────────────────────

  private validateMedicalReminderData<T extends CreateMedicalReminderScheduleData | UpdateMedicalReminderScheduleData>(
    inputData: T
  ): T {
    const data = { ...inputData };
    if (!data.startDate) {
      throw new ErrorResponse({
        error: "startDate is required",
        code: "BAD_REQUEST",
        httpStatus: HTTP_STATUS.BAD_REQUEST,
      });
    }

    if (data.startDate && typeof data.startDate === "string") {
      data.startDate = dayjs(data.startDate).toISOString();
    }
    if (data.endDate && typeof data.endDate === "string") {
      data.endDate = dayjs(data.endDate).toISOString();
    }

    switch (data.repeatType) {
      case "weekly":
        if (!Array.isArray(data.dayOfWeeks) || !data.dayOfWeeks.length) {
          throw new ErrorResponse({
            error: "dayOfWeeks is required for weekly repeat type",
            code: "BAD_REQUEST",
            httpStatus: HTTP_STATUS.BAD_REQUEST,
          });
        }
        break;
      case "monthly":
        if (!Array.isArray(data.dateOfMonths) || !data.dateOfMonths.length) {
          throw new ErrorResponse({
            error: "dateOfMonth is required for monthly repeat type",
            code: "BAD_REQUEST",
            httpStatus: HTTP_STATUS.BAD_REQUEST,
          });
        }
        break;
      case "daily":
        if (!data.startDate || !data.endDate) {
          throw new ErrorResponse({
            error:
              "startDate and endDate are required for daily repeat type",
            code: "BAD_REQUEST",
            httpStatus: HTTP_STATUS.BAD_REQUEST,
          });
        }
        break;
    }
    return data;
  }

  // ─── Upcoming Reminders ─────────────────────────────────

  async getUpcomingMedicalReminders(
    userId: string
  ): Promise<UpComingMedicalReminderScheduleTime[]> {
    const today = getCurrentDate();
    const instances =
      await medicalReminderInstanceRepository.findByUserAndDate(userId, today);

    return instances.map((i) => ({
      instanceId: i.id,
      scheduleId: i.scheduleId,
      scheduleTimeId: i.scheduleTimeId,
      medicalName: i.medicalName,
      dose: i.dose,
      doseUnit: i.doseUnit,
      mealTiming: i.mealTiming,
      mealPeriod: i.mealPeriod,
      date: i.reminderDate,
      time: i.reminderTime.substring(0, 5),
      scheduleTimeStatus: i.status,
    }));
  }

  // ─── History ────────────────────────────────────────────

  async getHistoryMedicalReminder(
    userId: string,
    paginationParams: PaginationParams
  ): Promise<PaginatedResult<MedicalReminderHistory>> {
    const result = await medicalReminderInstanceRepository.getHistory(
      userId,
      paginationParams
    );

    return {
      data: result.data.map((i) => ({
        id: i.id,
        medicalName: i.medicalName,
        scheduleTimeStatus: i.status,
        mealPeriod: i.mealPeriod,
        mealTiming: i.mealTiming,
        scheduleTimeId: i.scheduleTimeId,
        updatedAt: i.respondedAt || i.updatedAt || "",
      })),
      pagination: result.pagination,
    };
  }

  // ─── Cron: Process Reminders ────────────────────────────

  async processReminders(currentTime: string): Promise<void> {
    if (this.isProcessingReminders) {
      logger.warn("processReminders already running, skipping this tick");
      return;
    }

    this.isProcessingReminders = true;
    try {
      await this.processRemindersInternal(currentTime);
    } finally {
      this.isProcessingReminders = false;
    }
  }

  private async processRemindersInternal(currentTime: string): Promise<void> {
    const today = getCurrentDate();
    const timeHHMM = currentTime.substring(0, 5);
    const timeForDb = timeHHMM + ":00";

    // Atomically claim pending instances (sets notifiedAt) to prevent duplicates
    const allToNotify =
      await medicalReminderInstanceRepository.claimPendingByDateAndTime(
        today,
        timeForDb
      );

    logger.info(
      { today, timeForDb, found: allToNotify.length },
      "Cron: checking for pending instances"
    );

    const mealTimingDisplayMap: Record<string, string> = {
      after_meal: "หลังอาหาร",
      before_meal: "ก่อนอาหาร",
      with_meal: "พร้อมอาหาร",
    };

    for (const instance of allToNotify) {
      try {
        if (!instance.userId) {
          logger.warn({ instanceId: instance.id }, "Skipping instance with no userId");
          continue;
        }

        // Save notification record
        const triggerAt = dayjs.tz(`${today} ${timeForDb}`, "Asia/Bangkok").toISOString();
        await notificationRepository.create({
          triggerAt,
          scheduleId: instance.scheduleId,
          scheduleTimeId: instance.scheduleTimeId,
          title: `Reminder ${instance.medicalName}`,
          reminderTime: instance.reminderTime,
          userId: instance.userId,
          message: `Message for ${instance.medicalName}`,
          status: "pending",
        });

        // Send email + push notification
        if (instance.userEmail) {
          await this.sendEmailReminder(
            instance.userEmail,
            {
              dose: `จำนวน ${instance.dose}`,
              medicalName: instance.medicalName,
              mealTiming: mealTimingDisplayMap[instance.mealTiming] || "ไม่ระบุ",
              scheduleDate: today,
              scheduleTime: instance.reminderTime.substring(0, 5),
            },
            instance.userId
          );
        } else {
          logger.warn(
            { instanceId: instance.id, userId: instance.userId },
            "No email found for user, skipping notification delivery"
          );
        }

        logger.info(
          { instanceId: instance.id, medicalName: instance.medicalName, time: timeHHMM },
          "Processed reminder instance"
        );
      } catch (error) {
        logger.error(
          { error, instanceId: instance.id },
          "Failed to process reminder instance"
        );
      }
    }
  }

  // ─── Email ───────────────────────────────────────────────

  async sendEmailReminder(
    email: string,
    body: {
      scheduleDate: string;
      scheduleTime: string;
      medicalName: string;
      dose: string;
      mealTiming: string;
      medicineConsumeSuggestion?: MedicineConsumeSuggestionType[];
    },
    userId?: string | null
  ) {
    const detailsUrl = appConfig.frontendBaseURL + "/app/medical-reminder";
    const templateData: Record<string, any> = {
      patientName: email,
      medicalName: body.medicalName,
      dose: body.dose,
      scheduleDate: body.scheduleDate,
      scheduleTime: body.scheduleTime,
      mealTiming: body.mealTiming,
      note: "",
      detailsUrl,
      year: new Date().getFullYear(),
    };
    if (body.medicineConsumeSuggestion) {
      templateData.medicineConsumeSuggestion = body.medicineConsumeSuggestion;
    }
    await mailerService.sendTemplateMailToQueue({
      to: email,
      subject: "แจ้งเตือนการทานยา",
      templateName: "medical-reminder",
      templateData,
      userId: userId,
    });

    if (userId) {
      const pushTitle = "แจ้งเตือนการทานยา";
      const pushBody = `${body.medicalName} ${body.dose} เวลา ${body.scheduleTime} ${body.mealTiming}`;
      try {
        await pushNotificationService.sendNotificationToUser(
          userId,
          pushTitle,
          pushBody,
          {
            type: "medical-reminder",
            medicalName: body.medicalName,
            dose: body.dose,
            mealTiming: body.mealTiming,
            scheduleDate: body.scheduleDate,
            scheduleTime: body.scheduleTime,
            url: "/app/medical-reminder",
            timestamp: new Date().toISOString(),
          }
        );
      } catch (error) {
        logger.error(
          { error, email, userId, medicalName: body.medicalName },
          "Failed to send medical reminder push notification"
        );
      }
    }
  }
}

export const medicalReminderScheduleService =
  new MedicalReminderScheduleService();
