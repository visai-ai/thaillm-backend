import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";

import {
  PaginatedUsersResponseSchema,
  PaginationQuerySchema,
} from "@/schemas/paginationSchemas";
import { ErrorSchema } from "../../schemas/errorSchemas";

export const UserSettingSchema = z
  .object({
    id: z.string().openapi({ example: "", description: "ไอดีของการตั้งค่า" }),
    userId: z.string().uuid().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของผู้ใช้งาน",
    }),
    enableEmailNotification: z
      .boolean()
      .openapi({ example: true, description: "สถานะการแจ้งเตือนอีเมล" }),
    updatedAt: z.string().openapi({
      example: "2023-01-01T00:00:00Z",
      description: "วันและเวลาที่อัปเดตข้อมูลล่าสุด",
    }),
  })
  .openapi("UserSetting", {
    description: "การตั้งค่าการแจ้งเตือนสำหรับผู้ใช้งาน",
    example: {
      id: "",
      userId: "123e4567-e89b-12d3-a456-426614174000",
      enableEmailNotification: true,
      updatedAt: "",
    },
  });

export const UpsertUserSettingSchema = z.object({
  enableEmailNotification: z
    .boolean()
    .optional()
    .openapi({ example: true, description: "สถานะการแจ้งเตือนอีเมล" }),
});

