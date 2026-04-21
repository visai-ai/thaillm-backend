import { ErrorSchema } from "@/schemas/errorSchemas";
import { createRoute, z } from "@hono/zod-openapi";

export const getCronStatusResponseSchema = z.object({
    success: z.boolean().openapi({ example: true, description: 'สถานะการทำงาน' }),
    tasks: z.record(z.string(), z.string()).openapi({ description: 'รายการ task' }),
    message: z.string().openapi({ example: 'Cron job status retrieved successfully', description: 'ข้อความแสดงผลเมื่อรับข้อมูลสำเร็จ' })
})


export type GetCronStatusResponse = z.infer<typeof getCronStatusResponseSchema>;

export const getCronStatusRoute = createRoute({
    tags: ['Cron'],
    method: 'get',
    security: [
        {
            BearerAuth: []
        }
    ],
    path: '/admin/cron/status',
    summary: 'เช็คสถานะ cron job',
    description: 'เช็คสถานะ cron job',
    request: {},
    responses: {
        200: {
            description: 'Cron job status retrieved successfully',
            content: {
                'application/json': {
                    schema: getCronStatusResponseSchema,
                },
            },
        },
        500: {
            description: 'Internal server error',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
    },
});



export const triggerSessionCleanupRoute = createRoute({
    tags: ['Cron'],
    method: 'post',
    security: [
        {
            BearerAuth: []
        }
    ],
    path: '/admin/cron/cleanup-sessions',
    summary: 'สั่งทำงาน cron job สำหรับทำความสะอาดเซสชัน',
    description: 'สั่งทำงาน cron job สำหรับทำความสะอาดเซสชัน',
    request: {},
    responses: {
        200: {
            description: 'Session cleanup triggered successfully',
            content: {
                'application/json': {
                    schema: z.object({
                        success: z.boolean().openapi({ example: true, description: 'สถานะการทำงาน' }),
                        message: z.string().openapi({ example: 'Session cleanup triggered successfully', description: 'ข้อความแสดงผลเมื่อทำงานสำเร็จ' }),
                    }),
                },
            },
        },
        400: {
            description: 'Bad request',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
        500: {
            description: 'Internal server error',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
    },
});

export const startCronTaskRoute = createRoute({
    tags: ['Cron'],
    method: 'post',
    security: [
        {
            BearerAuth: []
        }
    ],
    path: '/admin/cron/start-task',
    summary: 'สั่งเริ่มทำงาน cron job',
    description: 'สั่งเริ่มทำงาน cron job',
    request: {
        body: {
            content: {
                'application/json': {
                    schema: z.object({
                        taskName: z.string().openapi({ example: 'sessionCleanup', description: 'ชื่อ task' }),
                    }),
                },
            },
        },
    },
    responses: {
        200: {
            description: 'Cron task started successfully',
            content: {
                'application/json': {
                    schema: z.object({
                        success: z.boolean().openapi({ example: true, description: 'สถานะการทำงาน' }),
                        message: z.string().openapi({ example: 'Cron task started successfully', description: 'ข้อความแสดงผลเมื่อทำงานสำเร็จ' }),
                    }),
                },
            },
        },
        400: {
            description: 'Bad request',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
        500: {
            description: 'Internal server error',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
    },
});

export const stopCronTaskRoute = createRoute({
    tags: ['Cron'],
    method: 'post',
    security: [
        {
            BearerAuth: []
        }
    ],
    path: '/admin/cron/stop-task',
    summary: 'หยุดทำงาน cron job',
    description: 'หยุดทำงาน cron job',
    request: {
        body: {
            content: {
                'application/json': {
                    schema: z.object({
                        taskName: z.string().openapi({ example: 'sessionCleanup', description: 'ชื่อ task' })
                    }),
                },
            },
        },
    },
    responses: {
        200: {
            description: 'Cron task stopped successfully',
            content: {
                'application/json': {
                    schema: z.object({
                        success: z.boolean().openapi({ example: true, description: 'สถานะการทำงาน' }),
                        message: z.string().openapi({ example: 'Cron task stopped successfully', description: 'ข้อความแสดงผลเมื่อทำงานสำเร็จ' }),
                    }),
                },
            },
        },
        400: {
            description: 'Bad request',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
        500: {
            description: 'Internal server error',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
    },
});


export const executeCronTaskRoute = createRoute({
    tags: ['Cron'],
    method: 'post',
    security: [
        {
            BearerAuth: []
        }
    ],
    path: '/admin/cron/execute-task',
    summary: 'สั่ง cron job ทำงานทันที',
    description: 'สั่ง cron job ทำงานทันที',
    request: {
        body: {
            content: {
                'application/json': {
                    schema: z.object({
                        taskName: z.string().openapi({ example: 'sessionCleanup', description: 'ชื่อ task' })
                    }),
                },
            },
        },
    },
    responses: {
        200: {
            description: 'Cron task executed successfully',
            content: {
                'application/json': {
                    schema: z.object({
                        success: z.boolean().openapi({ example: true, description: 'สถานะการทำงาน' }),
                        message: z.string().openapi({ example: 'Cron task executed successfully', description: 'ข้อความแสดงผลเมื่อทำงานสำเร็จ' }),
                    }),
                },
            },
        },
        400: {
            description: 'Bad request',
            content: {
                'application/json': {

                    schema: ErrorSchema,
                },
            },
        },
        500: {
            description: 'Internal server error',
            content: {
                'application/json': {
                    schema: ErrorSchema,
                },
            },
        },
    },
});