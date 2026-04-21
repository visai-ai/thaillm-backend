import { ErrorSchema } from "@/schemas/errorSchemas";
import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";

// Appointment schema
export const appointmentSchema = z
  .object({
    id: z
      .string()
      .uuid()
      .openapi({
        example: "123e4567-e89b-12d3-a456-426614174000",
        description: "ไอดีของการนัดหมาย",
      }),
    userId: z
      .string()
      .openapi({
        example: "123e4567-e89b-12d3-a456-426614174000",
        description: "ไอดีของผู้ใช้",
      }),
    description: z
      .string()
      .optional()
      .openapi({
        example: "การนัดหมายแพทย์",
        description: "รายละเอียดการนัดหมาย",
      }),
    date: z
      .string()
      .openapi({
        example: "2023-01-01T10:00:00Z",
        description: "วันที่นัดหมาย",
      }), // ISO date string
    status: z
      .string()
      .optional()
      .openapi({ example: "scheduled", description: "สถานะการนัดหมาย" }),
    expectedTimeSlot: z
      .string()
      .optional()
      .openapi({
        example: "2023-02-01T10:00:00Z",
        description: "เวลาที่ต้องการนัดหมาย",
      }),
    reason: z
      .string()
      .optional()
      .openapi({ example: "Routine checkup", description: "เหตุผลการนัดหมาย" }),
    reasonDetail: z
      .string()
      .optional()
      .nullable()
      .openapi({ example: "ประวัติการซักถาม...", description: "รายละเอียดอาการเพิ่มเติม" }),
    note: z
      .string()
      .optional()
      .nullable()
      .openapi({ example: "Bring medical records", description: "หมายเหตุ" }),
    hospitalName: z
      .string()
      .optional()
      .openapi({ example: "General Hospital", description: "ชื่อโรงพยาบาล" }),
    departmentName: z
      .string()
      .optional()
      .openapi({ example: "Cardiology", description: "ชื่อแผนก" }),
    hospitalEmail: z
      .string()
      .optional()
      .openapi({ example: "test@test.com", description: "อีเมลโรงพยาบาล" }),
    alternativeDates: z
      .array(
        z.object({
          date: z.string().openapi({ description: "วันที่ทางเลือก (ISO)" }),
          time: z.string().openapi({ description: "เวลาทางเลือก (HH:MM:SS)" }),
        })
      )
      .optional()
      .nullable()
      .openapi({ description: "วัน/เวลานัดหมายทางเลือก" }),
  })
  .openapi({ description: "การนัดหมาย" });

const contactFieldsSchema = {
  contactFullName: z
    .string()
    .optional()
    .openapi({ description: "ชื่อ-นามสกุล สำหรับอีเมลถึงโรงพยาบาล" }),
  contactAge: z
    .string()
    .optional()
    .openapi({ description: "อายุ สำหรับอีเมลถึงโรงพยาบาล" }),
  contactEmail: z
    .string()
    .email()
    .optional()
    .openapi({ description: "อีเมลติดต่อกลับ สำหรับอีเมลถึงโรงพยาบาล" }),
  contactPhone: z
    .string()
    .optional()
    .openapi({ description: "เบอร์โทรติดต่อกลับ สำหรับอีเมลถึงโรงพยาบาล" }),
};

export const createAppointmentSchema = appointmentSchema
  .omit({ id: true, userId: true })
  .extend(contactFieldsSchema);

export const updateAppointmentSchema = appointmentSchema
  .partial()
  .omit({ id: true, userId: true })
  .extend(contactFieldsSchema);

export const getAllScehma = z.array(appointmentSchema);
export type GetAllAppointmentsType = z.infer<typeof getAllScehma>;

export const getByIDSchema = z
  .object({
    data: appointmentSchema,
  })
  .openapi({ description: "รายการการนัดหมาย" });

export const paginatedAppointmentResultSchema = z.object({
  data: z.array(appointmentSchema).openapi({ description: "รายการการนัดหมาย" }),
  pagination: z
    .object({
      page: z.number().openapi({ example: 1, description: "เลขหน้า" }),
      limit: z.number().openapi({ example: 20, description: "จำนวนรายการ" }),
      total: z
        .number()
        .openapi({ example: 1, description: "จำนวนรายการทั้งหมด" }),
      totalPages: z
        .number()
        .openapi({ example: 1, description: "จำนวนหน้าทั้งหมด" }),
    })
    .openapi({ description: "การแบ่งหน้า" }),
});

