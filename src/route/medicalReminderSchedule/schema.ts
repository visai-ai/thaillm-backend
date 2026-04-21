import { ErrorSchema } from "@/schemas/errorSchemas";
import { createRoute } from "@hono/zod-openapi";
import { desc } from "drizzle-orm";
import { z } from "zod";

export const medicalReminderScheduleEntitySchema = z.object({
  id: z.string().uuid("Invalid ID format").openapi({ example: "123e4567-e89b-12d3-a456-4266141740", description: "ไอดีของการแจ้งเตือนทางการแพทย์" }),
  description: z.string().optional().openapi({ example: "example", description: "รายละเอียด" }),
  userId: z.string().uuid("Invalid user ID format").openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของผู้ใช้" }),
  status: z.string().min(1, "Status is required").openapi({ example: "active", description: "สถานะการแจ้งเตือน" }),
});

export const upcomingMedicalReminderScheduleTimeSchema = z.object({
  instanceId: z.string().uuid("Invalid instance ID format").openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของอินสแตนซ์การแจ้งเตือน" }),
  scheduleId: z.string().uuid("Invalid schedule ID format").openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของการแจ้งเตือนทางการแพทย์" }),
  scheduleTimeId: z.string().uuid("Invalid schedule time ID format").openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของเวลาการแจ้งเตือนทางการแพทย์" }),
  medicalName: z.string().min(1, "Medical name is required").openapi({ example: "example", description: "ชื่อ" }),
  dose: z.number().min(1, "Dose must be greater than 0").openapi({ example: 1, description: "จำนวนโดส" }),
  doseUnit: z.string().min(1, "Dose unit is required").openapi({ example: "mg", description: "หน่วยของโดส" }),
  mealPeriod: z.enum(["breakfast", "lunch", "dinner", "bedtime"]).openapi({ example: "breakfast", description: "ช่วงเวลาอาหาร" }),
  mealTiming: z.enum(["before_meal", "after_meal", "with_meal"]).openapi({ example: "before_meal", description: "เวลาอาหาร" }),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)")
    .openapi({ example: "2023-01-01", description: "วันที่" }),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format (HH:MM)")
    .openapi({ example: "08:30", description: "เวลา" }),
  scheduleTimeStatus: z.string().openapi({ example: "upcoming", description: "สถานะการแจ้งเตือน" }),
});

export type UpComingMedicalReminderScheduleTime = z.infer<
  typeof upcomingMedicalReminderScheduleTimeSchema
>;

export type MedicalReminderScheduleEntity = z.infer<
  typeof medicalReminderScheduleEntitySchema
>;

export const upComingMedicalReminderScheduleTimeResponseSchema = z.object({
  list: z.array(upcomingMedicalReminderScheduleTimeSchema).openapi({ description: "รายการการแจ้งเตือนทางการแพทย์" }),
});

export const getHistoryMedicalReminderScheduleTimeSchema = z.object({
  id: z.string().uuid("Invalid ID format").openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของการแจ้งเตือนทางการแพทย์" }),
  medicalName: z.string().openapi({ example: "example", description: "ชื่อ" }),
  scheduleTimeStatus: z.string().openapi({ example: "upcoming", description: "สถานะการแจ้งเตือน" }),
  mealPeriod: z.string().openapi({ example: "breakfast", description: "ช่วงเวลาอาหาร" }),
  mealTiming: z.string().openapi({ example: "before_meal", description: "เวลาอาหาร" }),
  scheduleTimeId: z.string().uuid("Invalid schedule time ID format").openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของเวลาการแจ้งเตือนทางการแพทย์" }),
  updatedAt: z.string().openapi({ example: "2023-01-01T10:00:00Z", description: "วันและเวลาที่อัปเดตล่าสุด" }),
});
export const getHistoryMedicalReminderScheduleTimePaginationSchema = z.object({
  list: z.array(getHistoryMedicalReminderScheduleTimeSchema).openapi({ description: "รายการการแจ้งเตือนทางการแพทย์" }),
  pagination: z.object({
    page: z.number().min(1).default(1).openapi({ example: 1, description: "เลขหน้า" }),
    totalItems: z.number().min(0).default(0).openapi({ example: 1, description: "จำนวนรายการทั้งหมด" }),
    totalPages: z.number().min(0).default(0).openapi({ example: 1, description: "จำนวนหน้าทั้งหมด" }),
  }).openapi({ description: "การแบ่งหน้า" }),
});

