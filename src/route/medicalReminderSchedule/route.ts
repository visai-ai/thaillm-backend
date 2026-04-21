import logger from "@/config/logger";
import { CREATED, HTTP_STATUS, OK } from "@/constants/http-status";
import { authRequired, UserAuth } from "@/middleware/auth";
import { medicalReminderResponseService } from "@/service/medicalReminderResponseService";
import { medicalReminderScheduleService } from "@/service/medicalReminderScheduleService";
import { AppError, ErrorResponse } from "@/util/error";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import {
  CreateMedicalReminderRequestSchema as CreateMedicalReminderRequest,
  createMedicalReminderRoute,
  deleteMedicalReminderRoute,
  GetAllMedicalRemindersResponse,
  getAllMedicalRemindersRoute,
  getHistoryMedicalReminderRoute,
  GetHistoryMedicalReminderScheduleTimePagination,
  GetMedicalReminderByIdResponse,
  getMedicalReminderByIdRoute,
  MakeResponseMedicalReminderResponse,
  makeResponseMedicalReminderRoute,
  makeResponsetMedicalReminderRequestSchema,
  MedicalReminderScheduleEntity,
  UpComingMedicalReminderScheduleTimeResponse,
  upCommingMedicalReminderRoute,
  UpdateMedicalReminderRequestSchema as UpdateMedicalReminderRequest,
  updateMedicalReminderRoute,
} from "./schema";

const app = new OpenAPIHono();

app.use("/medical-reminders/*", authRequired);

app.openapi(makeResponseMedicalReminderRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const parsedBody = makeResponsetMedicalReminderRequestSchema.parse(
      await c.req.json()
    );

    const result =
      await medicalReminderResponseService.makeResponseMedicalReminder(
        parsedBody.instanceId,
        parsedBody.responseType,
        user.id,
        { postponeUntil: parsedBody.postponeUntil || undefined }
      );
    const res: MakeResponseMedicalReminderResponse = {
      id: result.id,
      instanceId: result.id,
      scheduleId: result.scheduleId,
      scheduleTimeId: result.scheduleTimeId,
      response: result.status,
      reminderTime: result.reminderTime,
      respondedAt: result.respondedAt || undefined,
    };
    return c.json(res, HTTP_STATUS.OK);
  } catch (error) {
    logger.error({ error }, "Error in makeResponse");
    if (error instanceof ErrorResponse) {
      return c.json(error.toJSON(), (error.httpStatus || HTTP_STATUS.INTERNAL_SERVER_ERROR) as any);
    }
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(getHistoryMedicalReminderRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const page = c.req.query("page") ? Number(c.req.query("page")) : 1;
    const limit = c.req.query("limit") ? Number(c.req.query("limit")) : 10;
    const sortBy = c.req.query("sortBy") ?? "updatedAt";
    const sortOrderQuery = c.req.query("sortOrder");
    const sortOrder = sortOrderQuery === "asc" ? "asc" : "desc";
    const historyReminders =
      await medicalReminderScheduleService.getHistoryMedicalReminder(user.id, {
        page,
        limit,
        sortBy,
        sortOrder,
      });
    const resp: GetHistoryMedicalReminderScheduleTimePagination = {
      list: historyReminders.data.map((reminder) => ({
        id: reminder.id,
        medicalName: reminder.medicalName,
        scheduleTimeStatus: reminder.scheduleTimeStatus,
        mealPeriod: reminder.mealPeriod,
        mealTiming: reminder.mealTiming,
        scheduleTimeId: reminder.scheduleTimeId,
        updatedAt: reminder.updatedAt,
      })),
      pagination: {
        page: historyReminders.pagination.page,
        totalItems: historyReminders.pagination.total,
        totalPages: historyReminders.pagination.totalPages,
      },
    };
    return c.json(resp, HTTP_STATUS.OK);
  } catch (error) {
    logger.error({ error }, "Error fetching history medical reminders");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(upCommingMedicalReminderRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const upcomingReminders =
      await medicalReminderScheduleService.getUpcomingMedicalReminders(user.id);
    const resp: UpComingMedicalReminderScheduleTimeResponse = {
      list: upcomingReminders,
    };
    return c.json(resp, HTTP_STATUS.OK);
  } catch (error) {
    logger.error({ error }, "Error fetching upcoming medical reminders");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(getAllMedicalRemindersRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const reminders = await medicalReminderScheduleService.listMedicalReminders(
      {
        userId: user.id,
      }
    );
    const resp: GetAllMedicalRemindersResponse = {
      list: reminders,
    };
    return c.json(resp, HTTP_STATUS.OK);
  } catch (error) {
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(getMedicalReminderByIdRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const id = c.req.param("id");
    const reminder =
      await medicalReminderScheduleService.getMedicalReminderById(id, {
        userId: user.id,
      });
    if (!reminder) {
      return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
    }
    const resp: GetMedicalReminderByIdResponse = {
      item: reminder,
    };
    return c.json(resp, HTTP_STATUS.OK);
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === HTTP_STATUS.NOT_FOUND) {
        return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
      }
    }
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(createMedicalReminderRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const parsedBody = {
      ...CreateMedicalReminderRequest.parse(await c.req.json()),
    };
    // inject user ID from auth middleware`
    parsedBody.userId = user.id;
    const newReminder =
      await medicalReminderScheduleService.createMedicalReminder(parsedBody);
    const resp: MedicalReminderScheduleEntity = {
      id: newReminder.id,
      status: newReminder.status,
      userId: user.id,
    };
    return c.json(resp, CREATED);
  } catch (error) {
    logger.error(error, "Error creating medical reminder");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(updateMedicalReminderRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const id = c.req.param("id");
    const parsedBody = {
      ...UpdateMedicalReminderRequest.parse(await c.req.json()),
    };
    parsedBody.userId = user.id;
    const updatedReminder =
      await medicalReminderScheduleService.updateMedicalReminder(
        id,
        parsedBody
      );
    if (!updatedReminder) {
      return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
    }
    const resp: MedicalReminderScheduleEntity = {
      id: updatedReminder.id,
      status: updatedReminder.status,
      userId: updatedReminder.userId || "",
    };
    return c.json(resp, HTTP_STATUS.OK);
  } catch (error) {
    logger.error({ error }, "Error updating medical reminder");
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(deleteMedicalReminderRoute, async (c: Context) => {
  try {
    const user = c.get("user") as UserAuth;
    const id = c.req.param("id");
    const deletedReminder =
      await medicalReminderScheduleService.deleteMedicalReminder(id, user.id);
    if (!deletedReminder) {
      return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
    }
    return c.json(
      {
        message: "Medical reminder deleted successfully",
        reminder: deletedReminder,
      },
      OK
    );
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === HTTP_STATUS.NOT_FOUND) {
        return c.json(AppError.NOT_FOUND.toJSON(), HTTP_STATUS.NOT_FOUND);
      } else if (error.httpStatus === HTTP_STATUS.FORBIDDEN) {
        return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
      }
    }
    return c.json(
      AppError.INTERNAL_SERVER_ERROR.toJSON(),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

export default app;
