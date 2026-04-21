import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import { ErrorSchema } from "../../schemas/errorSchemas";

// Success Response Schema
export const SuccessResponseSchema = z
  .object({
    success: z
      .boolean()
      .openapi({ example: true, description: "สถานะการสำเร็จ" }),
    message: z.string().optional().openapi({
      example: "Operation completed successfully",
      description: "ข้อความแสดงผล",
    }),
  })
  .openapi("SuccessResponse");

// Chat Room Schemas
export const ChatRoomSchema = z
  .object({
    id: z.string().uuid().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของห้องสนทนา",
    }),
    title: z
      .string()
      .openapi({ example: "My Chat Room", description: "ชื่อของห้องสนทนา" }),
    description: z.string().nullable().optional().openapi({
      example: "A chat about health",
      description: "รายละเอียดของห้องสนทนา",
    }),
    userId: z.string().uuid().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของผู้ใช้",
    }),
    createdAt: z.string().openapi({
      example: "2024-01-01T00:00:00Z",
      description: "วันและเวลาที่สร้าง",
    }),
    updatedAt: z.string().openapi({
      example: "2024-01-01T00:00:00Z",
      description: "วันและเวลาที่อัปเดตล่าสุด",
    }),
  })
  .openapi("ChatRoom");

export const CreateChatRoomSchema = z.object({
  id: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของห้องสนทนา",
  }),
  title: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .openapi({ example: "My Chat Room", description: "ชื่อของห้องสนทนา" }),
  description: z.string().max(500).optional().openapi({
    example: "A chat about health",
    description: "รายละเอียดของห้องสนทนา",
  }),
});

// AI Chat Schemas
export const ChatWithAISchema = z
  .object({
    event: z
      .string()
      .optional()
      .openapi({ example: "event type", description: "ประเภทเหตุการณ์" }),
    data: z.string().openapi({
      example: "event payload",
      description:
        "ข้อมูลที่ส่งผ่านเหตุการณ์ในรูปแบบของสตริงหรือออปเจ็กต์ JSON",
    }),
    id: z.string().optional().openapi({
      example: "event id",
      description: "ตัวระบุเฉพาะสำหรับเหตุการณ์",
    }),
    retry: z.number().optional().openapi({
      example: 3000,
      description:
        "ระยะเวลาหน่วงในการเชื่อมต่อใหม่ (หน่วยเป็นมิลลิวินาที) หากการเชื่อมต่อขาดหายไป",
    }),
  })
  .openapi("AIChatConversation");

export const ChatWithAIRequestSchema = z.object({
  prompt: z.string().min(1).openapi({
    example: "Hello, how are you?",
    description: "ข้อความที่ต้องการสนทนา",
  }),
  chatroomId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของห้องสนทนา",
  }),
  userConversationId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนา",
  }),
  responseToConversationId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไม่แนะนำให้ใช้: กรุณาใช้ userConversationId แทน",
  }),
});

