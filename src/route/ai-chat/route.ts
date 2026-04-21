import logger from "@/config/logger";
import { BAD_REQUEST, UNAUTHORIZED } from "@/constants/http-status";
// import { apiKeyRequired } from "@/middleware/auth";
import { apiKeyUsageService } from "@/service";
import { handleChatStream } from "@/util/chatStream";
import { AppError } from "@/util/error";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import { streamSSE } from "hono/streaming";
import { AIChatRoute, ChatWithAIRequestSchema } from "../chat";

const app = new OpenAPIHono();

// app.use("/*", apiKeyRequired)

// LLMaaS SSE endpoint to streaming LLM
app.openapi(AIChatRoute, async (c: Context) => {
  const apiKey = c.req.header("x-api-key") || c.req.header("X-API-KEY");
  if (!apiKey) {
    return c.json({ message: "Missing API key" }, UNAUTHORIZED);
  }

  // Validate API key and check usage limits
  const validation = await apiKeyUsageService.validateApiKeyAndCheckLimits(
    apiKey
  );

  if (!validation.isValid) {
    return c.json(
      { message: validation.message || "Invalid API key" },
      UNAUTHORIZED
    );
  }

  if (validation.limitExceeded) {
    return c.json(
      {
        message: validation.message || "Usage limit exceeded",
        currentUsage: validation.currentUsage,
        limit: validation.userApiKey.usageLimit,
        period: validation.userApiKey.limitPeriod,
      },
      429
    );
  }

  const body = await c.req.json();
  // validate
  const parseResult = ChatWithAIRequestSchema.safeParse(body);
  if (parseResult.success === false) {
    const errRes = AppError.BAD_REQUEST;
    errRes.details = parseResult.error.errors;
    errRes.error = "Invalid request body";
    return c.json(errRes.toJSON(), BAD_REQUEST);
  }

  // Set recommended SSE headers
  c.header("Cache-Control", "no-cache");
  c.header("X-Accel-Buffering", "no");

  return streamSSE(c, async (stream) => {
    try {
      await handleChatStream(
        stream,
        parseResult.data.prompt,
        parseResult.data.chatroomId,
        parseResult.data.responseToConversationId
      );
    } finally {
      // Track usage after stream completes (success or failure)
      try {
        await apiKeyUsageService.create({
          apiKeyId: validation.userApiKey.id,
          userId: validation.userApiKey.userId,
        });
      } catch (error) {
        logger.error({ error }, "Failed to track API usage");
      }
    }
  });
});

export default app;