export type GetHistoryMedicalReminderScheduleTimePagination = z.infer<
  typeof getHistoryMedicalReminderScheduleTimePaginationSchema
>;
export type UpComingMedicalReminderScheduleTimeResponse = z.infer<
  typeof upComingMedicalReminderScheduleTimeResponseSchema
>;

const MedicalReminderRepeatTypeSchema = z.enum([
  "does_not_repeat",
  "daily",
  "weekly",
  "monthly",
]);
const DayOfWeekSchema = z.enum([
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
]);
const DayOfMonthSchema = z.number().int().min(1).max(31);

export const medicalReminderScheduleTimesObject = z.object({
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format (HH:MM)")
    .openapi({
      example: "08:30",
      description: "เวลาที่แจ้งเตือนทางการแพทย์",
    }),
  mealTiming: z.enum(["before_meal", "after_meal", "with_meal"]).openapi({
    example: "before_meal",
    description: "เวลาอาหาร",
  }),
  mealPeriod: z.enum(["breakfast", "lunch", "dinner", "bedtime"]).openapi({
    example: "breakfast",
    description: "ช่วงเวลาอาหาร",
  }),
});
const MedicineConsumeSuggestion = z.object({
  key: z.string().openapi({ example: "key", description: "ชื่อยาที่แนะนำ" }),
  label: z.string().openapi({ example: "label", description: "ชื่อยาที่แนะนำ" }),
  hasInput: z.boolean().optional().openapi({ example: false, description: "สถานะการใช้อินพุต" }),
  inputValue: z.string().optional().openapi({ example: "input", description: "ค่าอินพุต" }),
  inputKey: z.string().optional().openapi({ example: "input", description: "ค่าอินพุต" }),
  unit: z.string().optional().openapi({ example: "mg", description: "หน่วยของยาที่แนะนำ" }),
});

export const CreateMedicalReminderRequestSchema = z.object({
  userId: z.string().uuid("Invalid user ID format").optional().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของผู้ใช้" }),
  medicalName: z.string().min(1, "Medical name is required").openapi({ example: "example", description: "ชื่อ" }),
  status: z.string().min(1, "Status is required").openapi({ example: "active", description: "สถานะการแจ้งเตือน" }),
  timezone: z.string().optional().openapi({ example: "Asia/Bangkok", description: "เขตเวลา" }),
  repeatType: MedicalReminderRepeatTypeSchema.optional().openapi({ example: "daily", description: "ประเภทการซ้ำ" }),
  dose: z.number().min(1).openapi({ example: 1, description: "จำนวนโดส" }),
  startDate: z.string().date().openapi({ example: "2023-01-01", description: "วันที่เริ่มต้น" }),
  endDate: z.string().date().openapi({ example: "2023-01-01", description: "วันที่สิ้นสุด" }),
  dayOfWeeks: z.array(DayOfWeekSchema).default([]).openapi({ example: ["monday", "tuesday"], description: "วันในสัปดาห์" }),
  dateOfMonths: z.array(DayOfMonthSchema).default([]).openapi({ example: [1, 2], description: "วันที่ในเดือน" }),
  doseUnit: z.string().min(1, "Dose unit is required").openapi({ example: "mg", description: "หน่วยของโดส" }),
  medicalReminderScheduleTimes: z
    .array(medicalReminderScheduleTimesObject)
    .openapi({
      example: [
        {
          reminderTime: "08:00",
          mealTiming: "before_meal",
          mealPeriod: "breakfast",
        },
        {
          reminderTime: "12:00",
          mealTiming: "after_meal",
          mealPeriod: "lunch",
        },
        {
          reminderTime: "18:00",
          mealTiming: "with_meal",
          mealPeriod: "dinner",
        },
      ],
      description: "รายการเวลาการแจ้งเตือนทางการแพทย์",
    })
    .default([]),
  recommendation: z.array(MedicineConsumeSuggestion).optional().default([]).openapi({
    example: [
      {
        key: "key",
        label: "label",
        hasInput: false,
        inputValue: "input",
        inputKey: "input",
        unit: "mg",
      },
    ],
    description: "รายการยาที่แนะนำ",
  }),
});
// extend CreateMedicalReminderRequestSchema with id
export const UpdateMedicalReminderRequestSchema =
  CreateMedicalReminderRequestSchema;

