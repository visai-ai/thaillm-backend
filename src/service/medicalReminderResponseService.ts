import logger from "@/config/logger";
import dayjs from "dayjs";
import "@/util/util"; // ensures dayjs timezone plugin is loaded
import {
  medicalReminderInstanceRepository,
  MedicalReminderInstanceEntity,
} from "@/repository/medicalReminderInstanceRepository";
import { ErrorResponse } from "@/util/error";
import { HTTP_STATUS } from "@/constants/http-status";

export type ResponseType = "accepted" | "skipped" | "postponed";

export class MedicalReminderResponseService {
  async makeResponseMedicalReminder(
    instanceId: string,
    responseType: ResponseType,
    userId: string,
    options?: { postponeUntil?: string }
  ): Promise<MedicalReminderInstanceEntity> {
    const instance =
      await medicalReminderInstanceRepository.findById(instanceId);

    if (!instance) {
      throw new ErrorResponse({
        error: "Reminder instance not found",
        code: "NOT_FOUND",
        httpStatus: HTTP_STATUS.NOT_FOUND,
      });
    }

    if (instance.userId !== userId) {
      throw new ErrorResponse({
        error: "Forbidden",
        code: "FORBIDDEN",
        httpStatus: HTTP_STATUS.FORBIDDEN,
      });
    }

    // For postpone: move the instance's date/time directly
    if (responseType === "postponed") {
      if (!options?.postponeUntil) {
        throw new ErrorResponse({
          error: "postponeUntil is required when responseType is postponed",
          code: "BAD_REQUEST",
          httpStatus: HTTP_STATUS.BAD_REQUEST,
        });
      }
      const newDate = dayjs(options.postponeUntil).tz("Asia/Bangkok").format("YYYY-MM-DD");
      const newTime = dayjs(options.postponeUntil).tz("Asia/Bangkok").format("HH:mm:ss");

      // If moving to a different date, handle the target date's existing instance
      if (newDate !== instance.reminderDate) {
        const existing = await medicalReminderInstanceRepository.findByScheduleTimeAndDate(
          instance.scheduleTimeId,
          newDate
        );
        if (existing && existing.status !== "pending") {
          // Target date already has a responded instance — can't overwrite it
          throw new ErrorResponse({
            error: "Cannot postpone to a date that already has a responded reminder",
            code: "BAD_REQUEST",
            httpStatus: HTTP_STATUS.BAD_REQUEST,
          });
        }
        if (existing) {
          await medicalReminderInstanceRepository.deleteByScheduleTimeAndDate(
            instance.scheduleTimeId,
            newDate
          );
        }
      }

      // Keep status as "pending" so the cron picks it up at the new time
      let updated;
      try {
        updated = await medicalReminderInstanceRepository.updateInstance(
          instanceId,
          "pending",
          { reminderDate: newDate, reminderTime: newTime, respondedAt: null, notifiedAt: null }
        );
      } catch (err: any) {
        if (err?.message?.includes("unique") || err?.message?.includes("constraint")) {
          throw new ErrorResponse({
            error: "Cannot postpone — target date/time already has a reminder",
            code: "BAD_REQUEST",
            httpStatus: HTTP_STATUS.BAD_REQUEST,
          });
        }
        throw err;
      }

      if (!updated) {
        throw new ErrorResponse({
          error: "Failed to update reminder instance",
          code: "INTERNAL_SERVER_ERROR",
          httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
        });
      }

      logger.info(
        { instanceId, newDate, newTime },
        "Postponed reminder — moved instance date/time"
      );

      return updated;
    }

    const updated = await medicalReminderInstanceRepository.updateInstance(
      instanceId,
      responseType as "accepted" | "skipped",
      {
        respondedAt: new Date().toISOString(),
      }
    );

    if (!updated) {
      throw new ErrorResponse({
        error: "Failed to update reminder instance",
        code: "INTERNAL_SERVER_ERROR",
        httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
      });
    }

    logger.info(
      { instanceId, responseType, userId },
      "Medical reminder response recorded"
    );

    return updated;
  }
}

export const medicalReminderResponseService =
  new MedicalReminderResponseService();
