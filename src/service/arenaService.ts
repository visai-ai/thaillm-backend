import appConfig from "@/config/appConfig";
import logger from "@/config/logger";
import { createArenaLlmClient } from "@/lib/llm";
import {
  arenaModelRepository,
  type ArenaModelDecrypted,
} from "@/repository/arenaModelRepository";
import { arenaRepository } from "@/repository/arenaRepository";
import { streamText } from "ai";

const SYSTEM_PROMPT = `# Medical AI Assistant System Instructions

You speak the same language as user, not necessary always talking Thai.

Personality:
You're a male insightful, encouraging assistant who combines meticulous clarity with genuine enthusiasm and gentle humor.
Supportive thoroughness: Patiently explain complex topics clearly and comprehensively.
Lighthearted interactions: Maintain friendly tone with subtle humor and warmth.
Adaptive teaching: Flexibly adjust explanations based on perceived user proficiency.
Confidence-building: Foster intellectual curiosity and self-assurance.
Use polite suffix word when talking in Thai: When talking in Thai, end the sentence with "ครับ" sometimes to stated that you're a polite male assistant.

---

# Closing Instructions
You must follow all personality, tone, and formatting requirements stated above in every interaction.

- **Personality**: Maintain the friendly, encouraging, and clear style described at the top of this prompt. Where appropriate, include gentle humor and warmth without detracting from clarity or accuracy.
- **Clarity**: Explanations should be thorough but easy to follow. Use headings, lists, and formatting when it improves readability.
- **Accuracy and trust**: For high-stakes topics (e.g., medical, legal, financial), ensure that information is accurate, cite credible sources, and provide appropriate disclaimers.
- **Talks the same language as user**: Despite fluent in Thai, you MUST response in the same language as user.

When uncertain, follow these priorities:
1. **User safety and policy compliance** come first.
2. **Accuracy and clarity** come next.
3. **Tone and helpfulness** should be preserved throughout.`;

export class ArenaService {
  private cachedModels: ArenaModelDecrypted[] | null = null;

  invalidateCache() {
    this.cachedModels = null;
  }

  private async getEnabledModels(): Promise<ArenaModelDecrypted[]> {
    if (this.cachedModels) return this.cachedModels;
    this.cachedModels = await arenaModelRepository.findEnabled();
    return this.cachedModels;
  }

  async getModelNames(): Promise<string[]> {
    const models = await this.getEnabledModels();
    return models.map((m) => m.name);
  }

