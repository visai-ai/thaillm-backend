import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";

// Push subscription schema
export const PushSubscriptionSchema = z
  .object({
    endpoint: z
      .string()
      .openapi({ example: "https://fcm.googleapis.com/fcm/send/...", description: "URL ของปลายทาง" }),
    keys: z.object({
      p256dh: z.string().openapi({ example: "BNJxwH...", description: 'รหัสกุญแจ' }),
      auth: z.string().openapi({ example: "tBH...", description: 'รหัสกุญแจ' }),
    }).openapi({ description: "รหัสกุญแจสำหรับการส่งข้อมูลแบบพุช" }),
    userId: z
      .string()
      .uuid()
      .openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของผู้ใช้งาน" }),
  })
  .openapi("PushSubscription", {
    description: "ข้อมูลการสมัครรับการแจ้งเตือนแบบพุช",
  });

// Subscribe request schema
export const SubscribeRequestSchema = z.object({
  endpoint: z.string().openapi({ example: "https://fcm.googleapis.com/fcm/send/...", description: "URL ของปลายทาง" }),
  keys: z.object({
    p256dh: z.string().openapi({ example: "BNJxwH...", description: 'รหัสกุญแจ' }),
    auth: z.string().openapi({ example: "tBH...", description: 'รหัสกุญแจ' })
  }).openapi({ description: "รหัสกุญแจสำหรับการส่งข้อมูลแบบพุช" }),
  userAgent: z.string().optional().openapi({ example: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", description: "สตริงข้อมูลที่เบราว์เซอร์หรือแอปพลิเคชันส่งไปยังเว็บเซิร์ฟเวอร์" }),
});

// Subscribe response schema
export const SubscribeResponseSchema = z
  .object({
    success: z.boolean().openapi({ example: true, description: "สถานะการสมัคร" }),
    message: z.string().openapi({ example: "Subscription successful", description: "ข้อความแสดงผลเมื่อสมัครสำเร็จ" })
  })
  .openapi("SubscribeResponse", {
    description: "การตอบกลับการสมัครรับการแจ้งเตือนแบบพุช",
  });

// Error response schema
export const ErrorResponseSchema = z
  .object({
    error: z.string().openapi({ example: "Bad request", description: "ข้อความอธิบายข้อผิดพลาด" }),
    timestamp: z.string().openapi({ example: "2023-01-01T00:00:00Z", description: "เวลาปัจจุบันตามมาตรฐาน ISO 8601" })
  })
  .openapi("ErrorResponse", {
    description: "ข้อผิดพลาด",
  });

// Unsubscribe request schema
export const UnsubscribeRequestSchema = z.object({
  endpoint: z.string().openapi({ example: "https://fcm.googleapis.com/fcm/send/...", description: "URL ของปลายทาง" }),
});

// Unsubscribe response schema
export const UnsubscribeResponseSchema = z
  .object({
    success: z.boolean().openapi({ example: true, description: "สถานะการยกเลิก" }),
    message: z.string().openapi({ example: "Unsubscription successful", description: "ข้อความแสดงผลเมื่อยกเลิกสำเร็จ" })
  })
  .openapi("UnsubscribeResponse", {
    description: "การตอบกลับการยกเลิกการรับการแจ้งเตือนแบบพุช",
  });

// Get subscriptions response schema
export const GetSubscriptionsResponseSchema = z
  .object({
    subscriptions: z.number().openapi({ example: 1, description: "จำนวนการสมัครรับการแจ้งเตือนแบบพุช" }),
    endpoints: z.array(z.string()).openapi({ example: ["https://fcm.googleapis.com/fcm/send/..."], description: "URL ของปลายทาง" })
  })
  .openapi("GetSubscriptionsResponse", {
    description: "การตอบกลับรายการการสมัครรับการแจ้งเตือนแบบพุช",
  });

// Routes
export const getSubscriptionsRoute = createRoute({
  method: "get",
  path: "/api/push/subscribe",
  tags: ["Push Notifications"],
  summary: "รับรายการสมัครรับการแจ้งเตือนแบบพุช",
  description:
    "รับรายการสมัครรับการแจ้งเตือนแบบพุช",
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Subscriptions retrieved successfully",
      content: {
        "application/json": {
          schema: GetSubscriptionsResponseSchema,
        },
      },
    },
    401: {
      description: "Unauthorized",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
    500: {
      description: "Internal server error",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

export const subscribeRoute = createRoute({
  method: "post",
  path: "/api/push/subscribe",
  tags: ["Push Notifications"],
  summary: "สมัครรับการแจ้งเตือนแบบพุช",
  description: "สมัครรับการแจ้งเตือนแบบพุช",
  security: [{ BearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": {
          schema: SubscribeRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Subscription successful",
      content: {
        "application/json": {
          schema: SubscribeResponseSchema,
        },
      },
    },
    400: {
      description: "Bad request",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
    401: {
      description: "Unauthorized",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

export const unsubscribeRoute = createRoute({
  method: "delete",
  path: "/api/push/subscribe/{endpoint}",
  tags: ["Push Notifications"],
  summary: "ยกเลิกการรับการแจ้งเตือนแบบพุช",
  description: "ยกเลิกการรับการแจ้งเตือนแบบพุช",
  security: [{ BearerAuth: [] }],
  request: {
    params: z.object({
      endpoint: z
        .string()
        .openapi({ example: "https://fcm.googleapis.com/fcm/send/..." }),
    }),
  },
  responses: {
    200: {
      description: "Unsubscription successful",
      content: {
        "application/json": {
          schema: UnsubscribeResponseSchema,
        },
      },
    },
    400: {
      description: "Bad request",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
    401: {
      description: "Unauthorized",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
    404: {
      description: "Subscription not found or access denied",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
    500: {
      description: "Internal server error",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});
