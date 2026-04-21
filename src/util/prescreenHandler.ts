import logger from "@/config/logger";
import { llmComplete } from "@/lib/llm";
import { chatConversationRepository } from "@/repository/chatConversationRepository";
import { chatRoomRepository } from "@/repository/chatRoomRepository";
import {
  pendingToolCallRepository,
  type PendingToolCallEntity,
} from "@/repository/pendingToolCallRepository";
import { chatService } from "@/service/chatService";
import type { QAPair } from "@/service/prescreenService";
import {
  prescreenService,
  type PipelineResult,
  type PipelineStep,
} from "@/service/prescreenService";
import { KNOWN_PROMPT_TITLES } from "@/util/generateChatroomTitle";
import { generateUUIDv7 } from "@/util/idgen";
import type { ConversationData, SSEStream } from "@/util/llmChatStream";
import { readFileSync } from "fs";
import { resolve } from "path";
import YAML from "yaml";

// ============================================================================
// Disease Name Resolver (loaded from local diseases.yaml copy)
// ============================================================================

interface DiseaseEntry {
  id: string;
  disease_name: string;
  name_th: string;
}

let diseaseMap: Map<string, DiseaseEntry> | null = null;

function getDiseaseMap(): Map<string, DiseaseEntry> {
  if (diseaseMap) return diseaseMap;
  try {
    const yamlPath = resolve(__dirname, "../data/diseases.yaml");
    const raw = readFileSync(yamlPath, "utf-8");
    const diseases: DiseaseEntry[] = YAML.parse(raw);
    diseaseMap = new Map(diseases.map((d) => [d.id, d]));
    logger.info(`Loaded ${diseaseMap.size} diseases from diseases.yaml`);
  } catch (error) {
    logger.warn(
      { error },
      "Failed to load diseases.yaml, disease names will show as IDs"
    );
    diseaseMap = new Map();
  }
  return diseaseMap;
}

// ============================================================================
// Types
// ============================================================================

interface ActiveSession {
  sessionId: string;
  metadata: Record<string, any>;
  conversationId: string;
}

type SaveAndSend = (
  conversationData: ConversationData,
  conversationId?: string
) => Promise<void>;

// ============================================================================
// Phase name mapping (original ruleset names)
// ============================================================================

const PHASE_NAMES: Record<number, string> = {
  0: "Demographics",
  1: "ER Critical Screen",
  2: "Symptom Selection",
  3: "ER Checklist",
  4: "OLDCARTS",
  5: "Past History",
  6: "Personal History",
  7: "OPD",
};

// ============================================================================
// Session Management
// ============================================================================

/**
 * Find the active prescreen session for a chatroom.
 * Uses the pendingToolCall table — no separate conversation row needed.
 */
export async function getActivePrescreenSession(
  chatroomId: string
): Promise<ActiveSession | null> {
  try {
    const pending = await pendingToolCallRepository.findByChatroomId(
      chatroomId,
      "pending"
    );
    const prescreen = pending.find((p) => p.toolName === "prescreen");
    if (!prescreen) return null;

    const args = (prescreen.toolArgs ?? {}) as Record<string, any>;
    return {
      sessionId: args.prescreenSessionId,
      metadata: args,
      conversationId: prescreen.id,
    };
  } catch (error) {
    logger.error(
      { error, chatroomId },
      "Error finding active prescreen session"
    );
    return null;
  }
}

/**
 * Update the pending tool call's toolArgs with session metadata.
 */
export async function updateSessionArgs(
  pendingId: string,
  patch: Record<string, any>
): Promise<void> {
  try {
    const pending = await pendingToolCallRepository.findById(pendingId);
    if (pending) {
      const current = (pending.toolArgs ?? {}) as Record<string, any>;
      await pendingToolCallRepository.update(pendingId, {
        toolArgs: { ...current, ...patch },
      });
    }
  } catch (error) {
    logger.error(
      { error, pendingId, patch },
      "Error updating prescreen session args"
    );
  }
}

// ============================================================================
// Start / Resume Session (used by tool call)
// ============================================================================

/**
 * Start a new prescreen session for the chatroom.
 */
