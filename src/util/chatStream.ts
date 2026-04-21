import logger from "@/config/logger";
import { chatService } from "@/service/chatService";
import { toolGetHealthEmergencyContactResult } from "@/tools/emergency";
import {
  getToolCallTurnOpenAICompletion,
  getToolResultTurnOpenAICompletion,
  randomToolCallId,
} from "@/tools/toolResultsProcessor";
import {
  handleLLMChatStream,
  type ConversationData,
  type CoreMessage,
  type SSEStream,
  type User,
} from "@/util/llmChatStream";
import {
  createAndSendToolCall,
  requireAuth,
  sendErrorMessage,
} from "./chatStreamHelpers";
import { generateUUIDv7 } from "@/util/idgen";
import { generateChatroomTitle, KNOWN_PROMPT_TITLES } from "@/util/generateChatroomTitle";
import { chatRoomRepository } from "@/repository/chatRoomRepository";
import { chatConversationRepository } from "@/repository/chatConversationRepository";

export async function handleChatStream(
  stream: SSEStream,
  prompt: string,
  chatroomId: string | undefined,
  responseToConversationId?: string,
  user?: User,
  pendingMessages: CoreMessage[] = [],
  responseCategory?: string
): Promise<void> {
  try {
    // Send an initial event
    await stream.writeSSE({ event: "status", data: "[START]" });

    const saveAndSendConversation = async (
      conversationData: ConversationData,
      conversationId?: string
    ) => {
      try {
        // Only save if chatroomId is provided
        if (chatroomId) {
          try {
            // Generate ID if not provided, so the frontend gets the real DB ID back
            const finalConversationId = conversationId ?? generateUUIDv7();

            await chatService.upsertConversation({
              id: finalConversationId,
              chatroomId,
              role: conversationData.role,
              content: conversationData.content,
              actionType: conversationData.actionType,
              choices: conversationData.choices,
              options: conversationData.options,
              title: conversationData.title,
              hasInput: conversationData.hasInput,
              disabled: conversationData.disabled,
              responseToConversationId,
              category: conversationData.category,
              metadata: conversationData.metadata,
            });

            // Send conversation event with saved ID
            await stream.writeSSE({
              event: "conversation",
              data: JSON.stringify({
                ...conversationData,
                id: finalConversationId,
              }),
            });
            return;
          } catch (error) {
            logger.error({ error, chatroomId }, "Failed to save conversation");
            // Fall through to send event without saving
          }
        }
        // Send conversation event without saving
        await stream.writeSSE({
          event: "conversation",
          data: JSON.stringify(conversationData),
        });
      } catch (error) {
        logger.error({ error }, "Failed to send conversation event");
        // Try to send error event as fallback
        try {
          await stream.writeSSE({
            event: "error",
            data: JSON.stringify({
              error: "Failed to process conversation",
            }),
          });
        } catch (streamError) {
          logger.error({ error: streamError }, "Failed to send error event");
        }
      }
    };

    // จัดตารางทานยา
    if (prompt === "จัดตารางทานยา") {
      const conversationData: ConversationData = {
        role: "assistant",
        content:
          "ได้เลยครับ เรามาจัดการตารางทานยาของคุณกัน\nคุณอยากจะทำสิ่งใดในตอนนี้ครับ?",
        actionType: "buttonGroup",
        options: [
          {
            label: "➕ เพิ่มการแจ้งเตือนทานยาใหม่",
            value: "เพิ่มการแจ้งเตือนทานยาใหม่",
          },
          {
            label: "📋 ดู-แก้ไข-ยกเลิกตารางทานยา",
            value: "ดู-แก้ไข-ยกเลิกตารางทานยา",
          },
        ],
        category: "medicine_scheduling",
      };
      await saveAndSendConversation(conversationData);
    } else if (prompt === "ดู-แก้ไข-ยกเลิกตารางทานยา") {
      // createPendingToolCall for list_reminder with openEditModal; frontend opens EditMedicalReminderModal
      const authCheck = requireAuth(chatroomId, user);
      if (!authCheck.valid) {
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          authCheck.errorMessage || "กรุณาเข้าสู่ระบบเพื่อจัดการตารางทานยาครับ",
          "medicine_scheduling"
        );
        return;
      }

      try {
        await createAndSendToolCall({
          toolName: "list_reminder",
          toolArgs: {},
          actionType: "edit-medical-reminder",
          category: "medicine_scheduling",
          chatroomId: chatroomId!,
          userId: user!.id!,
          responseToConversationId,
          stream,
        });
      } catch (error) {
        logger.error({ error }, "Failed to create pending tool call");
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          "ขออภัยครับ ไม่สามารถเปิดหน้าจัดการตารางทานยาได้ กรุณาลองใหม่อีกครั้ง",
          "medicine_scheduling"
        );
      }
    } else if (prompt === "เพิ่มการแจ้งเตือนทานยาใหม่") {
      // Manually handle create_reminder tool call without LLM
      const authCheck = requireAuth(chatroomId, user);
      if (!authCheck.valid) {
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          authCheck.errorMessage || "กรุณาเข้าสู่ระบบเพื่อเพิ่มรายการทานยาครับ",
          "medicine_scheduling"
        );
        return;
      }

      try {
        await createAndSendToolCall({
          toolName: "create_reminder",
          toolArgs: {},
          actionType: "add-medical-reminder",
          category: "medicine_scheduling",
          chatroomId: chatroomId!,
          userId: user!.id!,
          responseToConversationId,
          stream,
        });
      } catch (error) {
        logger.error({ error }, "Failed to create pending tool call");
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          "ขออภัยครับ ไม่สามารถเพิ่มรายการทานยาได้ กรุณาลองใหม่อีกครั้ง",
          "medicine_scheduling"
        );
      }
    }
    // ทำนัดหมายแพทย์
    else if (prompt === "ทำนัดหมายแพทย์") {
      const conversationData: ConversationData = {
        role: "assistant",
        content:
          "ได้เลยครับ เรามาจัดการนัดหมายแพทย์ของคุณกัน\nคุณอยากจะทำสิ่งใดในตอนนี้ครับ?",
        actionType: "buttonGroup",
        options: [
          {
            label: "➕ เพิ่มนัดหมายแพทย์",
            value: "เพิ่มนัดหมายแพทย์",
          },
          {
            label: "📋 ดู-แก้ไข-ยกเลิกนัดหมายแพทย์",
            value: "ดู-แก้ไข-ยกเลิกนัดหมายแพทย์",
          },
        ],
        category: "medical_appointment",
      };
      await saveAndSendConversation(conversationData);
    } else if (prompt === "เพิ่มนัดหมายแพทย์") {
      // Manually handle create_appointment tool call without LLM
      const authCheck = requireAuth(chatroomId, user);
      if (!authCheck.valid) {
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          authCheck.errorMessage ||
            "กรุณาเข้าสู่ระบบเพื่อเพิ่มนัดหมายแพทย์ครับ",
          "medical_appointment"
        );
        return;
      }

      try {
        await createAndSendToolCall({
          toolName: "create_appointment",
          toolArgs: {},
          actionType: "add-appointments",
          category: "medical_appointment",
          chatroomId: chatroomId!,
          userId: user!.id!,
          responseToConversationId,
          stream,
        });
      } catch (error) {
        logger.error({ error }, "Failed to create pending tool call");
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          "ขออภัยครับ ไม่สามารถเพิ่มนัดหมายแพทย์ได้ กรุณาลองใหม่อีกครั้ง",
          "medical_appointment"
        );
      }
    } else if (prompt === "ดู-แก้ไข-ยกเลิกนัดหมายแพทย์") {
      // createPendingToolCall for list_appointment; frontend opens EditAppointmentModal
      const authCheck = requireAuth(chatroomId, user);
      if (!authCheck.valid) {
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          authCheck.errorMessage ||
            "กรุณาเข้าสู่ระบบเพื่อจัดการนัดหมายแพทย์ครับ",
          "medical_appointment"
        );
        return;
      }

      try {
        await createAndSendToolCall({
          toolName: "list_appointment",
          toolArgs: {},
          actionType: "edit-appointment",
          category: "medical_appointment",
          chatroomId: chatroomId!,
          userId: user!.id!,
          responseToConversationId,
          stream,
        });
      } catch (error) {
        logger.error({ error }, "Failed to create pending tool call");
        await sendErrorMessage(
          stream,
          saveAndSendConversation,
          "ขออภัยครับ ไม่สามารถเปิดหน้าจัดการนัดหมายได้ กรุณาลองใหม่อีกครั้ง",
          "medical_appointment"
        );
      }
    } else if (prompt === "ฉันต้องการเบอร์อื่น") {
      const conversationData: ConversationData = {
        role: "assistant",
        content:
          "โปรดช่วยระบุสถานการณ์ฉุกเฉินของคุณหน่อยนะครับ\nฉันจะได้แนะนำหมายเลขที่เหมาะสมให้ครับ",
        actionType: "buttonGroup",
        options: [
          {
            label: "มีคนหมดสติ/บาดเจ็บหนัก",
          },
          {
            label: "ไฟไหม้/ควัน",
          },
          {
            label: "พบเหตุร้ายหรืออันตราย",
          },
          {
            label: "เครียด วิตกกังวล อยากปรึกษา",
          },
        ],
        category: "emergency_contacts",
      };
      await saveAndSendConversation(conversationData);
    } else {
      if (prompt === "เบอร์ฉุกเฉิน") {
        // make tool call and tool result message
        if (chatroomId) {
          try {
            const toolCallId = randomToolCallId();
            const toolName = "get_health_emergency_contact";
            const toolArgs = {};

            const toolCall = getToolCallTurnOpenAICompletion(
              toolName,
              toolArgs,
              [],
              toolCallId
            );

            // Create pending message for tool call
            const toolCallMessage: CoreMessage = {
              role: toolCall.role as "assistant",
              content: null,
              tool_calls: toolCall.tool_calls,
              responseToConversationId,
              category: "emergency_contacts",
            };
            pendingMessages.push(toolCallMessage);

            // Send tool_call event to frontend
            await stream.writeSSE({
              event: "tool_call",
              data: JSON.stringify({
                id: toolCallId,
                name: toolName,
                arguments: toolArgs,
              }),
            });

            const toolResult = getToolResultTurnOpenAICompletion(
              toolGetHealthEmergencyContactResult,
              toolCallId
            );

            // Create pending message for tool result
            const toolResultMessage: CoreMessage = {
              role: toolResult.role as "tool",
              content: toolResult.content,
              tool_call_id: toolResult.tool_call_id,
              responseToConversationId,
              category: "emergency_contacts",
            };
            pendingMessages.push(toolResultMessage);
          } catch (error) {
            logger.error({ error }, "Failed to prepare tool messages");
          }
        }
      }

      await handleLLMChatStream(
        stream,
        prompt,
        chatroomId,
        user,
        saveAndSendConversation,
        pendingMessages,
        responseToConversationId,
        responseCategory
      );
    }

    // Auto-generate chatroom title on first message (skip tool-response resumes where prompt is empty)
    if (chatroomId && prompt) {
      try {
        const userMsgCount =
          await chatConversationRepository.countUserMessagesByChatroomId(chatroomId);
        logger.debug(
          { chatroomId, userMsgCount },
          "Chatroom title generation: checking user message count",
        );
        const room = await chatService.getChatRoomById(chatroomId);
        if (userMsgCount <= 1 && room?.title.startsWith("แชทใหม่")) {
          const newTitle = KNOWN_PROMPT_TITLES[prompt] ?? await generateChatroomTitle(prompt);
          logger.debug(
            { chatroomId, newTitle },
            "Chatroom title generation: LLM result",
          );
          if (newTitle) {
            await chatRoomRepository.update(chatroomId, { title: newTitle });
            await stream.writeSSE({
              event: "chatroom_update",
              data: JSON.stringify({ chatroomId, title: newTitle }),
            });
            logger.info(
              { chatroomId, newTitle },
              "Chatroom title updated",
            );
          }
        }
      } catch (err) {
        logger.error(
          { error: err, chatroomId },
          "Failed to auto-generate chatroom title",
        );
      }
    }

    // Send a closing event
    await stream.writeSSE({ event: "status", data: "[DONE]" });
  } catch (error) {
    logger.error({ error, prompt, chatroomId }, "Error in handleChatStream");
    try {
      await stream.writeSSE({
        event: "error",
        data: JSON.stringify({
          error: "เกิดข้อผิดพลาดในการประมวลผลคำขอ กรุณาลองใหม่อีกครั้ง",
        }),
      });
      await stream.writeSSE({ event: "status", data: "[DONE]" });
    } catch (streamError) {
      logger.error({ error: streamError }, "Failed to send error event");
    }
  }
}