// Chat Conversation Schemas
export const ChatConversationSchema = z
  .object({
    id: z.string().uuid().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของการสนทนา",
    }),
    chatroomId: z.string().uuid().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของห้องสนทนา",
    }),
    role: z
      .string()
      .openapi({ example: "user", description: "บทบาทของผู้ใช้" }),
    content: z.string().openapi({
      example: "Hello, how are you?",
      description: "เนื้อหาของการสนทนา",
    }),
    actionType: z
      .string()
      .nullable()
      .optional()
      .openapi({ example: "choice", description: "ประเภทการปฏิบัติ" }),
    choices: z
      .array(z.string())
      .nullable()
      .optional()
      .openapi({
        example: ["Option 1", "Option 2"],
        description: "รายการทางเลือก",
      }),
    selectedChoices: z
      .array(z.string())
      .nullable()
      .optional()
      .openapi({
        example: ["Option 1"],
        description: "รายการทางเลือกที่เลือก",
      }),
    options: z
      .array(
        z.object({
          label: z.string(),
          value: z.string().optional(),
        })
      )
      .nullable()
      .optional()
      .openapi({
        example: [{ label: "Yes", value: "yes" }],
        description: "รายการตัวเลือก",
      }),
    disabled: z
      .boolean()
      .openapi({ example: false, description: "สถานะการปิดใช้งาน" }),
    title: z
      .string()
      .nullable()
      .optional()
      .openapi({ example: "Message Title", description: "ชื่อของการสนทนา" }),
    hasInput: z
      .boolean()
      .openapi({ example: false, description: "สถานะการใช้อินพุต" }),
    responseToConversationId: z.string().uuid().nullable().optional().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของการสนทนาที่ตอบกลับ",
    }),
    category: z
      .string()
      .nullable()
      .optional()
      .openapi({ example: "medical_advice", description: "ประเภทของการสนทนา" }),
    toolCalls: z
      .array(
        z.object({
          id: z.string(),
          type: z.literal("function"),
          function: z.object({
            name: z.string(),
            arguments: z.string(),
          }),
        })
      )
      .nullable()
      .optional()
      .openapi({
        example: [
          {
            id: "call_123",
            type: "function",
            function: { name: "search_medical_facts", arguments: "{}" },
          },
        ],
        description: "Tool calls made by the assistant",
      }),
    metadata: z
      .record(z.any())
      .nullable()
      .optional()
      .openapi({
        description: "Additional metadata for the conversation",
      }),
    createdAt: z.string().openapi({
      example: "2024-01-01T00:00:00Z",
      description: "วันและเวลาที่สร้าง",
    }),
  })
  .openapi("ChatConversation");

export const CreateChatConversationSchema = z.object({
  id: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนา",
  }),
  chatroomId: z.string().uuid().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของห้องสนทนา",
  }),
  role: z.string().openapi({ example: "user", description: "บทบาทของผู้ใช้" }),
  content: z.string().min(1).openapi({
    example: "Hello, how are you?",
    description: "เนื้อหาของการสนทนา",
  }),
  actionType: z
    .string()
    .optional()
    .openapi({ example: "choice", description: "ประเภทการปฏิบัติ" }),
  choices: z
    .array(z.string())
    .optional()
    .openapi({
      example: ["Option 1", "Option 2"],
      description: "รายการทางเลือก",
    }),
  selectedChoices: z
    .array(z.string())
    .optional()
    .openapi({ example: ["Option 1"], description: "รายการทางเลือกที่เลือก" }),
  options: z
    .array(
      z.object({
        label: z.string(),
        value: z.string().optional(),
      })
    )
    .optional()
    .openapi({
      example: [{ label: "Yes", value: "yes" }],
      description: "รายการตัวเลือก",
    }),
  disabled: z
    .boolean()
    .optional()
    .openapi({ example: false, description: "สถานะการปิดใช้งาน" }),
  title: z
    .string()
    .optional()
    .openapi({ example: "Message Title", description: "ชื่อของการสนทนา" }),
  hasInput: z
    .boolean()
    .optional()
    .openapi({ example: false, description: "สถานะการใช้อินพุต" }),
  responseToConversationId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนาที่ตอบกลับ",
  }),
  category: z
    .string()
    .optional()
    .openapi({ example: "medical_advice", description: "ประเภทของการสนทนา" }),
});

export const UpdateChatConversationSchema = z.object({
  role: z
    .string()
    .optional()
    .openapi({ example: "user", description: "บทบาทของผู้ใช้" }),
  content: z
    .string()
    .min(1)
    .optional()
    .openapi({ example: "Updated content", description: "เนื้อหาของการสนทนา" }),
  selectedChoices: z
    .array(z.string())
    .optional()
    .openapi({ example: ["Option 1"], description: "รายการทางเลือกที่เลือก" }),
  actionType: z
    .string()
    .optional()
    .openapi({ example: "choice", description: "ประเภทการปฏิบัติ" }),
  choices: z
    .array(z.string())
    .optional()
    .openapi({
      example: ["Option 1", "Option 2"],
      description: "รายการทางเลือก",
    }),
  options: z
    .array(
      z.object({
        label: z.string(),
        value: z.string().optional(),
      })
    )
    .optional()
    .openapi({
      example: [{ label: "Yes", value: "yes" }],
      description: "รายการตัวเลือก",
    }),
  disabled: z
    .boolean()
    .optional()
    .openapi({ example: false, description: "สถานะการปิดใช้งาน" }),
  title: z
    .string()
    .optional()
    .openapi({ example: "Message Title", description: "ชื่อของการสนทนา" }),
  hasInput: z
    .boolean()
    .optional()
    .openapi({ example: false, description: "สถานะการใช้อินพุต" }),
  responseToConversationId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนาที่ตอบกลับ",
  }),
  category: z
    .string()
    .optional()
    .openapi({ example: "medical_advice", description: "ประเภทของการสนทนา" }),
});

