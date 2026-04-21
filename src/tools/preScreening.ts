import logger from "@/config/logger";
import {
  createPendingToolCall,
  registerToolHandler,
  type ToolResponseResult,
} from "@/service/pendingToolCallService";
import {
  prescreenService,
  type PipelineResult,
} from "@/service/prescreenService";
import { getInstructions } from "@/tools/toolResultsProcessor";
import {
  getActivePrescreenSession,
  updateSessionArgs,
} from "@/util/prescreenHandler";
import { tool } from "ai";
import { z } from "zod";

export const toolPreScreening = tool({
  description:
    "เริ่มประเมินอาการเบื้องต้น - Start preliminary symptom prescreening flow to evaluate patient symptoms through structured questions. Call this tool when the user wants to assess their symptoms or asks for a health screening.",
  parameters: z.object({}),
  execute: async (_args: {}, context: any) => {
    try {
      const {
        userId,
        chatroomId,
        stream,
        saveAndSendConversation,
        toolCallId,
        responseToConversationId,
      } = context;

      if (!chatroomId || !userId) {
        return JSON.stringify({
          is_success: false,
          instruction: getInstructions().fail_message || "",
          prescreen_results: {},
        });
      }

      if (!stream || !toolCallId || !saveAndSendConversation) {
        return JSON.stringify({
          is_success: false,
          instruction: getInstructions().fail_message || "",
          prescreen_results: {},
        });
      }

      logger.info(
        { userId, chatroomId },
        "Starting prescreen via tool call (pending)"
      );

      // 1. Abandon any existing active session
      const existing = await getActivePrescreenSession(chatroomId);
      if (existing) {
        await updateSessionArgs(existing.conversationId, {
          status: "abandoned",
        });
        if (existing.sessionId) {
          prescreenService
            .deleteSession(userId, existing.sessionId)
            .catch(() => {});
        }
      }

      // 2. Create prescreen session FIRST (before signalling frontend)
      const sessionId = `prescreen-${chatroomId}-${Date.now()}`;
      await prescreenService.createSession(userId, sessionId);

      // 3. Create pending tool call — this sends SSE events to frontend
      //    (same pattern as create_reminder / list_reminder)
      const pendingId = await createPendingToolCall({
        userId,
        toolName: "prescreen",
        toolArgs: { prescreenSessionId: sessionId },
        toolCallId,
        chatroomId,
        responseToConversationId,
        actionType: "prescreen",
        stream,
      });

      // 4. Store session ID on the pending tool call
      await updateSessionArgs(pendingId, { prescreenSessionId: sessionId });

      return JSON.stringify({
        is_success: true,
        instruction: "กรุณาตอบคำถามในแบบประเมินที่เปิดให้",
        prescreen_results: {},
        id: pendingId,
        pending: true,
      });
    } catch (error) {
      logger.error({ error }, "Error in prescreen tool");
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return JSON.stringify({
        is_success: false,
        instruction: getInstructions().fail_message || "",
        prescreen_results: {},
      });
    }
  },
});

// Register handler — called by toolResponseRoute when frontend submits the pipeline result
registerToolHandler(
  "prescreen",
  async (
    _userId: string,
    data: Record<string, unknown>
  ): Promise<ToolResponseResult> => {
    if (data.cancelled) {
      return {
        is_success: false,
        instruction:
          "The user cancelled the pre-screening. Acknowledge briefly and in a friendly way (e.g. ไม่เป็นไรครับ) and offer to help with something else.",
      };
    }

    const result = data.pipelineResult as PipelineResult | undefined;
    if (!result) {
      return {
        is_success: false,
        instruction:
          "Pre-screening was not completed. Ask if the user would like to try again.",
      };
    }

    return {
      is_success: true,
      instruction: getInstructions().prescreen || "",
      prescreen_results: result.tool_content ?? {},
    };
  }
);
