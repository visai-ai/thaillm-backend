import { BAD_REQUEST, CREATED, OK, UNAUTHORIZED } from "@/constants/http-status";
import { apiKeyRequired } from "@/middleware/auth";
import { aiCreateAppointmentRoute, aiCreateAppointmentSchema, aiListAppointmentsRoute, appointmentSchema, GetAllAppointmentsResponse, GetAllAppointmentsType } from "@/route/appointment/schema";
import { appointmentService } from "@/service/appointmentService";
import { AppError } from "@/util/error";
import { OpenAPIHono, z } from "@hono/zod-openapi";
import { Context } from "hono";

const app = new OpenAPIHono()

app.use("/appointments/*", apiKeyRequired);

app.openapi(aiListAppointmentsRoute, async (c: Context) => {
    const userId = c.req.query('userId');
    if (!userId) {
        return c.json({ message: "userId query parameter is required" }, BAD_REQUEST);
    }
    const page = parseInt(c.req.query('page') || '1', 10);
    const limit = parseInt(c.req.query('limit') || '10', 10);
    const safePage = Math.max(1, page || 1);
    const safeLimit = Math.min(Math.max(1, limit || 10), 100);
    const appointments = await appointmentService.getAppointments({
        userId,
        pagination: {
            page: safePage,
            limit: safeLimit,
        },
    });

    const list: GetAllAppointmentsType = appointments.data.map((appointment) => {
        const item: z.infer<typeof appointmentSchema> = {
            id: appointment.id,
            date: appointment.appointmentDate,
            userId: appointment.userId || '',
            description: appointment.description || '',
            expectedTimeSlot: appointment.expectedTimeSlot || '',
            reason: appointment.reason || '',
            note: appointment.note || null,
        }
        return item
    })
    const response: GetAllAppointmentsResponse = {
        data: list,
        pagination: {
            page: appointments.pagination.page,
            limit: appointments.pagination.limit,
            total: appointments.pagination.total,
            totalPages: appointments.pagination.totalPages,
        }
    }
    return c.json(response, OK);
})

app.openapi(aiCreateAppointmentRoute, async (c: Context) => {
    const body = await c.req.json();
    // validate
    const parseResult = aiCreateAppointmentSchema.safeParse(body);
    if (parseResult.success === false) {
        const errRes = AppError.BAD_REQUEST;
        errRes.details = parseResult.error.errors;
        errRes.error = 'Invalid request body';
        return c.json(errRes.toJSON(), BAD_REQUEST);
    }
    const userID = parseResult.data.userId
    const appointment = await appointmentService.createAppointment({
        appointmentDate: body.date,
        userId: userID,
        description: body.description,
        expectedTimeSlot: body.expectedTimeSlot,
        reason: body.reason,
        note: body.note || null,
        status: body.status || '',
        departmentName: body.departmentName || null,
        hospitalName: body.hospitalName || null,
        hospitalEmail: body.hospitalEmail || null,
    });
    const res: z.infer<typeof appointmentSchema> = {
        id: appointment.id,
        date: appointment.appointmentDate,
        userId: appointment.userId || '',
        description: appointment.description || '',
    };
    return c.json(res, CREATED);
})

export default app