export const PaginatedMedicalRemindersSchema = z.object({
  data: z.array(medicalReminderScheduleEntitySchema).openapi({ description: "รายการการแจ้งเตือนทางการแพทย์" }),
  total: z.number().openapi({ example: 1, description: "จำนวนรายการทั้งหมด" }),
  page: z.number().openapi({ example: 1, description: "เลขหน้า" }),
  limit: z.number().openapi({ example: 20, description: "จำนวนรายการ" })
});

export type PaginatedMedicalReminders = z.infer<
  typeof PaginatedMedicalRemindersSchema
>;

export type CreateMedicalReminderRequest = z.infer<
  typeof CreateMedicalReminderRequestSchema
>;
export type UpdateMedicalReminderRequest = z.infer<
  typeof UpdateMedicalReminderRequestSchema
>;
export const MealTimingSchema = z.enum([
  "before_meal",
  "after_meal",
  "with_meal",
]);
export const MealPeriodSchema = z.enum([
  "breakfast",
  "lunch",
  "dinner",
  "bedtime",
]);
export const MedicalReminderScheduleAndTimesSchema = z.object({
  id: z.string().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของการแจ้งเตือนทางการแพทย์" }),
  userId: z.string().nullable().optional().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของผู้ใช้" }),
  medicalName: z.string().openapi({ example: "example", description: "ชื่อ" }),
  createdAt: z.string().optional().openapi({ example: "2023-01-01T10:00:00Z", description: "วันและเวลาที่สร้าง" }),
  updatedAt: z.string().optional().openapi({ example: "2023-01-01T10:00:00Z", description: "วันและเวลาที่อัปเดตล่าสุด" }),
  deletedAt: z.string().nullable().optional().openapi({ example: "2023-01-01T10:00:00Z", description: "วันและเวลาที่ลบ" }),
  repeatType: z.string().openapi({ example: "does_not_repeat", description: "ประเภทการซ้ำ" }),
  dose: z.number().openapi({ example: 1, description: "จำนวนโดส" }),
  startDate: z.string().optional().openapi({ example: "2023-01-01", description: "วันที่เริ่มต้น" }), // format: YYYY-MM-DD
  endDate: z.string().optional().openapi({ example: "2023-01-01", description: "วันที่สิ้นสุด" }), // format: YYYY-MM-DD
  status: z.string().openapi({ example: "active", description: "สถานะการแจ้งเตือน" }),
  dayOfWeeks: z.array(DayOfWeekSchema).optional().openapi({ example: ["monday", "tuesday"], description: "วันในสัปดาห์" }),
  dateOfMonths: z.array(DayOfMonthSchema).openapi({ example: [1, 2], description: "วันที่ในเดือน" }),
  doseUnit: z.string().openapi({ example: "mg", description: "หน่วยของโดส" }),
  mealTiming: z.string().openapi({ example: "before_meal", description: "เวลาอาหาร" }),
  recommendation: z
    .array(
      z.object({
        key: z.string(),
        label: z.string(),
        hasInput: z.boolean().optional(),
        inputValue: z.string().optional(),
        inputKey: z.string().optional(),
        unit: z.string().optional(),
      })
    )
    .openapi({
      example: [{
        key: "key",
        label: "label",
        hasInput: false,
        inputValue: "input",
        inputKey: "input",
        unit: "mg",
      }],
      description: "รายการยาที่แนะนำ",
    })
    .optional()
    .default([]),
  medicalReminderScheduleTimes: z.array(
    z.object({
      id: z.string().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของการแจ้งเตือนทางการแพทย์" }),
      mealPeriod: z.string().openapi({ example: "breakfast", description: "ช่วงเวลาอาหาร" }),
      reminderTime: z.string().openapi({ example: "08:00", description: "เวลาที่แจ้งเตือนทางการแพทย์" }) // format: HH:MM
    })
      .openapi({
        description: "รายการเวลาการแจ้งเตือนทางการแพทย์",
      })
  )
    .default([])
});