export const UpsertChatConversationSchema = z.object({
  id: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนาที่ต้องการอัปเดตหรือสร้างใหม่",
  }),
  chatroomId: z.string().uuid().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของห้องสนทนา",
  }),
  role: z
    .string()
    .optional()
    .openapi({ example: "user", description: "บทบาทของผู้ใช้" }),
  content: z.string().min(1).optional().openapi({
    example: "Hello, how are you?",
    description: "เนื้อหาของการสนทนา",
  }),
  actionType: z
    .string()
    .optional()
    .openapi({ example: "choice", description: "ประเภทการปฏิบัติ" }),
  choices: z
    .array(z.string())
    .optional()
    .openapi({
      example: ["Option 1", "Option 2"],
      description: "รายการทางเลือก",
    }),
  selectedChoices: z
    .array(z.string())
    .optional()
    .openapi({ example: ["Option 1"], description: "รายการทางเลือกที่เลือก" }),
  options: z
    .array(
      z.object({
        label: z.string(),
        value: z.string().optional(),
      })
    )
    .optional()
    .openapi({
      example: [{ label: "Yes", value: "yes" }],
      description: "รายการตัวเลือก",
    }),
  disabled: z
    .boolean()
    .optional()
    .openapi({ example: false, description: "สถานะการปิดใช้งาน" }),
  title: z
    .string()
    .optional()
    .openapi({ example: "Message Title", description: "ชื่อของการสนทนา" }),
  hasInput: z
    .boolean()
    .optional()
    .openapi({ example: false, description: "สถานะการใช้อินพุต" }),
  responseToConversationId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนาที่ตอบกลับ",
  }),
  category: z
    .string()
    .optional()
    .openapi({ example: "medical_advice", description: "ประเภทของการสนทนา" }),
  toolCalls: z
    .array(
      z.object({
        id: z.string(),
        type: z.literal("function"),
        function: z.object({
          name: z.string(),
          arguments: z.string(),
        }),
      })
    )
    .optional()
    .openapi({
      example: [
        {
          id: "call_123",
          type: "function",
          function: {
            name: "get_weather",
            arguments: '{"location": "Bangkok"}',
          },
        },
      ],
      description: "รายการเครื่องมือที่ใช้สำหรับการสนทนา",
    }),
  toolCallId: z.string().optional().openapi({
    example: "chatcmpl-181d746eaf7c4327b32687d8b619c49",
    description: "ไอดีของการเรียกเครื่องมือ (สำหรับข้อความที่มี role = 'tool')",
  }),
  metadata: z.record(z.any()).optional().openapi({
    description: "ข้อมูลเพิ่มเติมของการสนทนา",
  }),
});

export const UpdateConversationWithResponseSchema = z.object({
  conversationId: z.string().uuid().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนา",
  }),
  responseConversationId: z.string().uuid().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการสนทนาที่ตอบกลับ",
  }),
  category: z
    .string()
    .min(1)
    .openapi({ example: "medical_advice", description: "ประเภทของการสนทนา" }),
});

// Response Schemas
export const ChatRoomsResponseSchema = z
  .array(ChatRoomSchema)
  .openapi("ChatRoomsResponse");
export const ChatConversationsResponseSchema = z
  .array(ChatConversationSchema)
  .openapi("ChatConversationsResponse");

export const UpdateConversationWithResponseResponseSchema = z
  .object({
    success: z
      .boolean()
      .openapi({ example: true, description: "สถานะการสำเร็จ" }),
    message: z.string().openapi({
      example: "Conversations updated successfully",
      description: "ข้อความแสดงผล",
    }),
  })
  .openapi("UpdateConversationWithResponseResponse");