export type GetAllAppointmentsResponse = z.infer<
  typeof paginatedAppointmentResultSchema
>;

export const getAllAppointmentsRoute = createRoute({
  tags: ["Appointments"],
  method: "get",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/appointments",
  summary: "รับรายการทั้งหมดของการนัดหมาย",
  description: "รับรายการทั้งหมดของการนัดหมาย",
  request: {
    query: z.object({
      page: z.string().optional().describe("เลขหน้า").default("1"),
      limit: z.string().optional().describe("จำนวนรายการ").default("10"),
      futureOnly: z
        .string()
        .optional()
        .describe(
          "กรองข้อมูลเฉพาะการนัดหมายในปัจจุบันหรืออนาคต ใส่ 'true' เพื่อเปิดใช้งาน"
        ),
      historyOnly: z
        .string()
        .optional()
        .describe("กรองข้อมูลเฉพาะการนัดหมายในอดีต ใส่ 'true' เพื่อเปิดใช้งาน"),
    }),
  },
  responses: {
    200: {
      description: "Paginated list of appointments",
      content: {
        "application/json": {
          schema: paginatedAppointmentResultSchema,
          examples: {
            "application/json": {
              value: {
                data: [
                  {
                    id: "a1b2c3d4-e5f6-7890-1234-56789abcdef0",
                    date: "2023-01-01T10:00:00Z",
                    userId: "user-uuid-123",
                    description: "Medical Appointment",
                    status: "scheduled",
                    expectedTimeSlot: "2023-02-01T10:00:00Z",
                    reason: "Routine checkup",
                    note: "Bring medical records",
                    departmentName: "Cardiology",
                    hospitalName: "General Hospital",
                    hospitalEmail: "test@test.com",
                  },
                ],
                pagination: {
                  page: 1,
                  limit: 20,
                  total: 1,
                  totalPages: 1,
                },
              },
            },
          },
        },
      },
    },
  },
});