export type MedicalReminderScheduleAndTimes = z.infer<
  typeof MedicalReminderScheduleAndTimesSchema
>;

export const getAllMedicalRemindersRouteResponseSchema = z.object({
  list: z.array(MedicalReminderScheduleAndTimesSchema).openapi({ description: "รายการการแจ้งเตือนทางการแพทย์" }),
});
export type GetAllMedicalRemindersResponse = z.infer<
  typeof getAllMedicalRemindersRouteResponseSchema
>;

export const getMedicalReminderByIdRouteResponseSchema = z.object({
  item: MedicalReminderScheduleAndTimesSchema,
}).openapi({ description: "รายการตาม ID ของการแจ้งเตือนทางการแพทย์" });

export type GetMedicalReminderByIdResponse = z.infer<
  typeof getMedicalReminderByIdRouteResponseSchema
>;

export const makeResponsetMedicalReminderRequestSchema = z.object({
  responseType: z.enum(["accepted", "skipped", "postponed"]).openapi({
    example: "accepted",
    description: "ประเภทการตอบกลับสำหรับการแจ้งเตือนทางการแพทย์",
  }),
  instanceId: z.string().uuid().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของอินสแตนซ์การแจ้งเตือน"
  }),
  scheduleId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-426614174000",
    description: "ไอดีของการแจ้งเตือนทางการแพทย์ (deprecated, use instanceId)"
  }),
  scheduleTimeId: z.string().uuid().optional().openapi({
    example: "123e4567-e89b-12d3-a456-42661417",
    description: "ไอดีของเวลาการแจ้งเตือนทางการแพทย์ (deprecated, use instanceId)"
  }),
  postponeUntil: z.string().optional().openapi({
    description: "เวลาที่ต้องการเลื่อนการแจ้งเตือนทางการแพทย์"
  }),
});

export const acceptMedicalReminderResponseSchema = z.object({
  id: z.string().uuid().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของอินสแตนซ์" }),
  instanceId: z.string().uuid().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของอินสแตนซ์" }),
  scheduleId: z.string().uuid().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของการแจ้งเตือนทางการแพทย์" }),
  scheduleTimeId: z.string().uuid().openapi({ example: "123e4567-e89b-12d3-a456-426614174000", description: "ไอดีของเวลาการแจ้งเตือนทางการแพทย์" }),
  respondedAt: z.string().optional().openapi({ example: "2023-01-01T10:00:00Z", description: "วันและเวลาที่ตอบกลับ" }),
  response: z.string().openapi({ example: "accepted", description: "ประเภทการตอบกลับสำหรับการแจ้งเตือนทางการแพทย์" }),
  reminderTime: z.string().optional().openapi({ example: "10:00:00", description: "เวลาที่แจ้งเตือน" }),
});

export type MakeResponseMedicalReminderResponse = z.infer<
  typeof acceptMedicalReminderResponseSchema
>;

export const makeResponseMedicalReminderRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  method: "post",
  tags: ["Medical Reminders Response"],
  path: "/medical-reminders/response",
  summary: "สร้างการตอบกลับสำหรับการแจ้งเตือนทางการแพทย์",
  description: "สร้างการตอบกลับสำหรับการแจ้งเตือนทางการแพทย์",
  request: {
    body: {
      content: {
        "application/json": {
          schema: makeResponsetMedicalReminderRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Make response for medical reminder",
      content: {
        "application/json": {
          schema: acceptMedicalReminderResponseSchema,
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

// Route definitions
export const getAllMedicalRemindersRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  method: "get",
  path: "/medical-reminders/schedules",
  summary: "รับรายการทั้งหมดของการแจ้งเตือนทางการแพทย์",
  description: "รับรายการทั้งหมดของการแจ้งเตือนทางการแพทย์",
  tags: ["Medical Reminders"],
  responses: {
    200: {
      description: "List of medical reminders",
      content: {
        "application/json": {
          schema: getAllMedicalRemindersRouteResponseSchema,
        },
      },
    },
    404: {
      description: "Not found",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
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

export const getMedicalReminderByIdRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  request: {
    params: z.object({ id: z.string().uuid() }),
  },
  method: "get",
  path: "/medical-reminders/schedules/{id}",
  summary: "รับรายการตาม ID ของการแจ้งเตือนทางการแพทย์",
  description: "รับรายการตาม ID ของการแจ้งเตือนทางการแพทย์",
  tags: ["Medical Reminders"],
  responses: {
    200: {
      description: "Medical reminder info",
      content: {
        "application/json": {
          schema: getMedicalReminderByIdRouteResponseSchema,
        },
      },
    },
    404: {
      description: "Not found",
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

const CreateMedicalReminderScheduleDataSchema =
  CreateMedicalReminderRequestSchema.partial().omit({ userId: true });
const UpdateMedicalReminderScheduleDataSchema =
  UpdateMedicalReminderRequestSchema.partial().omit({ userId: true });

export const createMedicalReminderRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  method: "post",
  path: "/medical-reminders/schedules",
  summary: "สร้างการแจ้งเตือนทางการแพทย์",
  description: "สร้างการแจ้งเตือนทางการแพทย์",
  tags: ["Medical Reminders"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: CreateMedicalReminderScheduleDataSchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Created",
      content: {
        "application/json": {
          schema: medicalReminderScheduleEntitySchema,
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

export const updateMedicalReminderRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  method: "put",
  path: "/medical-reminders/schedules/{id}",
  summary: "อัปเดตการแจ้งเตือนทางการแพทย์",
  description: "อัปเดตการแจ้งเตือนทางการแพทย์",
  tags: ["Medical Reminders"],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        "application/json": {
          schema: UpdateMedicalReminderScheduleDataSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "Updated",
      content: {
        "application/json": {
          schema: medicalReminderScheduleEntitySchema,
        },
      },
    },
    404: {
      description: "Not found",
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

export const getHistoryMedicalReminderRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  method: "get",
  path: "/medical-reminders/schedules/history",
  summary: "รับรายการประวัติการแจ้งเตือนทางการแพทย์",
  description: "รับรายการประวัติการแจ้งเตือนทางการแพทย์",
  tags: ["Medical Reminders"],
  query: {
    page: z.string().optional().default("1").openapi({ example: "1", description: "เลขหน้า" }),
    // limit max is 50
    limit: z.string().max(50).optional().default("10").openapi({ example: "10", description: "จำนวนรายการ" }),
    sortBy: z.enum(["updatedAt"]).optional().default("updatedAt").openapi({ example: "updatedAt", description: "การเรียงลำดับ" }),
    sortOrder: z.enum(["asc", "desc"]).optional().default("desc").openapi({ example: "desc", description: "การเรียงลำดับ" }),
  },
  responses: {
    200: {
      description: "List of historical medical reminders",
      content: {
        "application/json": {
          schema: getHistoryMedicalReminderScheduleTimePaginationSchema,
        },
      },
    },
    404: {
      description: "Not found",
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

export const upCommingMedicalReminderRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  method: "get",
  path: "/medical-reminders/schedules/upcoming",
  summary: "รับรายการตาม ID ของการแจ้งเตือนทางการแพทย์",
  description: "รับรายการตาม ID ของการแจ้งเตือนทางการแพทย์",
  tags: ["Medical Reminders"],
  responses: {
    200: {
      description: "List of upcoming medical reminders",
      content: {
        "application/json": {
          schema: upComingMedicalReminderScheduleTimeResponseSchema,
        },
      },
    },
    404: {
      description: "Not found",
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

export const deleteMedicalReminderRoute = createRoute({
  security: [
    {
      BearerAuth: [],
    },
  ],
  method: "delete",
  path: "/medical-reminders/schedules/{id}",
  summary: "ลบการแจ้งเตือนทางการแพทย์",
  description: "ลบการแจ้งเตือนทางการแพทย์",
  tags: ["Medical Reminders"],
  request: {
    params: z.object({ id: z.string().uuid() }),
  },
  responses: {
    200: {
      description: "Deleted",
      content: {
        "application/json": {
          schema: z.object({ message: z.string().openapi({ example: "Deleted", description: "ข้อความแสดงผล" }) }),
        },
      },
    },
    404: {
      description: "Not found",
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
    },
    403: {
      description: "Forbidden",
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