export async function startPrescreenSession(
  stream: SSEStream,
  chatroomId: string,
  userId: string,
  saveAndSend: SaveAndSend,
  _responseToConversationId?: string,
  pendingToolCallId?: string
): Promise<void> {
  try {
    // Abandon any existing active session
    const existing = await getActivePrescreenSession(chatroomId);
    if (existing) {
      await updateSessionArgs(existing.conversationId, { status: "abandoned" });
      if (existing.sessionId) {
        prescreenService
          .deleteSession(userId, existing.sessionId)
          .catch(() => {});
      }
    }

    // Create unique session ID
    const sessionId = `prescreen-${chatroomId}-${Date.now()}`;

    // Create session via prescreen API
    await prescreenService.createSession(userId, sessionId);

    // Store session ID on the pending tool call row (no separate conversation row needed)
    if (pendingToolCallId) {
      await updateSessionArgs(pendingToolCallId, {
        prescreenSessionId: sessionId,
      });
    }

    // Get first step (retry once — rulesets service commit may lag behind the response)
    let step: PipelineStep;
    try {
      step = await prescreenService.getCurrentStep(userId, sessionId);
    } catch {
      await new Promise((r) => setTimeout(r, 200));
      step = await prescreenService.getCurrentStep(userId, sessionId);
    }
    await sendPrescreenStep(
      step,
      stream,
      saveAndSend,
      chatroomId,
      sessionId,
      pendingToolCallId
    );
  } catch (error) {
    logger.error({ error, chatroomId }, "Error starting prescreen session");
    await saveAndSend({
      role: "assistant",
      content:
        "ขออภัยครับ ไม่สามารถเริ่มการประเมินอาการได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง",
      category: "prescreening",
    });
  }
}

// ============================================================================
// Send Step to Chat UI
// ============================================================================

/**
 * Convert a PipelineStep to ConversationData and send to the chat stream.
 * Uses `formatStep` internally for phase-name / yaml resolution.
 */
export async function sendPrescreenStep(
  step: PipelineStep,
  stream: SSEStream,
  saveAndSend: SaveAndSend,
  _chatroomId: string,
  sessionId: string,
  pendingToolCallId?: string
): Promise<void> {
  // Update the pending tool call with the current step type
  if (step.type !== "pipeline_result" && pendingToolCallId) {
    await updateSessionArgs(pendingToolCallId, {
      currentStepType: step.type,
    });
  }

  if (step.type === "questions" || step.type === "llm_questions") {
    const formatted = await formatStep(step);

    // Send directly via SSE — not saved to DB (modal-only)
    await stream.writeSSE({
      event: "conversation",
      data: JSON.stringify({
        role: "assistant",
        content: "",
        actionType: "prescreen",
        metadata: { step: formatted },
      }),
    });
  } else if (step.type === "pipeline_result") {
    // Result IS saved to DB — shows in chat
    const enrichedResult = await enrichResult(step);
    const message = "";

    await saveAndSend({
      role: "assistant",
      content: message,
      actionType: "prescreen-result",
      category: "prescreening",
      options: [
        { label: "ติดต่อโรงพยาบาล", value: "ติดต่อโรงพยาบาล" },
        { label: "ประเมินอาการใหม่", value: "ประเมินอาการใหม่" },
      ],
      metadata: {
        prescreenSessionId: sessionId,
        step: enrichedResult,
        showSirirajQuestionnaire: true,
        ...(pendingToolCallId && { pendingToolCallId }),
      },
    });
  }
}

// ============================================================================
// Shared helpers
// ============================================================================

/**
 * Enrich diagnoses with human-readable disease names from the local YAML.
 */
function enrichDiagnoses(
  diagnoses: Array<{ disease_id: string; [key: string]: any }>
): Array<{ disease_id: string; disease_name?: string; name_th?: string }> {
  const diseases = getDiseaseMap();
  return diagnoses.map((d) => {
    const entry = diseases.get(d.disease_id);
    return entry
      ? {
          disease_id: d.disease_id,
          disease_name: entry.disease_name,
          name_th: entry.name_th,
        }
      : d;
  });
}

/**
 * Enrich a PipelineResult with human-readable disease names
 * and generate an LLM summary of the QA history for physicians.
 */
async function enrichResult(result: PipelineResult) {
  const historySummary = await summarizeHistoryForPhysician(result.history);
  logger.debug({ historySummary, historyLength: result.history?.length }, "Prescreen history summary generated");
  return {
    ...result,
    diagnoses: enrichDiagnoses(result.diagnoses),
    historySummary,
  };
}

/**
 * Call LLM to summarize prescreen QA history into a concise
 * "ผลการซักประวัติเบื้องต้น" for physicians.
 */
