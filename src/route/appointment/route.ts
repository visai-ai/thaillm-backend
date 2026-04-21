import logger from "@/config/logger";
import { BAD_REQUEST, NOT_FOUND, OK } from "@/constants/http-status";
import { authRequired, UserAuth } from "@/middleware/auth";
import {
  appointmentService,
  cancelAppointmentWithCheck,
} from "@/service/appointmentService";
import type { AlternativeDate } from "@/repository/appointmentsRepository";
import { AppError, ErrorResponse } from "@/util/error";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import { z } from "zod";
import { chatConversationRepository } from "@/repository/chatConversationRepository";
import { prescreenService } from "@/service/prescreenService";
import {
  appointmentSchema,
  createAppointmentRoute,
  createAppointmentSchema,
  deleteAppointmentRoute,
  GetAllAppointmentsResponse,
  getAllAppointmentsRoute,
  GetAllAppointmentsType,
  getAllHospitalsRoute,
  getAppointmentByIdRoute,
  getPrescreenPrefillRoute,
  getPrescreenResultsRoute,
  updateAppointmentRoute,
  updateAppointmentSchema,
} from "./schema";

// Symptom name cache — fetched from prescreen API on first use
let symptomMapPromise: Promise<Map<string, string>> | null = null;

function getSymptomMap(): Promise<Map<string, string>> {
  if (symptomMapPromise) return symptomMapPromise;
  symptomMapPromise = prescreenService
    .getSymptoms()
    .then((symptoms) => {
      const m = new Map(symptoms.map((s) => [s.name, s.name_th]));
      logger.info(`Loaded ${m.size} symptoms from prescreen API`);
      return m;
    })
    .catch((error) => {
      logger.warn(
        { error },
        "Failed to fetch symptoms from prescreen API, symptom names will show as English"
      );
      symptomMapPromise = null; // allow retry on next request
      return new Map<string, string>();
    });
  return symptomMapPromise;
}

async function resolveSymptomThai(englishName: string): Promise<string> {
  const map = await getSymptomMap();
  return map.get(englishName) ?? englishName;
}

async function extractSymptomsFromHistory(
  history: any[] | undefined
): Promise<{ primarySymptom: string | null; secondarySymptoms: string[] | null }> {
  if (!Array.isArray(history)) {
    return { primarySymptom: null, secondarySymptoms: null };
  }
  const primaryEntry = history.find((h: any) => h.qid === "primary_symptom");
  const secondaryEntry = history.find(
    (h: any) => h.qid === "secondary_symptoms"
  );

  const primarySymptom =
    typeof primaryEntry?.answer === "string" && primaryEntry.answer
      ? await resolveSymptomThai(primaryEntry.answer)
      : null;

  const secondarySymptoms = Array.isArray(secondaryEntry?.answer)
    ? await Promise.all(
        secondaryEntry.answer.map((s: string) => resolveSymptomThai(s))
      )
    : null;

  return { primarySymptom, secondarySymptoms };
}

const app = new OpenAPIHono();

// Configurable cancellation limit (in hours)
const CANCELLATION_LIMIT_HOURS = 24; // You can move this to a config file if needed

// add middleware for authentication
app.use("/appointments/*", authRequired);

app.openapi(getPrescreenResultsRoute, async (c: Context) => {
  const user = c.get("user") as UserAuth;
  const results =
    await chatConversationRepository.findAllPrescreenResults(user.id);

  const data = await Promise.all(
    results.map(async (r) => {
      const step = r.metadata?.step;
      const { primarySymptom, secondarySymptoms } =
        await extractSymptomsFromHistory(step?.history);
      return {
        id: r.id,
        chatroomId: r.chatroomId,
        chatRoomTitle: r.chatRoomTitle,
        diagnoses: step?.diagnoses || [],
        departments: step?.departments || [],
        severity: step?.severity || null,
        advice: step?.advice || null,
        reason: step?.reason || null,
        terminatedEarly: step?.terminated_early || false,
        primarySymptom,
        secondarySymptoms,
        history: step?.history || [],
        historySummary: step?.historySummary || null,
        createdAt: r.createdAt,
      };
    })
  );

  return c.json({ data }, OK);
});

