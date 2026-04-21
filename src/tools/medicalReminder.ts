import logger from "@/config/logger";
import { medicalReminderScheduleService } from "@/service/medicalReminderScheduleService";
import {
  createPendingToolCall,
  registerToolHandler,
  ToolResponseResult,
} from "@/service/pendingToolCallService";
import {
  formatDate as formatDateTime,
  getInstructions,
} from "@/tools/toolResultsProcessor";
import { isValidUUID } from "@/util/idgen";
import type { ConversationData, SSEStream } from "@/util/llmChatStream";
import { tool } from "ai";
import dayjs from "dayjs";
import "dayjs/locale/th";
import { z } from "zod";

const formatDateForList = (date: string | undefined): string => {
  if (!date) return "";
  try {
    return dayjs(date).format("YYYY-MM-DD HH:mm:ss");
  } catch (e) {
    return date;
  }
};

/** Format reminders for list_reminder output. Shared by tool and list_reminder handler. */
function formatMedicationRemindersForList(
  reminders: Array<{
    id: string;
    medicalName: string;
    dose: number;
    doseUnit: string;
    repeatType: string;
    mealTiming: string;
    dayOfWeeks?: string[];
    dateOfMonths?: number[];
    startDate?: string;
    endDate?: string;
    timezone?: string | null;
    medicalReminderScheduleTimes?: Array<{
      mealTiming?: string;
      mealPeriod: string;
      reminderTime: string;
    }>;
    recommendation?: unknown[];
  }>
): Array<Record<string, unknown>> {
  return reminders.map((reminder) => ({
    id: reminder.id,
    medicine_name: reminder.medicalName,
    repeat_type: reminder.repeatType,
    dose:
      reminder.dose != null
        ? `${reminder.dose} ${reminder.doseUnit}`
        : reminder.doseUnit,
    reminding_days: reminder.dayOfWeeks || [],
    date_of_months: reminder.dateOfMonths || [],
    start_date: formatDateForList(reminder.startDate ?? undefined),
    end_date: formatDateForList(reminder.endDate ?? undefined),
    medicine_reminder_schedule_times: (
      reminder.medicalReminderScheduleTimes || []
    ).map((t) => ({
      reminder_time: t.reminderTime,
      meal_timing: t.mealTiming ?? reminder.mealTiming,
      meal_period: t.mealPeriod,
    })),
    recommendation: reminder.recommendation || [],
    timezone: reminder.timezone ?? undefined,
  }));
}

export const toolListMedicalReminders = tool({
  parameters: z.object({}),
  execute: async (
    _args: {},
    context?: {
      userId?: string;
      stream?: SSEStream;
      saveAndSendConversation?: (
        conversationData: ConversationData,
        conversationId?: string
      ) => Promise<void>;
      toolCallId?: string;
      chatroomId?: string;
      responseToConversationId?: string;
    }
  ) => {
    try {
      logger.info({ userId: context?.userId }, "call list_reminder");
      const userId = context?.userId;

      if (!userId) {
        throw new Error("No userId in context");
      }

      if (!isValidUUID(userId)) {
        throw new Error("Invalid userId format");
      }

      if (
        context?.stream &&
        context?.saveAndSendConversation &&
        context?.toolCallId
      ) {
        const id = await createPendingToolCall({
          userId,
          toolName: "list_reminder",
          toolArgs: {},
          toolCallId: context.toolCallId,
          actionType: "edit-medical-reminder",
          stream: context.stream,
          chatroomId: context.chatroomId,
          responseToConversationId: context.responseToConversationId,
        });

        return JSON.stringify({
          is_success: true,
          instruction: "กรุณาดูหรือจัดการรายการในหน้ามอดัลที่เปิดให้",
          medication_reminders: [],
          id,
          pending: true,
        });
      }

      throw new Error("Stream context required for list_reminder tool");
    } catch (error) {
      logger.error({ error }, "Error in list_reminder");
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      logger.error(
        {
          message: errorMessage,
          stack: error instanceof Error ? error.stack : undefined,
          userId: context?.userId,
        },
        "Error details"
      );
      return JSON.stringify(
        {
          is_success: false,
          instruction: getInstructions().fail_message || "",
          medication_reminders: [],
        },
        null,
        2
      );
    }
  },
});