async function summarizeHistoryForPhysician(
  history: QAPair[]
): Promise<string | null> {
  if (!history || history.length === 0) return null;

  const qaText = history
    .map((qa) => {
      const answer =
        typeof qa.answer === "object"
          ? JSON.stringify(qa.answer)
          : String(qa.answer);
      return `Q: ${qa.question}\nA: ${answer}`;
    })
    .join("\n\n");

  return llmComplete({
    messages: [
      {
        role: "system",
        content: `คุณเป็นผู้ช่วยแพทย์ ให้สรุป "ผลการซักประวัติเบื้องต้น" จากคำถาม-คำตอบของผู้ป่วยด้านล่าง
สรุปให้กระชับ เป็นภาษาไทย ในรูปแบบที่แพทย์อ่านแล้วเข้าใจง่าย เหมาะสำหรับใช้ประกอบการตรวจวินิจฉัย
ครอบคลุม: ข้อมูลทั่วไปผู้ป่วย, อาการสำคัญ, ประวัติอาการ, ประวัติการเจ็บป่วย, ประวัติส่วนตัว
ตอบเฉพาะเนื้อหาสรุป ไม่ต้องใส่หัวข้อ "ผลการซักประวัติเบื้องต้น"`,
      },
      { role: "user", content: qaText },
    ],
    maxTokens: 1024,
    temperature: 0.3,
  });
}

/**
 * Extract prescreenSessionId from a pending tool call's toolArgs.
 */
