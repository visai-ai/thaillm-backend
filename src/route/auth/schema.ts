import { expiresIn } from "@/lib/auth";
import { ErrorSchema } from "@/schemas/errorSchemas";
import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";

export const SendVerificationEmailRequestSchema = z.object({
  email: z
    .string()
    .email()
    .openapi({
      example: "user@example.com",
      description: "อีเมลสำหรับส่งอีเมลยืนยันตัวตน",
    }),
});

export const SendVerificationEmailResponseSchema = z.object({
  message: z
    .string()
    .openapi({
      example: "Send verification email sent successfully",
      description: "ข้อความแสดงผลเมื่อส่งอีเมลยืนยันตัวตนสำเร็จ",
    }),
});

export const VerifyEmailRequestSchema = z.object({
  token: z
    .string()
    .openapi({
      example: "verification_token_here",
      description: "โทเคนสำหรับยืนยันอีเมล",
    }),
});

export const VerifyEmailResponseSchema = z.object({
  message: z
    .string()
    .openapi({
      example: "Email verified successfully",
      description: "ข้อความแสดงผลเมื่อยืนยันอีเมลสำเร็จ",
    }),
});

export const LoginRequestSchema = z.object({
  email: z
    .string()
    .email()
    .openapi({
      example: "user@example.com",
      description: "อีเมลสำหรับเข้าสู่ระบบ",
    }),
  password: z
    .string()
    .min(1)
    .openapi({
      example: "password123",
      description: "รหัสผ่านสำหรับเข้าสู่ระบบ",
    }),
});