export const toolCreateMedicalReminder = tool({
  parameters: z.object({}),
  execute: async (
    _args: object,
    context?: {
      userId?: string;
      stream?: SSEStream;
      saveAndSendConversation?: (
        conversationData: ConversationData,
        conversationId?: string
      ) => Promise<void>;
      toolCallId?: string;
      chatroomId?: string;
      responseToConversationId?: string;
    }
  ) => {
    try {
      logger.info({ userId: context?.userId }, "call create_reminder");
      const userId = context?.userId;

      if (!userId) {
        throw new Error("No userId in context");
      }

      if (!isValidUUID(userId)) {
        throw new Error("Invalid userId format");
      }

      if (
        context?.stream &&
        context?.saveAndSendConversation &&
        context?.toolCallId
      ) {
        const id = await createPendingToolCall({
          userId,
          toolName: "create_reminder",
          toolArgs: {},
          toolCallId: context.toolCallId,
          actionType: "add-medical-reminder",
          stream: context.stream,
          chatroomId: context.chatroomId,
          responseToConversationId: context.responseToConversationId,
        });

        // Return immediately - tool execution will continue when frontend responds
        return JSON.stringify({
          is_success: true,
          instruction: "กรุณากรอกข้อมูลในฟอร์มที่เปิดให้",
          medication_reminder_info: {},
          id,
          pending: true,
        });
      }

      // If no stream context, this shouldn't happen in normal flow
      // But return error to be safe
      throw new Error("Stream context required for create_reminder tool");
    } catch (error) {
      logger.error({ error }, "Error in create_reminder");
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      logger.error({
        message: errorMessage,
        stack: error instanceof Error ? error.stack : undefined,
        userId: context?.userId,
      });

      return JSON.stringify(
        {
          is_success: false,
          instruction: getInstructions().create_reminder_fail || "",
          medication_reminder_info: {},
        },
        null,
        2
      );
    }
  },
});

// Register handler for create_reminder tool
// The modal already creates the reminder, so we just fetch and format the result
registerToolHandler(
  "create_reminder",
  async (
    userId,
    data: { cancelled?: boolean; error?: string; reminderId?: string }
  ): Promise<ToolResponseResult> => {
    // Handle cancellation
    if (data.cancelled) {
      return {
        is_success: false,
        instruction:
          "The user closed the popup or cancelled without completing the action. Acknowledge briefly and in a friendly way (e.g. ไม่เป็นไรครับ) and offer to help with something else. Do not suggest they try the same action again or imply they did something wrong.",
        medication_reminder_info: {},
      };
    }

    // Check if there's an error from the frontend
    if (data.error) {
      return {
        is_success: false,
        instruction: data.error || getInstructions().create_reminder_fail || "",
        medication_reminder_info: {},
      };
    }

    // Modal sends reminderId after creating the reminder
    if (data.reminderId) {
      const reminder =
        await medicalReminderScheduleService.getMedicalReminderById(
          data.reminderId,
          { userId }
        );

      if (!reminder) {
        throw new Error("Failed to get reminder details");
      }

      return {
        is_success: true,
        instruction: getInstructions().create_reminder_success || "",
        medication_reminder_info: {
          medicine_name: reminder.medicalName,
          repeat_type: reminder.repeatType,
          dose:
            reminder.dose != null
              ? `${reminder.dose} ${reminder.doseUnit}`
              : reminder.doseUnit,
          reminding_days: reminder.dayOfWeeks || [],
          date_of_months: reminder.dateOfMonths || [],
          start_date: reminder.startDate
            ? formatDateTime(reminder.startDate)
            : "",
          end_date: reminder.endDate ? formatDateTime(reminder.endDate) : "",
          medicine_reminder_schedule_times: (
            reminder.medicalReminderScheduleTimes || []
          ).map((t) => ({
            reminder_time: t.reminderTime,
            meal_timing: t.mealTiming ?? reminder.mealTiming,
            meal_period: t.mealPeriod,
          })),
          recommendation: reminder.recommendation || [],
          timezone: reminder.timezone ?? undefined,
        },
      };
    }

    // If no reminderId and no error, return success anyway (modal handled it)
    return {
      is_success: true,
      instruction: getInstructions().create_reminder_success || "",
      medication_reminder_info: {},
    };
  }
);

// Register handler for list_reminder (edit/delete flow: open EditMedicalReminderModal, on done fetch list and return)
registerToolHandler(
  "list_reminder",
  async (userId, data: { cancelled?: boolean; completed?: boolean }) => {
    if (data.cancelled) {
      return {
        is_success: false,
        instruction:
          "The user closed the popup or cancelled without completing the action. Acknowledge briefly and in a friendly way (e.g. ไม่เป็นไรครับ) and offer to help with something else. Do not suggest they try the same action again or imply they did something wrong.",
        medication_reminders: [],
      };
    }

    const reminders = await medicalReminderScheduleService.listMedicalReminders(
      { userId }
    );
    const medication_reminders = formatMedicationRemindersForList(
      reminders || []
    );

    return {
      is_success: true,
      instruction: getInstructions().list_reminder || "",
      medication_reminders,
    };
  }
);