function getSessionId(pending: PendingToolCallEntity): string {
  const args = (pending.toolArgs ?? {}) as Record<string, any>;
  return args.prescreenSessionId;
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Resolve from_yaml questions by fetching options from the reference API.
 * For questions with question_type "from_yaml" and metadata.values_source,
 * fetch the actual values and embed them as options.
 */
// Module-level cache for underlying diseases (fetched once per process)
let _cachedUnderlyingDiseases: { id: string; label: string }[] | null = null;

function needsYamlResolve(q: any): boolean {
  return (
    q.question_type === "from_yaml" &&
    !!q.metadata?.values_source &&
    (!Array.isArray(q.options) || q.options.length === 0)
  );
}

export async function resolveFromYamlOptions(questions: any[]): Promise<any[]> {
  if (!questions.some(needsYamlResolve)) return questions;

  return Promise.all(
    questions.map(async (q) => {
      if (!needsYamlResolve(q)) return q;

      const source: string = q.metadata.values_source;
      if (!source.includes("underlying_diseases")) return q;

      try {
        if (!_cachedUnderlyingDiseases) {
          logger.info("Fetching underlying diseases from reference API...");
          const diseases = await prescreenService.getUnderlyingDiseases();
          _cachedUnderlyingDiseases = diseases.map((d) => ({
            id: d.name,
            label: `${d.name_th} (${d.name})`,
          }));
          logger.info(
            { count: _cachedUnderlyingDiseases.length },
            "Fetched underlying diseases"
          );
        }
        return {
          ...q,
          options: _cachedUnderlyingDiseases,
        };
      } catch (error) {
        logger.error(
          { error, source },
          "Failed to resolve from_yaml options — underlying diseases will not show"
        );
        return q;
      }
    })
  );
}

// ============================================================================
// Start prescreen session
// ============================================================================

export async function prescreenStart(
  chatroomId: string,
  userId: string
): Promise<{
  pendingId: string;
  step: any;
  toolCall: { id: string; name: string };
}> {
  // Abandon any existing active session
  const existing = await getActivePrescreenSession(chatroomId);
  if (existing) {
    await updateSessionArgs(existing.conversationId, { status: "abandoned" });
    if (existing.sessionId) {
      prescreenService
        .deleteSession(userId, existing.sessionId)
        .catch(() => {});
    }
  }

  // Create pending tool call
  const toolCallId = `chatcmpl-${crypto
    .randomUUID()
    .replace(/-/g, "")
    .slice(0, 32)}`;
  const pending = await pendingToolCallRepository.create({
    userId,
    toolName: "prescreen",
    toolArgs: {},
    toolCallId,
    chatroomId,
  });

  // Create session
  const sessionId = `prescreen-${chatroomId}-${Date.now()}`;
  await prescreenService.createSession(userId, sessionId);

  // Get first step (retry once — the rulesets service may not have committed
  // the session row by the time we query, due to FastAPI's yield-based
  // dependency cleanup running after the response is sent)
  let rawStep: PipelineStep;
  try {
    rawStep = await prescreenService.getCurrentStep(userId, sessionId);
  } catch {
    await new Promise((r) => setTimeout(r, 200));
    rawStep = await prescreenService.getCurrentStep(userId, sessionId);
  }

  // Store session ID and step type in a single call
  await updateSessionArgs(pending.id, {
    prescreenSessionId: sessionId,
    currentStepType: rawStep.type,
  });

  const step = await formatStep(rawStep);

  // Auto-set chatroom title from hardcoded map (no LLM call needed)
  try {
    const userMsgCount =
      await chatConversationRepository.countUserMessagesByChatroomId(
        chatroomId
      );
    const room = await chatService.getChatRoomById(chatroomId);
    if (userMsgCount <= 1 && room?.title.startsWith("แชทใหม่")) {
      const newTitle = KNOWN_PROMPT_TITLES["ประเมินอาการเบื้องต้น"];
      await chatRoomRepository.update(chatroomId, { title: newTitle });
      logger.info(
        { chatroomId, newTitle },
        "Chatroom title updated (prescreen)"
      );
    }
  } catch (err) {
    logger.error(
      { error: err, chatroomId },
      "Failed to set chatroom title (prescreen)"
    );
  }

  return {
    pendingId: pending.id,
    step,
    toolCall: { id: toolCallId, name: "prescreen" },
  };
}

// ============================================================================
// Prescreen API Handlers
// ============================================================================

/**
 * Format a step for the frontend (resolve yaml options, add phase names).
 */
async function formatStep(step: PipelineStep): Promise<any> {
  if (step.type === "questions") {
    const phaseName =
      PHASE_NAMES[step.phase] ?? step.phase_name ?? `Phase ${step.phase}`;
    const questions = await resolveFromYamlOptions(step.questions);
    return {
      type: "questions",
      phase: step.phase,
      phase_name: phaseName,
      questions,
    };
  }
  if (step.type === "llm_questions") {
    return { type: "llm_questions", questions: step.questions };
  }
  return step;
}

/**
 * Build the result conversation data and save it to DB.
 */
async function buildAndSaveResult(
  result: PipelineResult,
  chatroomId: string,
  sessionId: string,
  pendingToolCallId: string
): Promise<any> {
  const enrichedResult = await enrichResult(result);
  const message = "";

  const conversationData = {
    role: "assistant" as const,
    content: message,
    actionType: "prescreen-result",
    category: "prescreening",
    options: [
      { label: "ติดต่อโรงพยาบาล", value: "ติดต่อโรงพยาบาล" },
      { label: "ประเมินอาการใหม่", value: "ประเมินอาการใหม่" },
    ],
    metadata: {
      prescreenSessionId: sessionId,
      step: enrichedResult,
      showSirirajQuestionnaire: true,
      pendingToolCallId,
    },
  };

  // Save to DB
  const conversationId = generateUUIDv7();
  await chatService.upsertConversation({
    id: conversationId,
    chatroomId,
    ...conversationData,
  });

  return { ...conversationData, id: conversationId };
}

/**
 * Submit a prescreen answer.
 * Returns the next step, or the completed result.
 */
export async function submitPrescreenAnswer(
  pending: PendingToolCallEntity,
  userId: string,
  answer: any
): Promise<{ step: any; completed: boolean; conversation?: any }> {
  const sessionId = getSessionId(pending);

  const nextStep = await prescreenService.submitAnswer(userId, sessionId, {
    value: answer,
  });

  // Update currentStepType for next round
  if (nextStep.type !== "pipeline_result") {
    await updateSessionArgs(pending.id, { currentStepType: nextStep.type });
  }

  if (nextStep.type === "pipeline_result") {
    await updateSessionArgs(pending.id, { status: "completed" });
    const resultConversation = await buildAndSaveResult(
      nextStep,
      pending.chatroomId!,
      sessionId,
      pending.id
    );
    return {
      step: resultConversation.metadata.step,
      completed: true,
      conversation: resultConversation,
    };
  }

  const formattedStep = await formatStep(nextStep);
  return { step: formattedStep, completed: false };
}

/**
 * Step back to the previous prescreen question.
 */
export async function prescreenBack(
  pending: PendingToolCallEntity,
  userId: string
): Promise<{ step: any }> {
  const sessionId = getSessionId(pending);

  try {
    const step = await prescreenService.stepBack(userId, sessionId);
    await updateSessionArgs(pending.id, { currentStepType: step.type });
    const formattedStep = await formatStep(step);
    return { step: formattedStep };
  } catch (error) {
    // If step back fails, return current step
    const currentStep = await prescreenService.getCurrentStep(
      userId,
      sessionId
    );
    const formattedStep = await formatStep(currentStep);
    return { step: formattedStep };
  }
}

/**
 * Get current step (for resume on page refresh).
 */
export async function prescreenGetStep(
  pending: PendingToolCallEntity,
  userId: string
): Promise<{ step: any }> {
  const sessionId = getSessionId(pending);

  const step = await prescreenService.getCurrentStep(userId, sessionId);
  await updateSessionArgs(pending.id, { currentStepType: step.type });
  const formattedStep = await formatStep(step);
  return { step: formattedStep };
}

/**
 * Cancel prescreen session.
 */
export async function prescreenCancel(
  pending: PendingToolCallEntity,
  userId: string
): Promise<void> {
  const sessionId = getSessionId(pending);

  await updateSessionArgs(pending.id, { status: "abandoned" });
  if (sessionId) {
    prescreenService.deleteSession(userId, sessionId).catch(() => {});
  }
}