// Admin Chat Stats Schemas
export const ChatConversationStatsQuerySchema = z.object({
  startTime: z
    .string()
    .optional()
    .describe("เวลาเริ่มต้นตามมาตรฐาน ISO 8601 (YYYY-MM-DDTHH:mm:ss.sssZ)"),
  endTime: z
    .string()
    .optional()
    .describe("เวลาสิ้นสุดตามมาตรฐาน ISO 8601 (YYYY-MM-DDTHH:mm:ss.sssZ)"),
});

export const CategoryStatsSchema = z.object({
  category: z
    .string()
    .nullable()
    .openapi({ example: "medical_advice", description: "ประเภทของการสนทนา" }),
  count: z.number().openapi({ example: 10, description: "จำนวนการสนทนา" }),
  date: z
    .string()
    .optional()
    .describe("Date in YYYY-MM-DD format when grouped by day")
    .openapi({ example: "2023-01-01", description: "วันที่" }),
});

export const ChatConversationStatsResponseSchema = z.object({
  success: z
    .boolean()
    .openapi({ example: true, description: "สถานะการสำเร็จ" }),
  data: z.array(CategoryStatsSchema).openapi({ description: "ข้อมูลการสนทนา" }),
  total: z
    .number()
    .openapi({ example: 100, description: "จำนวนการสนทนาทั้งหมด" }),
  summary: z
    .object({
      totalConversations: z
        .number()
        .openapi({ example: 100, description: "จำนวนการสนทนา" }),
      categories: z.record(z.string(), z.number()).openapi({
        description: "รายการประเภทการสนทนา",
      }),
    })
    .openapi({ description: "สรุปข้อมูลการสนทนา" }),
  timeRange: z
    .object({
      startTime: z.string().optional().openapi({
        example: "2023-01-01T00:00:00Z",
        description: "เวลาเริ่มต้น",
      }),
      endTime: z.string().optional().openapi({
        example: "2023-01-01T00:00:00Z",
        description: "เวลาสิ้นสุด",
      }),
    })
    .openapi({ description: "ช่วงเวลาการสนทนา" }),
});

export type ChatConversationStatsQuery = z.infer<
  typeof ChatConversationStatsQuerySchema
>;
export type CategoryStats = z.infer<typeof CategoryStatsSchema>;
export type ChatConversationStatsResponse = z.infer<
  typeof ChatConversationStatsResponseSchema
>;