export const getAppointmentByIdRoute = createRoute({
  tags: ["Appointments"],
  method: "get",
  path: "/appointments/{id}",
  summary: "รับข้อมูลการนัดหมายตาม ID",
  description: "รับข้อมูลการนัดหมายตาม ID",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของการนัดหมาย",
        }),
    }),
  },
  security: [
    {
      BearerAuth: [],
    },
  ],
  responses: {
    200: {
      description: "Appointment found",
      content: {
        "application/json": {
          schema: getByIDSchema,
        },
      },
    },
    404: {
      description: "Appointment not found",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    500: {
      description: "Internal server error",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const createAppointmentRoute = createRoute({
  tags: ["Appointments"],
  method: "post",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/appointments",
  summary: "สร้างการนัดหมายใหม่",
  description: "สร้างการนัดหมายใหม่",
  request: {
    body: {
      content: {
        "application/json": {
          schema: createAppointmentSchema,
          examples: {
            "application/json": {
              value: {
                date: "2023-01-01T10:00:00Z",
                description: "การนัดหมายแพทย์",
                status: "active",
                expectedTimeSlot: "08:00:00",
                reason: "Routine checkup",
                note: "Bring medical records",
                departmentName: "Cardiology",
                hospitalName: "General Hospital",
                hospitalEmail: "test@test.com",
              },
            },
          },
        },
      },
    },
  },
  responses: {
    200: {
      description: "Appointment created",
      content: {
        "application/json": {
          schema: appointmentSchema,
        },
      },
    },
    400: {
      description: "Bad request",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const updateAppointmentRoute = createRoute({
  tags: ["Appointments"],
  method: "put",
  path: "/appointments/{id}",
  summary: "อัปเดตข้อมูลการนัดหมาย",
  description: "อัปเดตข้อมูลการนัดหมาย",
  security: [
    {
      BearerAuth: [],
    },
  ],
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของการนัดหมาย",
        }),
    }),
    body: {
      content: {
        "application/json": {
          schema: updateAppointmentSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Appointment updated",
      content: {
        "application/json": {
          schema: appointmentSchema,
        },
      },
    },
    400: {
      description: "Bad request",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    404: {
      description: "Appointment not found",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    500: {
      description: "Internal server error",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const deleteAppointmentRoute = createRoute({
  tags: ["Appointments"],
  method: "delete",
  path: "/appointments/{id}",
  summary: "ลบการนัดหมาย",
  description: "ลบการนัดหมาย",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของการนัดหมาย",
        }),
    }),
  },
  security: [
    {
      BearerAuth: [],
    },
  ],
  responses: {
    200: {
      description: "Appointment deleted",
      content: {
        "application/json": {
          schema: z.object({
            message: z
              .string()
              .openapi({
                example: "Appointment deleted",
                description: "ข้อความแสดงผลเมื่อลบการนัดหมายสำเร็จ",
              }),
          }),
        },
      },
    },
    400: {
      description: "Bad request",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    404: {
      description: "Appointment not found",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const aiCreateAppointmentSchema = appointmentSchema.omit({ id: true });
export const aiCreateAppointmentRoute = createRoute({
  tags: ["AI Appointments"],
  method: "post",
  security: [
    {
      ApiKeyAuth: [],
    },
  ],
  path: "/appointments",
  summary: "สร้างการนัดหมาย",
  description: "สร้างการนัดหมาย",
  request: {
    body: {
      content: {
        "application/json": {
          schema: aiCreateAppointmentSchema,
          examples: {
            "application/json": {
              value: {
                date: "2026-01-01T10:00:00Z",
                description: "การนัดหมายแพทย์",
                status: "scheduled",
                userId: "user-id-123",
                expectedTimeSlot: "2026-01-01T10:00:00Z",
              },
            },
          },
        },
      },
    },
  },
  responses: {
    201: {
      description: "Appointment created",
      content: {
        "application/json": {
          schema: appointmentSchema,
        },
      },
    },
    400: {
      description: "Bad request",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const aiListAppointmentsRoute = createRoute({
  tags: ["AI Appointments"],
  method: "get",
  security: [
    {
      ApiKeyAuth: [],
    },
  ],
  path: "/appointments",
  summary: "รับรายการทั้งหมดของการนัดหมาย",
  description: "รับรายการทั้งหมดของการนัดหมาย",
  request: {
    query: z.object({
      page: z
        .string()
        .optional()
        .describe("เลขหน้า")
        .default("1")
        .openapi({ example: "1", description: "เลขหน้า" }),
      limit: z
        .string()
        .optional()
        .describe("จำนวนรายการ")
        .default("10")
        .openapi({ example: "10", description: "จำนวนรายการ" }),
    }),
  },
  responses: {
    200: {
      description: "Paginated list of AI appointments",
      content: {
        "application/json": {
          schema: paginatedAppointmentResultSchema,
          examples: {
            "application/json": {
              value: {
                data: [
                  {
                    id: "ai-appointment-uuid-1",
                    date: "2026-01-01T10:00:00Z",
                    userId: "user-id-123",
                    description: "AI created appointment",
                    status: "scheduled",
                  },
                ],
                pagination: {
                  page: 1,
                  limit: 10,
                  total: 1,
                  totalPages: 1,
                },
              },
            },
          },
        },
      },
    },
  },
});

export const prescreenPrefillSchema = z.object({
  diagnoses: z
    .array(
      z.object({
        disease_id: z.string(),
        disease_name: z.string().optional(),
        name_th: z.string().optional(),
      })
    )
    .openapi({ description: "รายการวินิจฉัยจากการคัดกรอง" }),
  departments: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        name_th: z.string().optional(),
      })
    )
    .optional()
    .openapi({ description: "แผนกที่แนะนำ" }),
  severity: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
      name_th: z.string().optional(),
      description: z.string().optional(),
    })
    .nullable()
    .optional()
    .openapi({ description: "ระดับความรุนแรง" }),
  primarySymptom: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "อาการหลัก (ภาษาไทย)" }),
  secondarySymptoms: z
    .array(z.string())
    .nullable()
    .optional()
    .openapi({ description: "อาการร่วม (ภาษาไทย)" }),
  reason: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "เหตุผลการสิ้นสุดการคัดกรอง" }),
  terminatedEarly: z
    .boolean()
    .optional()
    .openapi({ description: "สิ้นสุดการคัดกรองก่อนครบทุกขั้นตอน" }),
  history: z
    .array(
      z.object({
        question: z.string(),
        answer: z.any(),
        source: z.string(),
        qid: z.string().nullable(),
        question_type: z.string().nullable(),
      })
    )
    .optional()
    .openapi({ description: "ประวัติคำถาม-คำตอบจากการคัดกรอง" }),
  historySummary: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "สรุปผลการซักประวัติเบื้องต้นสำหรับแพทย์" }),
});

export const getPrescreenPrefillRoute = createRoute({
  tags: ["Appointments"],
  method: "get",
  path: "/appointments/prescreen-prefill",
  summary: "ดึงข้อมูลวินิจฉัยล่าสุดจากการคัดกรองเพื่อเติมแบบฟอร์มนัดหมาย",
  description:
    "ดึงข้อมูลวินิจฉัยล่าสุดจาก prescreen ที่มี diagnoses เพื่อใช้เติมแบบฟอร์มนัดหมายอัตโนมัติ",
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Prescreen prefill data",
      content: {
        "application/json": {
          schema: prescreenPrefillSchema,
        },
      },
    },
    404: {
      description: "No prescreen result with diagnoses found",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
  },
});

export const prescreenResultItemSchema = z.object({
  id: z.string().openapi({ description: "ไอดีของการสนทนา" }),
  chatroomId: z.string().openapi({ description: "ไอดีของห้องสนทนา" }),
  chatRoomTitle: z.string().openapi({ description: "ชื่อห้องสนทนา" }),
  diagnoses: z
    .array(
      z.object({
        disease_id: z.string(),
        disease_name: z.string().optional(),
        name_th: z.string().optional(),
      })
    )
    .openapi({ description: "รายการวินิจฉัย" }),
  departments: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        name_th: z.string().optional(),
      })
    )
    .optional()
    .openapi({ description: "แผนกที่แนะนำ" }),
  severity: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
      name_th: z.string().optional(),
      description: z.string().optional(),
    })
    .nullable()
    .optional()
    .openapi({ description: "ระดับความรุนแรง" }),
  advice: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "คำแนะนำในการดูแลตัวเอง" }),
  reason: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "เหตุผลการสิ้นสุดการคัดกรอง" }),
  terminatedEarly: z
    .boolean()
    .optional()
    .openapi({ description: "สิ้นสุดการคัดกรองก่อนครบทุกขั้นตอน" }),
  primarySymptom: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "อาการหลัก (ภาษาไทย)" }),
  secondarySymptoms: z
    .array(z.string())
    .nullable()
    .optional()
    .openapi({ description: "อาการร่วม (ภาษาไทย)" }),
  createdAt: z.string().openapi({ description: "วันที่สร้าง" }),
});

