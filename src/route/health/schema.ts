import { z } from 'zod'
import { createRoute } from '@hono/zod-openapi'

export const HealthSchema = z.object({
  status: z.string().openapi({ example: 'healthy', description: 'สถานะของแอปพลิเคชัน' }),
  timestamp: z.string().openapi({ example: '2024-01-01T00:00:00Z', description: 'เวลาปัจจุบันตามมาตรฐาน ISO 8601' }),
  uptime: z.number().openapi({ example: 123.45, description: 'ระยะเวลาที่ระบบทำงานต่อเนื่อง (หน่วยเป็นวินาที)' }),
})

export const getHealthRoute = createRoute({
  method: 'get',
  path: '/health',
  tags: ['Health'],
  summary: 'ตรวจสอบสถานะของแอปพลิเคชัน',
  description: 'ตอบกลับสถานะของแอปพลิเคชันรวมถึงระยะเวลาที่ระบบทำงานต่อเนื่อง (uptime) และเวลาปัจจุบัน ณ ขณะนั้น (timestamp)',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: HealthSchema,
        },
      },
      description: 'Health status retrieved successfully',
    },
    500: {
      content: {
        'application/json': {
          schema: z.object({
            error: z.string().openapi({ example: 'Failed to get health status', description: 'ข้อความอธิบายข้อผิดพลาด' }),
          }),
        },
      },
      description: 'Internal server error',
    },
  },
})
