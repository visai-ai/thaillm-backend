import { createArenaLlmClient } from "@/lib/llm";
import { adminRequired, authRequired } from "@/middleware/auth";
import { arenaModelRepository } from "@/repository/arenaModelRepository";
import { arenaService } from "@/service/arenaService";
import { OpenAPIHono } from "@hono/zod-openapi";
import { generateText } from "ai";
import { Context } from "hono";
import { streamSSE } from "hono/streaming";
import {
  ArenaAdminCreateModelRoute,
  ArenaAdminDeleteModelRoute,
  ArenaAdminListModelsRoute,
  ArenaAdminTestConnectionRoute,
  ArenaAdminUpdateModelRoute,
  ArenaAskRequestSchema,
  ArenaAskRoute,
  ArenaExportRoute,
  ArenaModelsRoute,
  ArenaRetryRequestSchema,
  ArenaRetryRoute,
  ArenaStatsRoute,
  ArenaVoteRequestSchema,
  ArenaVoteRoute,
} from "./schema";

const app = new OpenAPIHono();

// Public: get model list from env config
app.openapi(ArenaModelsRoute, async (c: Context) => {
  const names = await arenaService.getModelNames();
  return c.json(
    names.map((name) => ({ name })),
    200
  );
});

// Protected routes
app.use("/arena/ask", authRequired);
app.use("/arena/retry", authRequired);
app.use("/arena/vote", authRequired);
app.use("/arena/stats", authRequired, adminRequired);
app.use("/arena/export", authRequired, adminRequired);
app.use("/arena/admin/*", authRequired, adminRequired);

// Ask: submit question, stream 2 model answers via SSE
app.openapi(ArenaAskRoute, async (c: Context) => {
  const user = c.get("user");
  const body = await c.req.json();
  const parseResult = ArenaAskRequestSchema.safeParse(body);

  if (!parseResult.success) {
    return c.json(
      { error: "คำขอไม่ถูกต้อง", details: parseResult.error.errors },
      400
    );
  }

  c.header("Content-Type", "text/event-stream");
  c.header("Cache-Control", "no-cache");
  c.header("X-Accel-Buffering", "no");

  return streamSSE(c, async (stream) => {
    try {
      await arenaService.streamQuestion(
        {
          question: parseResult.data.question,
          userId: user?.id,
          modelAName: parseResult.data.modelAName,
          modelBName: parseResult.data.modelBName,
        },
        async (event, data) => {
          await stream.writeSSE({ event, data });
        }
      );
    } catch (error: any) {
      await stream.writeSSE({
        event: "error",
        data: JSON.stringify({ message: error.message || "Unknown error" }),
      });
      await stream.writeSSE({ event: "status", data: "[DONE]" });
    }
  });
});

// Vote: submit preference
app.openapi(ArenaVoteRoute, async (c: Context) => {
  const user = c.get("user");
  const body = await c.req.json();
  const parseResult = ArenaVoteRequestSchema.safeParse(body);

  if (!parseResult.success) {
    return c.json(
      { error: "คำขอไม่ถูกต้อง", details: parseResult.error.errors },
      400
    );
  }

  const v = await arenaService.submitVote({
    sessionId: parseResult.data.sessionId,
    voteKey: parseResult.data.voteKey,
    userId: user.id,
  });

  return c.json({ success: true, voteId: v.id }, 200);
});

// Retry: re-stream a single failed model with a different model
app.openapi(ArenaRetryRoute, async (c: Context) => {
  const body = await c.req.json();
  const parseResult = ArenaRetryRequestSchema.safeParse(body);

  if (!parseResult.success) {
    return c.json({ error: "คำขอไม่ถูกต้อง" }, 400);
  }

  c.header("Content-Type", "text/event-stream");
  c.header("Cache-Control", "no-cache");
  c.header("X-Accel-Buffering", "no");

  return streamSSE(c, async (stream) => {
    try {
      await arenaService.retryModel(
        parseResult.data,
        async (event, data) => {
          await stream.writeSSE({ event, data });
        },
      );
    } catch (error: any) {
      await stream.writeSSE({
        event: "error",
        data: JSON.stringify({ message: error.message || "Unknown error" }),
      });
      await stream.writeSSE({ event: "status", data: "[DONE]" });
    }
  });
});

// Export: all votes with answers for CSV export (admin only)
app.openapi(ArenaExportRoute, async (c: Context) => {
  const data = await arenaService.getExportData();
  return c.json(data, 200);
});

// Stats: admin dashboard data (admin only)
app.openapi(ArenaStatsRoute, async (c: Context) => {
  const stats = await arenaService.getStats();
  return c.json(stats, 200);
});

// --- Admin Model Management ---

app.openapi(ArenaAdminListModelsRoute, async (c: Context) => {
  const models = await arenaModelRepository.findAll();
  return c.json({ models }, 200);
});

app.openapi(ArenaAdminCreateModelRoute, async (c: Context) => {
  const body = await c.req.json();
  const row = await arenaModelRepository.create(body);
  arenaService.invalidateCache();
  const models = await arenaModelRepository.findAll();
  const created = models.find((m) => m.id === row.id)!;
  return c.json(created, 201);
});

app.openapi(ArenaAdminUpdateModelRoute, async (c: Context) => {
  const { id } = c.req.param();
  const body = await c.req.json();
  const row = await arenaModelRepository.update(id, body);
  if (!row) {
    return c.json({ error: "ไม่พบโมเดล" }, 404);
  }
  arenaService.invalidateCache();
  const models = await arenaModelRepository.findAll();
  const updated = models.find((m) => m.id === row.id)!;
  return c.json(updated, 200);
});

app.openapi(ArenaAdminDeleteModelRoute, async (c: Context) => {
  const { id } = c.req.param();
  const deleted = await arenaModelRepository.delete(id);
  if (!deleted) {
    return c.json({ error: "ไม่พบโมเดล" }, 404);
  }
  arenaService.invalidateCache();
  return c.json({ success: true }, 200);
});

app.openapi(ArenaAdminTestConnectionRoute, async (c: Context) => {
  const { baseUrl, apiKey, model } = await c.req.json();
  try {
    const client = createArenaLlmClient(baseUrl, apiKey, model);
    const result = await generateText({
      model: client,
      prompt: "hi",
      maxTokens: 1,
    });
    return c.json({ success: true, message: "เชื่อมต่อสำเร็จ" }, 200);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "เชื่อมต่อไม่สำเร็จ";
    return c.json({ success: false, message }, 200);
  }
});

export default app;
