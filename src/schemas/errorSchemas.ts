import { z } from 'zod'

/**
 * Standard error response schema
 */
export const ErrorSchema = z.object({
  error: z.string().openapi({
    example: 'An error occurred',
    description: 'ข้อความอธิบายข้อผิดพลาด'
  }),
  timestamp: z.string().optional().openapi({
    example: '2023-01-01T00:00:00.000Z',
    description: 'เวลาที่เกิดข้อผิดพลาดตามมาตรฐาน ISO 8601'
  }),
  code: z.string().optional().openapi({
    example: 'VALIDATION_ERROR',
    description: 'รหัสข้อผิดพลาดสำหรับการตรวจสอบข้อมูล'
  }),
  details: z.any().optional().openapi({
    example: { field: 'email', message: 'Invalid email format' },
    description: 'รายละเอียดข้อผิดพลาดเพิ่มเติมสำหรับการตรวจสอบข้อมูล'
  }),
})

/**
 * Validation error schema for detailed field-level errors
 */
export const ValidationErrorSchema = z.object({
  error: z.string().openapi({
    example: 'Validation failed',
    description: 'General validation error message'
  }),
  code: z.literal('VALIDATION_ERROR').openapi({
    example: 'VALIDATION_ERROR',
    description: 'Error code for validation failures'
  }),
  details: z.array(z.object({
    field: z.string().openapi({
      example: 'email',
      description: 'Field name that failed validation'
    }),
    message: z.string().openapi({
      example: 'Invalid email format',
      description: 'Specific validation error message'
    }),
    code: z.string().optional().openapi({
      example: 'INVALID_FORMAT',
      description: 'Specific validation error code'
    }),
  })).openapi({
    description: 'Array of field-specific validation errors'
  }),
})

/**
 * Authentication error schema
 */
export const AppErrorchema = z.object({
  error: z.string().openapi({
    example: 'Authentication required',
    description: 'Authentication error message'
  }),
  code: z.enum(['MISSING_TOKEN', 'INVALID_TOKEN', 'EXPIRED_TOKEN', 'INSUFFICIENT_PERMISSIONS']).openapi({
    example: 'INVALID_TOKEN',
    description: 'Specific authentication error code'
  }),
})

/**
 * Not found error schema
 */
export const NotFoundErrorSchema = z.object({
  error: z.string().openapi({
    example: 'Resource not found',
    description: 'Not found error message'
  }),
  code: z.literal('NOT_FOUND').openapi({
    example: 'NOT_FOUND',
    description: 'Error code for not found resources'
  }),
  resource: z.string().optional().openapi({
    example: 'user',
    description: 'Type of resource that was not found'
  }),
  id: z.string().optional().openapi({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'ID of the resource that was not found'
  }),
})

/**
 * Conflict error schema (for duplicates, etc.)
 */
export const ConflictErrorSchema = z.object({
  error: z.string().openapi({
    example: 'Resource already exists',
    description: 'Conflict error message'
  }),
  code: z.literal('CONFLICT').openapi({
    example: 'CONFLICT',
    description: 'Error code for conflicts'
  }),
  field: z.string().optional().openapi({
    example: 'email',
    description: 'Field that caused the conflict'
  }),
  value: z.string().optional().openapi({
    example: 'user@example.com',
    description: 'Value that caused the conflict'
  }),
})

/**
 * Rate limit error schema
 */
export const RateLimitErrorSchema = z.object({
  error: z.string().openapi({
    example: 'Rate limit exceeded',
    description: 'Rate limit error message'
  }),
  code: z.literal('RATE_LIMIT_EXCEEDED').openapi({
    example: 'RATE_LIMIT_EXCEEDED',
    description: 'Error code for rate limit violations'
  }),
  retryAfter: z.number().optional().openapi({
    example: 60,
    description: 'Seconds to wait before retrying'
  }),
})

/**
 * Server error schema
 */
export const ServerErrorSchema = z.object({
  error: z.string().openapi({
    example: 'Internal server error',
    description: 'Server error message'
  }),
  code: z.literal('INTERNAL_ERROR').openapi({
    example: 'INTERNAL_ERROR',
    description: 'Error code for server errors'
  }),
  requestId: z.string().optional().openapi({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Unique request ID for tracking'
  }),
})

/**
 * Common HTTP error responses for OpenAPI routes
 */
export const CommonErrorResponses = {
  400: {
    content: {
      'application/json': {
        schema: ValidationErrorSchema,
      },
    },
    description: 'Bad request - validation errors',
  },
  401: {
    content: {
      'application/json': {
        schema: AppErrorchema,
      },
    },
    description: 'Unauthorized - authentication required',
  },
  403: {
    content: {
      'application/json': {
        schema: AppErrorchema,
      },
    },
    description: 'Forbidden - insufficient permissions',
  },
  404: {
    content: {
      'application/json': {
        schema: NotFoundErrorSchema,
      },
    },
    description: 'Not found - resource does not exist',
  },
  409: {
    content: {
      'application/json': {
        schema: ConflictErrorSchema,
      },
    },
    description: 'Conflict - resource already exists',
  },
  429: {
    content: {
      'application/json': {
        schema: RateLimitErrorSchema,
      },
    },
    description: 'Too many requests - rate limit exceeded',
  },
  500: {
    content: {
      'application/json': {
        schema: ServerErrorSchema,
      },
    },
    description: 'Internal server error',
  },
} as const