export const LoginResponseSchema = z.object({
  token: z
    .string()
    .openapi({
      example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      description: "โทเคนการเข้าถึง",
    }),
  refreshToken: z
    .string()
    .openapi({ example: "refresh_token_here", description: "โทเคนรีเฟรช" }),
  user: z
    .object({
      id: z
        .string()
        .openapi({ example: "user-123", description: "ไอดีของผู้ใช้งาน" }),
      email: z
        .string()
        .email()
        .openapi({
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
      emailVerified: z
        .boolean()
        .openapi({ example: true, description: "สถานะการยืนยันอีเมล" }),
    })
    .openapi({ description: "ข้อมูลของผู้ใช้งาน" }),
  expiresIn: z
    .number()
    .openapi({ example: expiresIn, description: "โทเคนหมดอายุในอีกกี่วินาที" }),
});

export const RefreshTokenRequestSchema = z.object({
  refreshToken: z
    .string()
    .openapi({ example: "refresh_token_here", description: "โทเคนรีเฟรช" }),
});

export const TokenValidationResponseSchema = z.object({
  valid: z.boolean().openapi({ example: true }),
  claims: z
    .object({
      sub: z.string().openapi({ example: "user-123" }),
      email: z.string().email().openapi({ example: "user@example.com" }),
      firstName: z.string().openapi({ example: "John" }),
      lastName: z.string().openapi({ example: "Doe" }),
      roles: z.array(z.string()).openapi({ example: ["user"] }),
      iat: z.number().openapi({ example: 1640995200 }),
      exp: z.number().openapi({ example: 1640998800 }),
      iss: z.string().openapi({ example: "bdi-backend" }),
      aud: z.string().openapi({ example: "bdi-frontend" }),
    })
    .optional(),
});

const userProfilePersonalInfoSchema = z
  .object({
    age: z.number().optional(),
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

export const UserProfileSchema = z.object({
  id: z
    .string()
    .openapi({ example: "user-123", description: "ไอดีของผู้ใช้งาน" }),
  email: z
    .string()
    .email()
    .openapi({ example: "user@example.com", description: "อีเมลของผู้ใช้งาน" }),
  firstName: z
    .string()
    .openapi({ example: "John", description: "ชื่อต้นของผู้ใช้งาน" }),
  lastName: z
    .string()
    .openapi({ example: "Doe", description: "นามสกุลของผู้ใช้งาน" }),
  roles: z
    .array(z.string())
    .openapi({ example: ["user"], description: "บทบาทของผู้ใช้งาน" }),
  emailVerified: z
    .boolean()
    .openapi({ example: true, description: "สถานะการยืนยันอีเมล" }),
  personalInfo: userProfilePersonalInfoSchema.openapi({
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
    .openapi({ description: "วันที่ยินยอม Siriraj" }),
  sirirajQuestionnaireSubmitted: z
    .boolean()
    .optional()
    .openapi({ description: "true ถ้าผู้ใช้ส่งแบบสอบถาม Siriraj แล้ว" }),
});

export const LogoutResponseSchema = z.object({
  message: z
    .string()
    .openapi({
      example: "Logged out successfully",
      description: "ข้อความแสดงผลเมื่อออกจากระบบสำเร็จ",
    }),
});

export const RegisterRequestSchema = z.object({
  email: z
    .string()
    .email()
    .openapi({
      example: "user@example.com",
      description: "อีเมลสำหรับลงทะเบียน",
    }),
  password: z
    .string()
    .min(8)
    .openapi({
      example: "password123",
      description: "รหัสผ่านสำหรับลงทะเบียน",
    }),
});

export const RegisterResponseSchema = z.object({
  id: z
    .string()
    .openapi({ example: "user-123", description: "ไอดีของผู้ใช้งาน" }),
  email: z
    .string()
    .email()
    .openapi({ example: "user@example.com", description: "อีเมลของผู้ใช้งาน" }),
  firstName: z
    .string()
    .openapi({ example: "John", description: "ชื่อต้นของผู้ใช้งาน" }),
  lastName: z
    .string()
    .openapi({ example: "Doe", description: "นามสกุลของผู้ใช้งาน" }),
  roles: z
    .array(z.string())
    .openapi({ example: ["user"], description: "บทบาทของผู้ใช้งาน" }),
  createdAt: z
    .string()
    .nullable()
    .openapi({
      example: "2023-01-01T00:00:00Z",
      description: "วันและเวลาที่สร้างผู้ใช้งาน",
    }),
  updatedAt: z
    .string()
    .nullable()
    .openapi({
      example: "2023-01-01T00:00:00Z",
      description: "วันและเวลาที่อัปเดตข้อมูลผู้ใช้งานล่าสุด",
    }),
  verifiedAt: z
    .string()
    .nullable()
    .openapi({ example: null, description: "วันและเวลาที่ยืนยันอีเมล" }),
  acceptTermOfUseAt: z
    .string()
    .nullable()
    .openapi({
      example: null,
      description: "วันและเวลาที่ยอมรับข้อตกลงการใช้งาน",
    }),
});

export type RegisterResponseSchemaType = z.infer<typeof RegisterResponseSchema>;
export type UserProfileSchemaType = z.infer<typeof UserProfileSchema>;

export const sendVerificationEmailRoute = createRoute({
  method: "post",
  path: "/auth/send-verification-email",
  tags: ["Authentication"],
  summary: "ส่งอีเมลยืนยันตัวตนให้ผู้ใช้งาน",
  description: "ส่งอีเมลยืนยันตัวตนให้ผู้ใช้งาน",
  request: {
    body: {
      content: {
        "application/json": {
          schema: SendVerificationEmailRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: SendVerificationEmailResponseSchema,
        },
      },
      description: "Verification email sent",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - missing email",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - user not found",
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

export const verifyEmailRoute = createRoute({
  method: "get",
  path: "/verify-email",
  tags: ["Authentication"],
  summary: "ยืนยันอีเมลของผู้ใช้งานด้วยโทเคน",
  description: "ยืนยันอีเมลของผู้ใช้งานด้วยโทเคน",
  request: {
    query: VerifyEmailRequestSchema,
  },
  responses: {
    302: {
      description: "Redirect to callback URL after verification",
      headers: {
        Location: {
          description: "Redirect URL after email verification",
        },
      },
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - missing or invalid token",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - invalid or expired token",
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

export const loginRoute = createRoute({
  method: "post",
  path: "/auth/login",
  summary: "ยืนยันตัวตนของผู้ใช้งานด้วยอีเมลและรหัสผ่าน",
  description: "ยืนยันตัวตนของผู้ใช้งานด้วยอีเมลและรหัสผ่าน",
  tags: ["Authentication"],
  request: {
    body: {
      content: {
        "application/json": {
          schema: LoginRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: LoginResponseSchema,
        },
      },
      description: "Login successful",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Invalid credentials",
    },
    409: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Conflict - validation error",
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

export const refreshTokenRoute = createRoute({
  method: "post",
  path: "/auth/refresh",
  tags: ["Authentication"],
  summary: "รับโทเคนการเข้าถึงด้วยโทเคนรีเฟรช",
  description: "รับโทเคนการเข้าถึงด้วยโทเคนรีเฟรช",
  request: {
    body: {
      content: {
        "application/json": {
          schema: RefreshTokenRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: LoginResponseSchema,
        },
      },
      description: "Token refreshed successfully",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - missing refresh token",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - invalid refresh token",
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

export const logoutRoute = createRoute({
  method: "post",
  path: "/auth/logout",
  tags: ["Authentication"],
  summary: "ลงชื่อผู้ใช้งานออกจากระบบ",
  description: "ลงชื่อผู้ใช้งานออกจากระบบและลบโทเคนการเข้าถึง",
  responses: {
    200: {
      content: {
        "application/json": {
          schema: LogoutResponseSchema,
        },
      },
      description: "Logout successful",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - missing token",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - missing or invalid token",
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

export const getMeRoute = createRoute({
  method: "get",
  path: "/auth/me",
  tags: ["Authentication"],
  summary: "รับข้อมูลโปรไฟล์ผู้ใช้งาน",
  description: "รับข้อมูลโปรไฟล์ผู้ใช้งานด้วยโทเคนเซสชัน",
  security: [
    {
      BearerAuth: [],
    },
  ],
  responses: {
    200: {
      content: {
        "application/json": {
          schema: UserProfileSchema,
        },
      },
      description: "Profile retrieved successfully",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - missing or invalid token",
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

export const registerRoute = createRoute({
  method: "post",
  path: "/auth/register",
  request: {
    body: {
      content: {
        "application/json": {
          schema: RegisterRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: RegisterResponseSchema,
        },
      },
      description: "User registered successfully",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - validation errors",
    },
    409: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Conflict - user already exists",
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
  tags: ["Authentication"],
  summary: "สร้างบัญชีผู้ใช้งานด้วยอีเมลและรหัสผ่าน",
  description: "สร้างบัญชีผู้ใช้งานด้วยอีเมลและรหัสผ่าน",
});

export const ForgetPasswordRequestSchema = z.object({
  email: z
    .string()
    .email()
    .openapi({
      example: "user@example.com",
      description: "อีเมลสำหรับส่งอีเมลรีเซ็ตรหัสผ่าน",
    }),
});

export const ForgetPasswordResponseSchema = z.object({
  message: z
    .string()
    .openapi({
      example: "Password reset email sent successfully",
      description: "ข้อความแสดงผลเมื่อส่งอีเมลรีเซ็ตรหัสผ่านสำเร็จ",
    }),
});

export const ResetPasswordRequestSchema = z.object({
  token: z
    .string()
    .openapi({
      example: "reset_token_here",
      description: "โทเคนสำหรับรีเซ็ตรหัสผ่าน",
    }),
  password: z
    .string()
    .min(8)
    .openapi({
      example: "newpassword123",
      description: "รหัสผ่านใหม่สำหรับรีเซ็ตรหัสผ่าน",
    }),
});

export const ResetPasswordResponseSchema = z.object({
  message: z
    .string()
    .openapi({
      example: "Password reset successfully",
      description: "ข้อความแสดงผลเมื่อรีเซ็ตรหัสผ่านสำเร็จ",
    }),
});

export const forgetPasswordRoute = createRoute({
  method: "post",
  path: "/auth/forget-password",
  tags: ["Authentication"],
  summary: "ส่งคำขอรีเซ็ตรหัสผ่านสำหรับผู้ใช้งาน",
  description: "ส่งคำขอรีเซ็ตรหัสผ่านสำหรับผู้ใช้งาน",
  request: {
    body: {
      content: {
        "application/json": {
          schema: ForgetPasswordRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: ForgetPasswordResponseSchema,
        },
      },
      description: "Password reset email sent",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - missing email",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - user not found",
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

export const resetPasswordRoute = createRoute({
  method: "post",
  path: "/auth/reset-password",
  tags: ["Authentication"],
  summary: "รีเซ็ตรหัสผ่านสำหรับผู้ใช้งาน",
  description: "รีเซ็ตรหัสผ่านสำหรับผู้ใช้งาน",
  request: {
    body: {
      content: {
        "application/json": {
          schema: ResetPasswordRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: ResetPasswordResponseSchema,
        },
      },
      description: "Password reset successfully",
    },
    400: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Bad request - missing or invalid token/password",
    },
    401: {
      content: {
        "application/json": {
          schema: ErrorSchema,
        },
      },
      description: "Unauthorized - invalid or expired token",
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
