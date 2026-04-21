import logger from "@/config/logger";
import { appointmentService } from "@/service/appointmentService";
import {
  createPendingToolCall,
  registerToolHandler,
  ToolResponseResult,
} from "@/service/pendingToolCallService";
import { formatDate, getInstructions } from "@/tools/toolResultsProcessor";
import { isValidUUID } from "@/util/idgen";
import type { ConversationData, SSEStream } from "@/util/llmChatStream";
import { tool } from "ai";
import "dayjs/locale/th";
import { z } from "zod";

export const toolListAppointment = tool({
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
      logger.info({ userId: context?.userId }, "call list_appointment");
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
          toolName: "list_appointment",
          toolArgs: {},
          toolCallId: context.toolCallId,
          actionType: "edit-appointment",
          stream: context.stream,
          chatroomId: context.chatroomId,
          responseToConversationId: context.responseToConversationId,
        });

        return JSON.stringify({
          is_success: true,
          instruction: "กรุณาดูหรือจัดการรายการในหน้ามอดัลที่เปิดให้",
          appointments: [],
          id,
          pending: true,
        });
      }

      throw new Error("Stream context required for list_appointment tool");
    } catch (error) {
      logger.error({ error }, "Error in list_appointment");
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
          appointments: [],
        },
        null,
        2
      );
    }
  },
});

export const toolCreateAppointment = tool({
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
      logger.info({ userId: context?.userId }, "call create_appointment");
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
          toolName: "create_appointment",
          toolArgs: {},
          toolCallId: context.toolCallId,
          actionType: "add-appointments",
          stream: context.stream,
          chatroomId: context.chatroomId,
          responseToConversationId: context.responseToConversationId,
        });

        return JSON.stringify({
          is_success: true,
          instruction: "กรุณากรอกข้อมูลในฟอร์มที่เปิดให้",
          appointment_info: {},
          id,
          pending: true,
        });
      }

      throw new Error("Stream context required for create_appointment tool");
    } catch (error) {
      logger.error({ error }, "Error in create_appointment");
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
          instruction: getInstructions().create_appointment_fail || "",
          appointment_info: {},
        },
        null,
        2
      );
    }
  },
});

// Register handler for create_appointment tool (form creates the appointment; we fetch and format the result)
registerToolHandler(
  "create_appointment",
  async (
    userId,
    data: { cancelled?: boolean; error?: string; appointmentId?: string }
  ): Promise<ToolResponseResult> => {
    if (data.cancelled) {
      return {
        is_success: false,
        instruction:
          "The user closed the popup or cancelled without completing the action. Acknowledge briefly and in a friendly way (e.g. ไม่เป็นไรครับ) and offer to help with something else. Do not suggest they try the same action again or imply they did something wrong.",
        appointment_info: {},
      };
    }

    if (data.error) {
      return {
        is_success: false,
        instruction:
          data.error || getInstructions().create_appointment_fail || "",
        appointment_info: {},
      };
    }

    if (data.appointmentId) {
      const appointment = await appointmentService.getAppointmentById(
        data.appointmentId,
        { userId }
      );

      if (!appointment) {
        throw new Error("Failed to get appointment details");
      }

      return {
        is_success: true,
        instruction: getInstructions().create_appointment_success || "",
        appointment_info: {
          appointment_date: formatDate(appointment.appointmentDate),
          reason: appointment.reason,
          hospital_name: appointment.hospitalName || "",
          description: appointment.description || "",
          note: appointment.note || "",
          created_at: formatDate(appointment.createdAt),
          updated_at: formatDate(appointment.updatedAt),
        },
      };
    }

    return {
      is_success: false,
      instruction: getInstructions().create_appointment_fail || "",
      appointment_info: {},
    };
  }
);

// Register handler for list_appointment (edit/delete flow: open EditAppointmentModal, on done fetch list and return, format like format_list_appointment)
registerToolHandler(
  "list_appointment",
  async (userId, data: { cancelled?: boolean; completed?: boolean }) => {
    if (data.cancelled) {
      return {
        is_success: false,
        instruction:
          "The user closed the popup or cancelled without completing the action. Acknowledge briefly and in a friendly way (e.g. ไม่เป็นไรครับ) and offer to help with something else. Do not suggest they try the same action again or imply they did something wrong.",
        appointments: [],
      };
    }

    const result = await appointmentService.getAppointments({
      userId,
      pagination: { page: 1, limit: 100 },
      futureOnly: true,
    });
    const items = result?.data || [];
    const appointments = items.map((a) => ({
      appointment_date: formatDate(a.appointmentDate),
      reason: a.reason ?? "",
      hospital_name: a.hospitalName ?? "",
      description: a.description ?? "",
      note: a.note ?? "",
      created_at: formatDate(a.createdAt),
      updated_at: formatDate(a.updatedAt),
    }));

    return {
      is_success: true,
      instruction: getInstructions().list_appointment || "",
      appointments,
    };
  }
);
