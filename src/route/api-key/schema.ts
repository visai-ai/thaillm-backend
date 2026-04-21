import { ErrorSchema } from "@/schemas/errorSchemas";
import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";

export const ApiKeySchema = z
  .object({
    id: z.string().uuid().openapi({ example: "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d", description: "ไอดีของ API key" }),
    userId: z.string().uuid().openapi({ example: "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d", description: "ไอดีของผู้ใช้งาน" }),
    name: z.string().openapi({ example: "API Key Name", description: "ชื่อ API key" }),
    apiKey: z.string().openapi({ example: "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d", description: "API key" }),
    isActivated: z.boolean().openapi({ example: true, description: "สถานะการใช้งาน" }),
    usageLimit: z.number().nullable().optional().openapi({ example: 100, description: "จำกัดจำนวนการใช้งาน" }),
    limitPeriod: z.enum(["day", "month"]).nullable().optional().openapi({ example: "day", description: "ระยะเวลาการใช้งาน" }),
    currentUsage: z.number().openapi({ example: 50, description: "จำนวนการใช้งานปัจจุบัน" }),
    createdAt: z.string().openapi({ example: "2023-01-01T00:00:00Z", description: "วันและเวลาที่สร้าง API key" }),
    updatedAt: z.string().openapi({ example: "2023-01-01T00:00:00Z", description: "วันและเวลาที่อัปเดตข้อมูล API keyล่าสุด" })
  })
  .openapi("ApiKey");

export const ApiKeyListSchema = z.object({
  data: z.array(ApiKeySchema).openapi({ description: "รายการ API key" }),
  pagination: z.object({
    page: z.number().openapi({ example: 1, description: "เลขหน้า" }),
    limit: z.number().openapi({ example: 20, description: "จำนวนรายการ" }),
    total: z.number().openapi({ example: 1, description: "จำนวนรายการทั้งหมด" }),
    totalPages: z.number().openapi({ example: 1, description: "จำนวนหน้าทั้งหมด" })
  }).openapi({ description: "การแบ่งหน้า" }),
});

export const CreateApiKeySchema = z
  .object({
    name: z.string().min(1).openapi({ example: "API Key Name", description: "ชื่อ API key" }),
    isActivated: z.boolean().optional().openapi({ example: true, description: "สถานะการใช้งาน" }),
    usageLimit: z.number().int().min(0).nullable().optional().openapi({ example: 100, description: "จำกัดจำนวนการใช้งาน" }),
    limitPeriod: z.enum(["day", "month"]).nullable().optional().openapi({ example: "day", description: "ระยะเวลาการใช้งาน" })
  })
  .superRefine((data, ctx) => {
    const hasUsage = data.usageLimit !== undefined && data.usageLimit !== null;
    const hasPeriod =
      data.limitPeriod !== undefined && data.limitPeriod !== null;
    if (hasUsage !== hasPeriod) {
      if (!hasUsage) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "usageLimit is required when limitPeriod is provided",
          path: ["usageLimit"],
        });
      }
      if (!hasPeriod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "limitPeriod is required when usageLimit is provided",
          path: ["limitPeriod"],
        });
      }
    }
  });

export const UpdateApiKeySchema = z
  .object({
    name: z.string().min(1).optional().openapi({ example: "API Key Name", description: "ชื่อ API key" }),
    isActivated: z.boolean().optional().openapi({ example: true, description: "สถานะการใช้งาน" }),
    usageLimit: z
      .preprocess(
        (v) => (v === "" ? null : v),
        z.number().int().min(0).nullable()
      )
      .optional()
      .openapi({ example: 100, description: "จำกัดจำนวนการใช้งาน" }),
    limitPeriod: z
      .preprocess(
        (v) => (v === "" ? null : v),
        z.enum(["day", "month"]).nullable()
      )
      .optional()
      .openapi({ example: "day", description: "ระยะเวลาการใช้งาน" })
  })
  .superRefine((data, ctx) => {
    const providedUsage = data.usageLimit !== undefined;
    const providedPeriod = data.limitPeriod !== undefined;
    if (providedUsage !== providedPeriod) {
      if (!providedUsage) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "usageLimit must be provided (or null) when limitPeriod is present",
          path: ["usageLimit"],
        });
      }
      if (!providedPeriod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "limitPeriod must be provided (or null) when usageLimit is present",
          path: ["limitPeriod"],
        });
      }
    }
  });

export const listApiKeysRoute = createRoute({
  tags: ["API Keys"],
  method: "get",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/api-keys",
  summary: "รับรายการทั้งหมดของ API key",
  description: "รับรายการทั้งหมดของ API key",
  request: {
    query: z.object({
      page: z.string().optional().default("1").openapi({ example: "1", description: "เลขหน้า" }),
      limit: z.string().optional().default("10").openapi({ example: "10", description: "จำนวนรายการ" }),
      sortBy: z.string().optional().default("createdAt").openapi({ example: "createdAt", description: "การเรียงลำดับ" }),
      sortOrder: z.enum(["asc", "desc"]).optional().default("desc").openapi({ example: "desc", description: "การเรียงลำดับ" })
    }),
  },
  responses: {
    200: {
      description: "List API keys",
      content: {
        "application/json": {
          schema: ApiKeyListSchema,
        },
      },
    },
  },
});

export const getApiKeyByIdRoute = createRoute({
  tags: ["API Keys"],
  method: "get",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/api-keys/{id}",
  summary: "รับข้อมูล API key ตาม ID",
  description: "รับข้อมูล API key ตาม ID",
  request: {
    params: z.object({ id: z.string().uuid() }),
  },
  responses: {
    200: {
      description: "Get API key",
      content: { "application/json": { schema: ApiKeySchema } },
    },
    404: {
      description: "Not found",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

export const createApiKeyRoute = createRoute({
  tags: ["API Keys"],
  method: "post",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/api-keys",
  summary: "สร้าง API key ใหม่",
  description: "สร้าง API key ใหม่",
  request: {
    body: {
      content: {
        "application/json": {
          schema: CreateApiKeySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Created",
      content: { "application/json": { schema: ApiKeySchema } },
    },
    400: {
      description: "Bad request",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

export const updateApiKeyRoute = createRoute({
  tags: ["API Keys"],
  method: "put",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/api-keys/{id}",
  summary: "อัปเดตข้อมูล API key",
  description: "อัปเดตข้อมูล API key",
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        "application/json": {
          schema: UpdateApiKeySchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Updated",
      content: { "application/json": { schema: ApiKeySchema } },
    },
    400: {
      description: "Bad request",
      content: { "application/json": { schema: ErrorSchema } },
    },
    404: {
      description: "Not found",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

export const regenerateApiKeyRoute = createRoute({
  tags: ["API Keys"],
  method: "post",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/api-keys/{id}/regenerate",
  summary: "สร้าง API key ใหม่",
  description: "สร้าง API key ใหม่",
  request: {
    params: z.object({ id: z.string().uuid() }),
  },
  responses: {
    200: {
      description: "Regenerated",
      content: { "application/json": { schema: ApiKeySchema } },
    },
    404: {
      description: "Not found",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

export const deleteApiKeyRoute = createRoute({
  tags: ["API Keys"],
  method: "delete",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/api-keys/{id}",
  summary: "ลบ API key",
  description: "ลบ API key",
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: {
      description: "Deleted",
      content: {
        "application/json": { schema: z.object({ message: z.string().openapi({ example: "API key deleted", description: "ข้อความแสดงผลเมื่อลบ API key สำเร็จ" }) }) },
      },
    },
    404: {
      description: "Not found",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});