app.openapi(getPrescreenPrefillRoute, async (c: Context) => {
  const user = c.get("user") as UserAuth;
  const result =
    await chatConversationRepository.findLatestPrescreenWithDiagnoses(user.id);

  if (!result) {
    return c.json(AppError.NOT_FOUND.toJSON(), NOT_FOUND);
  }

  const step = result.metadata?.step;
  const { primarySymptom, secondarySymptoms } = await extractSymptomsFromHistory(
    step?.history
  );
  return c.json(
    {
      diagnoses: step?.diagnoses || [],
      departments: step?.departments || [],
      severity: step?.severity || null,
      reason: step?.reason || null,
      terminatedEarly: step?.terminated_early || false,
      primarySymptom,
      secondarySymptoms,
      history: step?.history || [],
      historySummary: step?.historySummary || null,
    },
    OK
  );
});

app.openapi(getAllHospitalsRoute, async (c: Context) => {
  const result = await appointmentService.listHospitals();

  const resp = {
    list: result.map((hospital) => {
      return {
        id: hospital.id,
        name: hospital.name,
        nameTh: hospital.nameTh,
        address: hospital.address,
        phone: hospital.phone,
        email: hospital.email,
      };
    }),
  };

  return c.json(resp, OK);
});

app.openapi(getAllAppointmentsRoute, async (c: Context) => {
  const page = parseInt(c.req.query("page") || "1", 10);
  const limit = parseInt(c.req.query("limit") || "20", 10);
  const safePage = Math.max(1, page || 1);
  const safeLimit = Math.min(Math.max(1, limit || 20), 100);
  const user = c.get("user") as UserAuth;
  const futureOnly = c.req.query("futureOnly") === "true";
  const historyOnly = c.req.query("historyOnly") === "true";

  const appointments = await appointmentService.getAppointments({
    userId: user.id,
    pagination: {
      page: safePage,
      limit: safeLimit,
    },
    futureOnly,
    historyOnly,
  });

  const list: GetAllAppointmentsType = appointments.data.map((appointment) => {
    const item: z.infer<typeof appointmentSchema> = {
      id: appointment.id,
      date: appointment.appointmentDate,
      userId: appointment.userId || "",
      description: appointment.description || "",
      expectedTimeSlot: appointment.expectedTimeSlot || "",
      reason: appointment.reason || "",
      reasonDetail: appointment.reasonDetail ?? null,
      note: appointment.note || null,
      departmentName: appointment.departmentName || "",
      hospitalName: appointment.hospitalName || "",
      hospitalEmail: appointment.hospitalEmail || "",
      status: appointment.status || "",
      alternativeDates: (appointment.alternativeDates as AlternativeDate[]) || null,
    };
    return item;
  });
  const response: GetAllAppointmentsResponse = {
    data: list,
    pagination: {
      page: appointments.pagination.page,
      limit: appointments.pagination.limit,
      total: appointments.pagination.total,
      totalPages: appointments.pagination.totalPages,
    },
  };
  return c.json(response, 200);
});

app.openapi(getAppointmentByIdRoute, async (c: Context) => {
  const id = c.req.param("id");
  const user = c.get("user") as UserAuth;
  try {
    const appointment = await appointmentService.getAppointmentById(id, {
      userId: user.id,
    });
    if (!appointment) {
      const err = AppError.NOT_FOUND;
      return c.json(err.toJSON(), NOT_FOUND);
    }
    const res: z.infer<typeof appointmentSchema> = {
      id: appointment.id,
      date: appointment.appointmentDate,
      userId: appointment.userId || "",
      description: appointment.description || "",
      expectedTimeSlot: appointment.expectedTimeSlot || "",
      reason: appointment.reason || "",
      reasonDetail: appointment.reasonDetail ?? null,
      note: appointment.note || "",
      departmentName: appointment.departmentName || "",
      hospitalName: appointment.hospitalName || "",
      hospitalEmail: appointment.hospitalEmail || "",
      status: appointment.status || "",
      alternativeDates: (appointment.alternativeDates as AlternativeDate[]) || null,
    };
    return c.json({ data: res }, 200);
  } catch (error) {
    return c.json(AppError.INTERNAL_SERVER_ERROR.toJSON(), 500);
  }
});