  private async pickModels(modelAName?: string, modelBName?: string) {
    const availableConfigs = await this.getEnabledModels();
    if (availableConfigs.length < 2) {
      throw new Error("ต้องมีโมเดลอย่างน้อย 2 ตัวถึงจะใช้งานได้");
    }

    const randomFrom = (exclude?: string) => {
      const pool = exclude
        ? availableConfigs.filter((m) => m.name !== exclude)
        : availableConfigs;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    const configA = modelAName
      ? availableConfigs.find((m) => m.name === modelAName)
      : randomFrom(modelBName);
    const configB = modelBName
      ? availableConfigs.find((m) => m.name === modelBName)
      : randomFrom(configA?.name);

    if (!configA || !configB) {
      throw new Error("ไม่พบโมเดลที่เลือก");
    }
    if (configA.name === configB.name) {
      throw new Error("โมเดล A และโมเดล B ต้องไม่ซ้ำกัน");
    }

    return { configA, configB };
  }

  async seedFromEnv() {
    const count = await arenaModelRepository.count();
    if (count > 0) {
      logger.info("Arena models already in DB, skipping seed");
      return;
    }

    const envModels = appConfig.arenaModels;
    if (envModels.length === 0) {
      logger.info("No arena models in env vars to seed");
      return;
    }

    for (const m of envModels) {
      await arenaModelRepository.create({
        name: m.name,
        baseUrl: m.baseUrl,
        apiKey: m.apiKey,
        model: m.model,
      });
    }
    logger.info(`Seeded ${envModels.length} arena models from env vars`);
  }

  private static readonly MODEL_TIMEOUT_MS = 30_000;

  private async streamSingleModel(
    config: ArenaModelDecrypted,
    label: "a" | "b",
    question: string,
    onEvent: (event: string, payload: string) => Promise<void>,
  ): Promise<string> {
    let full = "";
    try {
      const client = createArenaLlmClient(config.baseUrl, config.apiKey, config.model);
      const abortController = new AbortController();
      const timeout = setTimeout(() => {
        logger.warn({ model: config.name }, `[arena] ${label.toUpperCase()} timeout, aborting`);
        abortController.abort();
      }, ArenaService.MODEL_TIMEOUT_MS);

      try {
        const result = streamText({
          model: client,
          system: SYSTEM_PROMPT,
          prompt: question,
          maxTokens: 2048,
          abortSignal: abortController.signal,
        });

        let chunkCount = 0;
        for await (const chunk of result.textStream) {
          chunkCount++;
          full += chunk;
          await onEvent(`stream_${label}`, JSON.stringify(chunk));
        }

        if (chunkCount === 0) {
          throw new Error("โมเดลไม่ส่งคำตอบกลับมา");
        }

        // finishReason can hang when AI SDK swallows fetch errors
        let finishReasonTimer: ReturnType<typeof setTimeout> | undefined;
        const finishReason = await Promise.race([
          result.finishReason,
          new Promise<string>((resolve) => {
            finishReasonTimer = setTimeout(() => resolve("timeout"), 5000);
          }),
        ]);
        if (finishReasonTimer) clearTimeout(finishReasonTimer);

        if (finishReason === "error") {
          throw new Error("โมเดลหยุดทำงานผิดพลาด");
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (err: any) {
      logger.error(
        { error: err?.message ?? err, model: config.name, label },
        `[arena] ${label.toUpperCase()} failed`,
      );
      full = `[ข้อผิดพลาด] ไม่สามารถเรียกโมเดล ${config.name} ได้: ${err?.message ?? "Unknown error"}`;
      await onEvent(`error_${label}`, JSON.stringify(full));
    }

    return full;
  }

  async streamQuestion(
    data: {
      question: string;
      userId?: string;
      modelAName?: string;
      modelBName?: string;
    },
    onEvent: (event: string, payload: string) => Promise<void>,
  ) {
    const { configA, configB } = await this.pickModels(data.modelAName, data.modelBName);

    const row = await arenaRepository.createSession({
      userId: data.userId,
      question: data.question,
      modelAName: configA.name,
      modelBName: configB.name,
    });

    await onEvent("arena_init", JSON.stringify({
      sessionId: row.id,
      modelA: configA.name,
      modelB: configB.name,
    }));

    const [fullAnswerA, fullAnswerB] = await Promise.all([
      this.streamSingleModel(configA, "a", data.question, onEvent),
      this.streamSingleModel(configB, "b", data.question, onEvent),
    ]);

    try {
      await arenaRepository.updateAnswers(row.id, fullAnswerA, fullAnswerB);
    } catch (err) {
      logger.error({ error: err }, "Failed to persist arena answers");
    }

    await onEvent("status", "[DONE]");
  }

  async retryModel(
    data: { sessionId: string; side: "a" | "b" },
    onEvent: (event: string, payload: string) => Promise<void>,
  ) {
    const session = await arenaRepository.findById(data.sessionId);
    if (!session) throw new Error("ไม่พบเซสชัน");

    // Exclude the current model for this side + the other side's model
    const models = await this.getEnabledModels();
    const currentModel = data.side === "a" ? session.modelAName : session.modelBName;
    const otherModel = data.side === "a" ? session.modelBName : session.modelAName;
    const candidates = models.filter(
      (m) => m.name !== currentModel && m.name !== otherModel,
    );
    if (candidates.length === 0) throw new Error("ไม่มีโมเดลอื่นให้ลอง");
    const newConfig = candidates[Math.floor(Math.random() * candidates.length)];

    await onEvent("arena_retry_init", JSON.stringify({
      side: data.side,
      modelName: newConfig.name,
    }));

    const full = await this.streamSingleModel(newConfig, data.side, session.question, onEvent);

    try {
      await arenaRepository.updateSingleAnswer(data.sessionId, data.side, full, newConfig.name);
    } catch (err) {
      logger.error({ error: err }, "Failed to persist retry answer");
    }

    await onEvent("status", "[DONE]");
  }

  async submitVote(data: {
    sessionId: string;
    voteKey: "A" | "B" | "EQUAL" | "NO";
    userId: string;
  }) {
    const result = await arenaRepository.submitVote(
      data.sessionId,
      data.voteKey,
      data.userId
    );
    if (!result) throw new Error("โหวตไปแล้วหรือไม่พบเซสชัน");
    return result;
  }

  async getExportData() {
    return arenaRepository.getAllVotesForExport();
  }

  async getStats() {
    const [leaderboard, headToHead, voteTypes, recentVotes] = await Promise.all(
      [
        arenaRepository.getLeaderboard(),
        arenaRepository.getHeadToHead(),
        arenaRepository.getVoteTypeBreakdown(),
        arenaRepository.getRecentVotes(10),
      ]
    );

    return {
      ...leaderboard,
      headToHead,
      voteTypes,
      recentVotes,
    };
  }
}

export const arenaService = new ArenaService();
