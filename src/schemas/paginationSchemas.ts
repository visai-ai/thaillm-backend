import { z } from "zod";

/**
 * Schema for pagination query parameters
 */
export const PaginationQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .default("1")
    .transform((val) => Math.max(1, parseInt(val, 10) || 1))
    .openapi({
      example: "1",
      description: "เลขหน้า (เริ่มต้นที่เลข 1)",
    }),
  limit: z
    .string()
    .optional()
    .default("20")
    .transform((val) => Math.min(100, Math.max(1, parseInt(val, 10) || 20)))
    .openapi({
      example: "20",
      description: "จำนวนรายการต่อหน้า (สูงสุด 100 รายการ)",
    }),
});

/**
 * Schema for pagination metadata in responses
 */
export const PaginationMetaSchema = z.object({
  page: z.number().min(1).openapi({
    example: 1,
    description: "Current page number",
  }),
  limit: z.number().min(1).max(100).openapi({
    example: 20,
    description: "Number of items per page",
  }),
  totalItems: z.number().min(0).openapi({
    example: 150,
    description: "Total number of items",
  }),
  totalPages: z.number().min(0).openapi({
    example: 8,
    description: "Total number of pages",
  }),
  hasNextPage: z.boolean().openapi({
    example: true,
    description: "Whether there is a next page",
  }),
  hasPrevPage: z.boolean().openapi({
    example: false,
    description: "Whether there is a previous page",
  }),
});

/**
 * Generic paginated response schema factory
 * @param itemSchema - Zod schema for individual items
 * @returns Zod schema for paginated response
 */
export function createPaginatedResponseSchema<T extends z.ZodTypeAny>(
  itemSchema: T
) {
  return z.object({
    list: z.array(itemSchema).openapi({
      description: "อาร์เรย์ของรายการสำหรับหน้าปัจจุบัน",
    }),
    pagination: PaginationMetaSchema.openapi({
      description: "ข้อมูลการแบ่งหน้าสำหรับหน้าปัจจุบัน",
    }),
  });
}

/**
 * Schema for cursor-based pagination query parameters (for future use)
 */
export const CursorPaginationQuerySchema = z.object({
  cursor: z.string().optional().openapi({
    example: "eyJpZCI6IjEyMyJ9",
    description: "Cursor for pagination (base64 encoded)",
  }),
  limit: z
    .string()
    .optional()
    .default("20")
    .transform((val) => Math.min(100, Math.max(1, parseInt(val, 10) || 20)))
    .openapi({
      example: "20",
      description: "Number of items to return (max 100)",
    }),
  direction: z
    .enum(["forward", "backward"])
    .optional()
    .default("forward")
    .openapi({
      example: "forward",
      description: "Direction to paginate",
    }),
});

/**
 * Schema for cursor-based pagination metadata (for future use)
 */
export const CursorPaginationMetaSchema = z.object({
  nextCursor: z.string().nullable().openapi({
    example: "eyJpZCI6IjE0NSJ9",
    description: "Cursor for the next page (null if no more pages)",
  }),
  prevCursor: z.string().nullable().openapi({
    example: "eyJpZCI6IjEwMSJ9",
    description: "Cursor for the previous page (null if first page)",
  }),
  hasMore: z.boolean().openapi({
    example: true,
    description: "Whether there are more items in the requested direction",
  }),
  limit: z.number().min(1).max(100).openapi({
    example: 20,
    description: "Number of items requested",
  }),
});

/**
 * Generic cursor-based paginated response schema factory (for future use)
 * @param itemSchema - Zod schema for individual items
 * @returns Zod schema for cursor-based paginated response
 */
export function createCursorPaginatedResponseSchema<T extends z.ZodTypeAny>(
  itemSchema: T
) {
  return z.object({
    list: z.array(itemSchema).openapi({
      description: "Array of items",
    }),
    pagination: CursorPaginationMetaSchema.openapi({
      description: "Cursor-based pagination metadata",
    }),
  });
}

// Export common pagination schemas for direct use
export const PaginatedUsersResponseSchema = createPaginatedResponseSchema(
  z.object({
    id: z.string(),
    email: z.string().email(),
    firstName: z.string(),
    lastName: z.string(),
    roles: z.array(z.string()),
    isActive: z.boolean(),
    createdAt: z.string().nullable(),
    updatedAt: z.string().nullable(),
    verifiedAt: z.string().nullable(),
    acceptTermOfUseAt: z.string().nullable(),
  })
);