// Routes - Only essential endpoints
export const createChatRoomRoute = createRoute({
  tags: ["Chat"],
  method: "post",
  security: [{ BearerAuth: [] }],
  path: "/chat/rooms",
  summary: "สร้างห้องสนทนาสำหรับผู้ใช้งาน",
  description: "สร้างห้องสนทนาสำหรับผู้ใช้งาน",
  request: {
    body: {
      content: {
        "application/json": {
          schema: CreateChatRoomSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Chat room created successfully",
      content: {
        "application/json": {
          schema: ChatRoomSchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const getChatRoomsRoute = createRoute({
  tags: ["Chat"],
  method: "get",
  security: [{ BearerAuth: [] }],
  path: "/chat/rooms",
  summary: "รับรายการห้องสนทนาของผู้ใช้งาน (เฉพาะชื่อห้องสนทนาเท่านั้น)",
  description: "รับรายการห้องสนทนาของผู้ใช้งาน (เฉพาะชื่อห้องสนทนาเท่านั้น)",
  responses: {
    200: {
      description: "Chat rooms retrieved successfully",
      content: {
        "application/json": {
          schema: ChatRoomsResponseSchema,
        },
      },
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const getConversationsRoute = createRoute({
  tags: ["Chat"],
  method: "get",
  security: [{ BearerAuth: [] }],
  path: "/chat/rooms/{id}/conversations",
  summary: "รับรายการสนทนาทั้งหมดของห้องสนทนาที่ระบุ",
  description: "รับรายการสนทนาทั้งหมดของห้องสนทนาที่ระบุ",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          param: { name: "id", in: "path" },
          example: "123e4567-e89b-12d3-a456-426614174000",
        }),
    }),
  },
  responses: {
    200: {
      description: "Conversations retrieved successfully",
      content: {
        "application/json": {
          schema: ChatConversationsResponseSchema,
        },
      },
    },
    403: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Forbidden - not your chat room",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Chat room not found",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const ChatWithAIRoute = createRoute({
  tags: ["Chat"],
  method: "post",
  security: [{ BearerAuth: [] }],
  path: "/chat/ai",
  summary: "สนทนากับ AI",
  description: "สนทนากับ AI",
  request: {
    body: {
      content: {
        "application/json": {
          schema: ChatWithAIRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "text/event-stream": {
          schema: ChatWithAISchema,
        },
      },
      description: "Streaming response retrieved successfully",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    429: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Too many requests - rate limit exceeded",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const AIChatRoute = createRoute({
  tags: ["AI Chat"],
  method: "post",
  security: [{ ApiKeyAuth: [] }],
  path: "/chat",
  summary: "สนทนากับ AI",
  description: "สนทนากับ AI",
  request: {
    body: {
      content: {
        "application/json": {
          schema: ChatWithAIRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "text/event-stream": {
          schema: ChatWithAISchema,
        },
      },
      description: "Streaming response retrieved successfully",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    429: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Too many requests - rate limit exceeded",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const createConversationRoute = createRoute({
  tags: ["Chat"],
  method: "post",
  security: [{ BearerAuth: [] }],
  path: "/chat/conversations",
  summary: "สร้างการสนทนาใหม่สำหรับห้องสนทนาที่ระบุ",
  description: "สร้างการสนทนาใหม่สำหรับห้องสนทนาที่ระบุ",
  request: {
    body: {
      content: {
        "application/json": {
          schema: CreateChatConversationSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Conversation created successfully",
      content: {
        "application/json": {
          schema: SuccessResponseSchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const deleteChatRoomRoute = createRoute({
  tags: ["Chat"],
  method: "delete",
  security: [{ BearerAuth: [] }],
  path: "/chat/rooms/{id}",
  summary: "ลบห้องสนทนาและบันทึกการสนทนาทั้งหมด",
  description: "ลบห้องสนทนาและบันทึกการสนทนาทั้งหมด",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          param: { name: "id", in: "path" },
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของห้องสนทนาที่ต้องการลบ",
        }),
    }),
  },
  responses: {
    200: {
      description: "Chat room deleted successfully",
      content: {
        "application/json": {
          schema: z.object({
            success: z
              .boolean()
              .openapi({ example: true, description: "สถานะการสำเร็จ" }),
            message: z.string().openapi({
              example: "Chat room deleted successfully",
              description: "ข้อความแสดงผล",
            }),
          }),
        },
      },
    },
    403: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Forbidden - not your chat room",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Chat room not found",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const updateConversationRoute = createRoute({
  tags: ["Chat"],
  method: "put",
  security: [{ BearerAuth: [] }],
  path: "/chat/conversations/{id}",
  summary: "อัปเดตข้อมูลของการสนทนา",
  description: "อัปเดตข้อมูลของการสนทนา",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          param: { name: "id", in: "path" },
          example: "123e4567-e89b-12d3-a456-426614174000",
        }),
    }),
    body: {
      content: {
        "application/json": {
          schema: UpdateChatConversationSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Conversation updated successfully",
      content: {
        "application/json": {
          schema: SuccessResponseSchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Conversation not found",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const upsertConversationRoute = createRoute({
  tags: ["Chat"],
  method: "put",
  security: [{ BearerAuth: [] }],
  path: "/chat/conversations",
  summary: "สร้างหรืออัปเดตการสนทนา",
  description: "สร้างหรืออัปเดตการสนทนา",
  request: {
    body: {
      content: {
        "application/json": {
          schema: UpsertChatConversationSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Conversation upserted successfully",
      content: {
        "application/json": {
          schema: SuccessResponseSchema,
        },
      },
    },
    201: {
      description: "Conversation created successfully",
      content: {
        "application/json": {
          schema: SuccessResponseSchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const updateConversationWithResponseRoute = createRoute({
  tags: ["Chat"],
  method: "put",
  security: [{ BearerAuth: [] }],
  path: "/chat/conversations/update-with-response",
  summary: "อัปเดตที่มาและคำตอบสำหรับการสนทนาที่ระบุ",
  description: "อัปเดตที่มาและคำตอบสำหรับการสนทนาที่ระบุ",
  request: {
    body: {
      content: {
        "application/json": {
          schema: UpdateConversationWithResponseSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Conversations updated successfully",
      content: {
        "application/json": {
          schema: UpdateConversationWithResponseResponseSchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "One or both conversations not found",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

export const getChatConversationStatsRoute = createRoute({
  tags: ["Chat"],
  method: "get",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/chat/conversation-stats",
  summary: "รับสถิติของการสนทนาแบบแยกประเภท (เฉพาะแอดมินเท่านั้น)",
  description: "บสถิติของการสนทนาแบบแยกประเภท (เฉพาะแอดมินเท่านั้น)",
  request: {
    query: ChatConversationStatsQuerySchema,
  },
  responses: {
    200: {
      description: "Chat conversation statistics retrieved successfully",
      content: {
        "application/json": {
          schema: ChatConversationStatsResponseSchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - invalid date format",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - authentication required",
    },
    403: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Forbidden - admin role required",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

// Pending Tool Call Schemas
export const PendingToolCallSchema = z
  .object({
    id: z.string().uuid().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของ pending tool call",
    }),
    toolName: z.string().openapi({
      example: "add-medical-reminder",
      description: "ชื่อของ tool ที่รอดำเนินการ",
    }),
    toolArgs: z.record(z.unknown()).openapi({
      description: "อาร์กิวเมนต์ของ tool",
    }),
    chatroomId: z.string().uuid().nullable().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของห้องสนทนา",
    }),
    status: z.string().openapi({
      example: "pending",
      description: "สถานะของ pending tool call",
    }),
    createdAt: z.string().openapi({
      example: "2024-01-01T00:00:00Z",
      description: "วันและเวลาที่สร้าง",
    }),
  })
  .openapi("PendingToolCall");

export const PendingToolCallsResponseSchema = z
  .array(PendingToolCallSchema)
  .openapi("PendingToolCallsResponse");

export const getPendingToolCallsRoute = createRoute({
  tags: ["Chat"],
  method: "get",
  security: [{ BearerAuth: [] }],
  path: "/chat/rooms/{id}/pending-tool-calls",
  summary: "รับรายการ pending tool calls สำหรับห้องสนทนาที่ระบุ",
  description:
    "รับรายการ pending tool calls สำหรับห้องสนทนาที่ระบุ ใช้สำหรับ resume pending actions เมื่อผู้ใช้กลับมาที่ห้องสนทนา",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          param: { name: "id", in: "path" },
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของห้องสนทนา",
        }),
    }),
  },
  responses: {
    200: {
      description: "Pending tool calls retrieved successfully",
      content: {
        "application/json": {
          schema: PendingToolCallsResponseSchema,
        },
      },
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    403: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Forbidden - not your chat room",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Chat room not found",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});

// Tool Response Schemas
export const ToolResponseRequestSchema = z.object({
  id: z.string().uuid().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "Id of the pending tool call (primary key)",
  }),
  cancelled: z.boolean().optional().openapi({
    example: false,
    description: "Whether the user cancelled the action",
  }),
  data: z.any().optional().openapi({
    description: "Form data from the frontend (when not cancelled)",
  }),
});

export const toolResponseRoute = createRoute({
  tags: ["Chat"],
  method: "post",
  security: [{ BearerAuth: [] }],
  path: "/chat/ai/tool-response",
  summary: "Send tool response from frontend",
  description:
    "Send response data from frontend UI (e.g., modal form) back to waiting tool and continue LLM conversation",
  request: {
    body: {
      content: {
        "application/json": {
          schema: ToolResponseRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Tool response received and LLM conversation continued",
      content: {
        "text/event-stream": {
          schema: ChatWithAISchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Pending tool call not found",
    },
    500: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Internal server error",
    },
  },
});