app.openapi(createAppointmentRoute, async (c: Context) => {
  const body = await c.req.json();
  // validate
  const parseResult = createAppointmentSchema.safeParse(body);
  if (parseResult.success === false) {
    const errRes = AppError.BAD_REQUEST;
    errRes.details = parseResult.error.errors;
    errRes.error = "Invalid request body";
    return c.json(errRes.toJSON(), BAD_REQUEST);
  }
  const user = c.get("user") as UserAuth;
  const userID = user.id;
  const appointment = await appointmentService.createAppointment({
    appointmentDate: body.date,
    userId: userID,
    description: body.description,
    expectedTimeSlot: body.expectedTimeSlot,
    reason: body.reason,
    reasonDetail: body.reasonDetail || null,
    note: body.note || null,
    status: body.status || "",
    departmentName: body.departmentName || null,
    hospitalName: body.hospitalName || null,
    hospitalEmail: body.hospitalEmail || null,
    alternativeDates: body.alternativeDates || null,
    contactFullName: body.contactFullName,
    contactAge: body.contactAge,
    contactEmail: body.contactEmail,
    contactPhone: body.contactPhone,
  });
  const res: z.infer<typeof appointmentSchema> = {
    id: appointment.id,
    date: appointment.appointmentDate,
    userId: appointment.userId || "",
    description: appointment.description || "",
    hospitalName: appointment.hospitalName || "",
    departmentName: appointment.departmentName || "",
    expectedTimeSlot: appointment.expectedTimeSlot || "",
    note: appointment.note || null,
    reason: appointment.reason || "",
    reasonDetail: appointment.reasonDetail ?? null,
    status: appointment.status || "",
    hospitalEmail: appointment.hospitalEmail || "",
    alternativeDates: (appointment.alternativeDates as AlternativeDate[]) || null,
  };
  return c.json(res, OK);
});

app.openapi(updateAppointmentRoute, async (c: Context) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  // validate
  const parseResult = updateAppointmentSchema.safeParse(body);
  if (parseResult.success === false) {
    const errRes = AppError.BAD_REQUEST;
    errRes.details = parseResult.error.errors;
    errRes.error = "Invalid request body";
    return c.json(errRes.toJSON(), BAD_REQUEST);
  }
  const user = c.get("user") as UserAuth;
  const reqData = parseResult.data;
  try {
    const updated = await appointmentService.updateAppointment(id, {
      appointmentDate: reqData.date || "",
      userId: user.id,
      description: reqData.description,
      expectedTimeSlot: reqData.expectedTimeSlot || "",
      status: reqData.status || "",
      reason: reqData.reason,
      reasonDetail: reqData.reasonDetail || null,
      note: reqData.note || null,
      departmentName: reqData.departmentName || "",
      hospitalName: reqData.hospitalName || "",
      hospitalEmail: reqData.hospitalEmail || "",
      alternativeDates: reqData.alternativeDates || null,
      contactFullName: reqData.contactFullName,
      contactAge: reqData.contactAge,
      contactEmail: reqData.contactEmail,
      contactPhone: reqData.contactPhone,
    });
    if (!updated) {
      return c.json(AppError.NOT_FOUND.toJSON(), 404);
    }
    const res: z.infer<typeof appointmentSchema> = {
      id: updated.id,
      date: updated.appointmentDate,
      userId: updated.userId || "",
      description: updated.description || "",
      departmentName: updated.departmentName || "",
      expectedTimeSlot: updated.expectedTimeSlot || "",
      hospitalName: updated.hospitalName || "",
      note: updated.note || null,
      reason: updated.reason || "",
      reasonDetail: updated.reasonDetail ?? null,
      status: updated.status || "",
      hospitalEmail: updated.hospitalEmail || "",
      alternativeDates: (updated.alternativeDates as AlternativeDate[]) || null,
    };
    return c.json(res, OK);
  } catch (error) {
    logger.error({ error }, "Error updating appointment");
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === NOT_FOUND) {
        return c.json(AppError.NOT_FOUND.toJSON(), NOT_FOUND);
      } else if (error.httpStatus === BAD_REQUEST) {
        return c.json(AppError.BAD_REQUEST.toJSON(), BAD_REQUEST);
      }
    }

    return c.json(AppError.INTERNAL_SERVER_ERROR.toJSON(), 500);
  }
});

app.openapi(deleteAppointmentRoute, async (c: Context) => {
  const id = c.req.param("id");
  const userId = (c.get("user") as UserAuth).id;

  const result = await cancelAppointmentWithCheck(id, userId);

  if (!result.success) {
    if (result.error === "NOT_FOUND") {
      return c.json(AppError.NOT_FOUND.toJSON(), NOT_FOUND);
    } else {
      const errRes = AppError.BAD_REQUEST.toJSON();
      if (result.error) {
        errRes.details = [{ message: result.error }];
      }
      return c.json(errRes, BAD_REQUEST);
    }
  }

  return c.json({ message: "Appointment deleted" }, OK);
});

export default app;