export const getPrescreenResultsRoute = createRoute({
  tags: ["Appointments"],
  method: "get",
  path: "/appointments/prescreen-results",
  summary: "ดึงรายการผลคัดกรองทั้งหมดจากประวัติการสนทนา",
  description:
    "ดึงรายการผลคัดกรองทั้งหมดจากประวัติการสนทนากับแชทบอท เรียงจากใหม่ไปเก่า",
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: "Prescreen results list",
      content: {
        "application/json": {
          schema: z.object({
            data: z.array(prescreenResultItemSchema),
          }),
        },
      },
    },
  },
});

export const hospitalSchema = z.object({
  id: z
    .string()
    .uuid()
    .openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของโรงพยาบาล",
    }),
  name: z
    .string()
    .openapi({ example: "Bangkok hospital", description: "ชื่อโรงพยาบาล" }),
  nameTh: z
    .string()
    .openapi({
      example: "โรงพยาบาลกรุงเทพฯ",
      description: "ชื่อโรงพยาบาลภาษาไทย",
    }),
  address: z
    .string()
    .openapi({ example: "เลขที่ 1/123", description: "ที่อยู่โรงพยาบาล" }),
  phone: z
    .string()
    .openapi({ example: "02-1234567", description: "เบอร์โทรศัพท์โรงพยาบาล" }),
  email: z
    .string()
    .openapi({ example: "test@test.com", description: "อีเมลโรงพยาบาล" }),
});

export const HospitalsSchema = z
  .array(hospitalSchema)
  .openapi({ description: "รายการโรงพยาบาล" });

export type ListHospitalsResponse = {
  data: z.infer<typeof HospitalsSchema>[];
};

export const getAllHospitalsRoute = createRoute({
  tags: ["Hospitals"],
  method: "get",
  path: "/appointments/hospitals",
  summary: "รับรายการทั้งหมดของโรงพยาบาล",
  description: "รับรายการทั้งหมดของโรงพยาบาล",
  security: [
    {
      BearerAuth: [],
    },
  ],
  responses: {
    200: {
      description: "Paginated list of hospitals",
      content: {
        "application/json": {
          schema: z.object({
            list: HospitalsSchema,
          }),
        },
      },
    },
  },
});