export const getUserSettingRoute = createRoute({
  tags: ["Users"],
  method: "get",
  security: [{ BearerAuth: [] }],
  path: "/users/setting",
  summary: "รับข้อมูลการตั้งค่าการแจ้งเตือนสำหรับผู้ใช้งาน",
  description: "รับข้อมูลการตั้งค่าการแจ้งเตือนสำหรับผู้ใช้งาน",
  request: {},
  responses: {
    200: {
      description: "User settings fetched successfully",
      content: {
        "application/json": {
          schema: UserSettingSchema,
        },
      },
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "User not found",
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

export const upsertUserSettingRoute = createRoute({
  tags: ["Users"],
  method: "put",
  security: [{ BearerAuth: [] }],
  path: "/users/setting",
  summary: "สร้างหรืออัปเดตข้อมูลการตั้งค่าการแจ้งเตือนสำหรับผู้ใช้งาน",
  description: "สร้างหรืออัปเดตข้อมูลการตั้งค่าการแจ้งเตือนสำหรับผู้ใช้งาน",
  request: {
    body: {
      content: {
        "application/json": {
          schema: UpsertUserSettingSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "User settings upserted successfully",
      content: {
        "application/json": {
          schema: UserSettingSchema,
        },
      },
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "User not found",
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

export const ListUsersQuerySchema = PaginationQuerySchema.extend({
  search: z.string().optional().openapi({
    description:
      "Search by email, first name, last name, or full name (first + last)",
    example: "john",
  }),
});

const personalInfoSchema = z
  .object({
    age: z.number().int().min(0).max(150).optional(),
    addressLine: z.string().optional(),
    street: z.string().optional(),
    subdistrict: z.string().optional(),
    district: z.string().optional(),
    province: z.string().optional(),
    postalCode: z.string().optional(),
    phone: z.string().optional(),
  })
  .optional()
  .nullable();

export const UserSchema = z
  .object({
    id: z.string().uuid().openapi({
      example: "123e4567-e89b-12d3-a456-426614174000",
      description: "ไอดีของผู้ใช้งาน",
    }),
    email: z.string().email().openapi({
      example: "user@example.com",
      description: "อีเมลของผู้ใช้งาน",
    }),
    firstName: z
      .string()
      .openapi({ example: "John", description: "ชื่อต้นของผู้ใช้งาน" }),
    lastName: z
      .string()
      .openapi({ example: "Doe", description: "นามสกุลของผู้ใช้งาน" }),
    roles: z
      .array(z.string())
      .openapi({ example: ["user"], description: "บทบาทของผู้ใช้งาน" }),
    isActive: z
      .boolean()
      .openapi({ example: true, description: "สถานะการใช้งาน" }),
    createdAt: z.string().nullable().openapi({
      example: "2026-01-01T00:00:00Z",
      description: "วันและเวลาที่สร้างผู้ใช้งาน",
    }),
    updatedAt: z.string().nullable().openapi({
      example: "2026-01-01T00:00:00Z",
      description: "วันและเวลาที่อัปเดตข้อมูลผู้ใช้งานล่าสุด",
    }),
    verifiedAt: z
      .string()
      .nullable()
      .openapi({ example: null, description: "วันและเวลาที่ยืนยันอีเมล" }),
    acceptTermOfUseAt: z.string().nullable().openapi({
      example: null,
      description: "วันและเวลาที่ยอมรับข้อตกลงการใช้งาน",
    }),
    dob: z
      .string()
      .nullable()
      .optional()
      .openapi({ example: "1990-01-01", description: "วันเกิด" }),
    gender: z
      .string()
      .nullable()
      .optional()
      .openapi({ example: "male", description: "เพศ" }),
    phone: z
      .string()
      .nullable()
      .optional()
      .openapi({ example: "+1234567890", description: "เบอร์โทรศัพท์" }),
    personalInfo: personalInfoSchema.openapi({ description: "ข้อมูลส่วนตัว" }),
    sirirajInfoSheetConsentAt: z
      .string()
      .nullable()
      .optional()
      .openapi({ description: "วันที่ยินยอมเอกสาร Participant Information Sheet" }),
    sirirajConsentAt: z
      .string()
      .nullable()
      .optional()
      .openapi({ description: "วันที่ยินยอม Siriraj" }),
    sirirajQuestionnaireSubmitted: z
      .boolean()
      .optional()
      .openapi({ description: "true ถ้าผู้ใช้ส่งแบบสอบถาม Siriraj แล้ว" }),
  })
  .openapi("User", {
    description: "ข้อมูลของผู้ใช้งานในระบบ",
    example: {
      id: "123e4567-e89b-12d3-a456-426614174000",
      email: "user@example.com",
      firstName: "John",
      lastName: "Doe",
      roles: ["user"],
      isActive: true,
      createdAt: "2024-01-01T00:00:00Z",
      updatedAt: "2024-01-01T00:00:00Z",
      verifiedAt: null,
      acceptTermOfUseAt: null,
      dob: "1990-01-01",
      gender: "male",
      phone: "+1234567890",
    },
  });

export const acceptTermsRoute = createRoute({
  method: "post",
  path: "/users/{id}/accept-terms",
  tags: ["Users"],
  summary: "ยอมรับข้อตกลงการใช้งาน",
  description: "ยอมรับข้อตกลงการใช้งาน",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          param: {
            name: "id",
            in: "path",
          },
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของผู้ใช้งาน",
        }),
    }),
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: UserSchema,
        },
      },
      description: "Terms accepted successfully",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "User not found",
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

export const deleteUserRoute = createRoute({
  tags: ["Users"],
  method: "delete",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/users/{id}",
  summary: "ลบผู้ใช้งาน",
  description: "ลบผู้ใช้งาน",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          param: {
            name: "id",
            in: "path",
          },
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของผู้ใช้งาน",
        }),
    }),
  },
  responses: {
    200: {
      description: "User deleted successfully",
      content: {
        "application/json": {
          schema: z.object({
            message: z.string().openapi({
              example: "User deleted successfully",
              description: "ข้อความแสดงผลเมื่อลบผู้ใช้งานสำเร็จ",
            }),
          }),
        },
      },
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
      description: "Forbidden - insufficient permissions",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Not found - resource does not exist",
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

export const updateUserSchema = z.object({
  firstName: z
    .string()
    .optional()
    .openapi({ example: "John", description: "ชื่อต้นของผู้ใช้งาน" }),
  lastName: z
    .string()
    .optional()
    .openapi({ example: "Doe", description: "นามสกุลของผู้ใช้งาน" }),
  dob: z
    .string()
    .nullable()
    .optional()
    .openapi({ example: "1990-01-01", description: "วันเกิด" }),
  gender: z
    .string()
    .nullable()
    .optional()
    .openapi({ example: "male", description: "เพศ" }),
  phone: z
    .string()
    .nullable()
    .optional()
    .openapi({ example: "+1234567890", description: "เบอร์โทรศัพท์" }),
  personalInfo: personalInfoSchema.openapi({
    description: "ข้อมูลส่วนตัว (อายุ, ที่อยู่, โทร)",
  }),
  sirirajInfoSheetConsentAt: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "วันที่ยินยอมเอกสาร Participant Information Sheet" }),
  sirirajConsentAt: z
    .string()
    .nullable()
    .optional()
    .openapi({ description: "วันที่ยินยอม (Siriraj)" }),
  sirirajQuestionnaireAnswers: z
    .record(z.any())
    .nullable()
    .optional()
    .openapi({ description: "คำตอบแบบสอบถาม Siriraj" }),
});

export const updateUserRoute = createRoute({
  tags: ["Users"],
  method: "put",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/users/{id}",
  summary: "อัปเดตข้อมูลผู้ใช้งาน",
  description: "อัปเดตข้อมูลผู้ใช้งาน",
  request: {
    params: z.object({
      id: z
        .string()
        .uuid()
        .openapi({
          param: {
            name: "id",
            in: "path",
          },
          example: "123e4567-e89b-12d3-a456-426614174000",
          description: "ไอดีของผู้ใช้งาน",
        }),
    }),
    body: {
      content: {
        "application/json": {
          schema: updateUserSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "User updated successfully",
      content: {
        "application/json": {
          schema: UserSchema,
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
      description: "Unauthorized - authentication required",
    },
    403: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Forbidden - insufficient permissions",
    },
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Not found - resource does not exist",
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

export const listUsersRoute = createRoute({
  tags: ["Users"],
  method: "get",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/users",
  summary: "รับรายการผู้ใช้งาน (เฉพาะแอดมินเท่านั้น)",
  description: "รับรายการผู้ใช้งาน (เฉพาะแอดมินเท่านั้น)",
  request: {
    query: ListUsersQuerySchema,
  },
  responses: {
    200: {
      description: "Users fetched successfully",
      content: {
        "application/json": {
          schema: PaginatedUsersResponseSchema,
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - invalid pagination params",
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
  },
});

export const setUserActiveSchema = z.object({
  isActive: z
    .boolean()
    .openapi({ example: true, description: "สถานะการใช้งาน" }),
});

export const setUserRolesSchema = z.object({
  roles: z
    .array(z.string())
    .min(1, "ต้องมีบทบาทอย่างน้อย 1 รายการ")
    .openapi({ example: ["user"], description: "บทบาทของผู้ใช้งาน" }),
});

export const setUserActiveRoute = createRoute({
  tags: ["Users"],
  method: "post",
  security: [
    {
      BearerAuth: [],
    },
  ],
  path: "/users/{id}/set-active",
  summary: "ตั้งค่าสถานะของผู้ใช้งาน (เฉพาะแอดมินเท่านั้น)",
  description: "ตั้งค่าสถานะของผู้ใช้งาน (เฉพาะแอดมินเท่านั้น)",
  request: {
    params: z.object({
      id: z.string().uuid().openapi({
        example: "123e4567-e89b-12d3-a456-426614174000",
        description: "ไอดีของผู้ใช้งาน",
      }),
    }),
    body: {
      content: {
        "application/json": {
          schema: setUserActiveSchema,
        },
      },
    },
  },
  responses: {
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    200: {
      description: "User status updated successfully",
      content: {
        "application/json": {
          schema: UserSchema,
        },
      },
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
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "User not found",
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

export const setUserRolesRoute = createRoute({
  tags: ["Users"],
  method: "post",
  security: [{ BearerAuth: [] }],
  path: "/users/{id}/set-roles",
  summary: "ตั้งค่าบทบาทของผู้ใช้งาน (เฉพาะแอดมินเท่านั้น)",
  description: "ตั้งค่าบทบาทของผู้ใช้งาน (เฉพาะแอดมินเท่านั้น)",
  request: {
    params: z.object({
      id: z.string().uuid().openapi({
        example: "123e4567-e89b-12d3-a456-426614174000",
        description: "ไอดีของผู้ใช้งาน",
      }),
    }),
    body: {
      content: {
        "application/json": {
          schema: setUserRolesSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: "User roles updated successfully",
      content: {
        "application/json": {
          schema: UserSchema,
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
    404: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "User not found",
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
