import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";

export const ArenaAskRequestSchema = z.object({
  question: z.string().min(1).openapi({
    example: "ยาควรเก็บที่อุณหภูมิเท่าไรถึงจะปลอดภัย?",
    description: "คำถามที่ต้องการถามโมเดล",
  }),
  modelAName: z.string().optional().openapi({
    example: "GPT-4o",
    description: "ชื่อโมเดล A (ถ้าไม่ระบุจะสุ่ม)",
  }),
  modelBName: z.string().optional().openapi({
    example: "Claude",
    description: "ชื่อโมเดล B (ถ้าไม่ระบุจะสุ่ม)",
  }),
});

export const ArenaAskResponseSchema = z.object({
  sessionId: z.string().uuid(),
  modelA: z.object({
    name: z.string(),
    answer: z.string(),
  }),
  modelB: z.object({
    name: z.string(),
    answer: z.string(),
  }),
});

export const ArenaVoteRequestSchema = z.object({
  sessionId: z.string().uuid().openapi({ description: "Session ID" }),
  voteKey: z.enum(["A", "B", "EQUAL", "NO"]).openapi({
    description: "Vote choice: A ดีกว่า, B ดีกว่า, พอๆ กัน, ไม่ดีทั้งคู่",
  }),
});

export const ArenaModelsRoute = createRoute({
  method: "get",
  path: "/arena/models",
  tags: ["Arena"],
  responses: {
    200: {
      description: "List of available arena model names",
      content: {
        "application/json": {
          schema: z.array(z.object({ name: z.string() })),
        },
      },
    },
  },
});

export const ArenaAskRoute = createRoute({
  method: "post",
  path: "/arena/ask",
  tags: ["Arena"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": { schema: ArenaAskRequestSchema },
      },
    },
  },
  responses: {
    200: {
      description: "Responses from two models",
      content: {
        "application/json": { schema: ArenaAskResponseSchema },
      },
    },
  },
});

export const ArenaVoteRoute = createRoute({
  method: "post",
  path: "/arena/vote",
  tags: ["Arena"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": { schema: ArenaVoteRequestSchema },
      },
    },
  },
  responses: {
    200: {
      description: "Vote recorded",
      content: {
        "application/json": {
          schema: z.object({ success: z.boolean(), voteId: z.string().uuid() }),
        },
      },
    },
  },
});

export const ArenaRetryRequestSchema = z.object({
  sessionId: z.string().uuid(),
  side: z.enum(["a", "b"]),
});

export const ArenaRetryRoute = createRoute({
  method: "post",
  path: "/arena/retry",
  tags: ["Arena"],
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": { schema: ArenaRetryRequestSchema },
      },
    },
  },
  responses: {
    200: {
      description: "Retry failed model with SSE stream",
      content: {
        "application/json": { schema: z.any() },
      },
    },
  },
});

export const ArenaExportRoute = createRoute({
  method: "get",
  path: "/arena/export",
  tags: ["Arena"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "All arena votes for export",
      content: {
        "application/json": {
          schema: z.array(z.any()),
        },
      },
    },
  },
});

export const ArenaStatsRoute = createRoute({
  method: "get",
  path: "/arena/stats",
  tags: ["Arena"],
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Arena vote statistics",
      content: {
        "application/json": {
          schema: z.object({
            models: z.array(z.any()),
            totalVotes: z.number(),
          }),
        },
      },
    },
  },
});

// --- Admin Model Management ---

const ArenaModelSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  baseUrl: z.string(),
  maskedApiKey: z.string(),
  model: z.string(),
  enabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const ArenaModelCreateSchema = z.object({
  name: z.string().min(1),
  baseUrl: z.string().url(),
  apiKey: z.string().min(1),
  model: z.string().min(1),
  enabled: z.boolean().optional().default(true),
});

const ArenaModelUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  baseUrl: z.string().url().optional(),
  apiKey: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  enabled: z.boolean().optional(),
});

const ArenaTestConnectionSchema = z.object({
  baseUrl: z.string().url(),
  apiKey: z.string().min(1),
  model: z.string().min(1),
});

export const ArenaAdminListModelsRoute = createRoute({
  method: "get",
  path: "/arena/admin/models",
  tags: ["Arena Admin"],
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "รายการโมเดลทั้งหมด",
      content: {
        "application/json": {
          schema: z.object({ models: z.array(ArenaModelSchema) }),
        },
      },
    },
  },
});

export const ArenaAdminCreateModelRoute = createRoute({
  method: "post",
  path: "/arena/admin/models",
  tags: ["Arena Admin"],
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": { schema: ArenaModelCreateSchema },
      },
    },
  },
  responses: {
    201: {
      description: "สร้างโมเดลสำเร็จ",
      content: {
        "application/json": { schema: ArenaModelSchema },
      },
    },
  },
});

export const ArenaAdminUpdateModelRoute = createRoute({
  method: "put",
  path: "/arena/admin/models/{id}",
  tags: ["Arena Admin"],
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        "application/json": { schema: ArenaModelUpdateSchema },
      },
    },
  },
  responses: {
    200: {
      description: "อัปเดตโมเดลสำเร็จ",
      content: {
        "application/json": { schema: ArenaModelSchema },
      },
    },
  },
});

export const ArenaAdminDeleteModelRoute = createRoute({
  method: "delete",
  path: "/arena/admin/models/{id}",
  tags: ["Arena Admin"],
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
  },
  responses: {
    200: {
      description: "ลบโมเดลสำเร็จ",
      content: {
        "application/json": {
          schema: z.object({ success: z.boolean() }),
        },
      },
    },
  },
});

export const ArenaAdminTestConnectionRoute = createRoute({
  method: "post",
  path: "/arena/admin/models/test",
  tags: ["Arena Admin"],
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": { schema: ArenaTestConnectionSchema },
      },
    },
  },
  responses: {
    200: {
      description: "ผลการทดสอบการเชื่อมต่อ",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
});
