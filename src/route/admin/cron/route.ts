// app.post('/admin/cron/cleanup-sessions', cronController.triggerSessionCleanup)
// app.post('/admin/cron/start-task', cronController.startTask)
// app.post('/admin/cron/stop-task', cronController.stopTask)
// app.post('/admin/cron/execute-task', cronController.executeTask)

import logger from "@/config/logger";
import {
  BAD_REQUEST,
  INTERNAL_SERVER_ERROR,
  OK,
} from "@/constants/http-status";
import { adminRequired, authRequired } from "@/middleware/auth";
import { cronService } from "@/service";
import ErrorMessage from "@/util/ErrorMessage";
import { OpenAPIHono } from "@hono/zod-openapi";

import { Context } from "hono";
import {
  executeCronTaskRoute,
  getCronStatusRoute,
  startCronTaskRoute,
  stopCronTaskRoute,
  triggerSessionCleanupRoute,
} from "./schema";

const app = new OpenAPIHono();

app.use("/admin/cron/*", authRequired);
app.use("/admin/cron/*", adminRequired);

app.openapi(getCronStatusRoute, async (c: Context) => {
  try {
    const status = cronService.getTasksStatus();
    return c.json(
      {
        success: true,
        tasks: status,
        message: "Cron job status retrieved successfully",
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Get cron status error");
    return c.json(
      new ErrorMessage("Failed to get cron status"),
      INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(triggerSessionCleanupRoute, async (c: Context) => {
  try {
    logger.info("Manual session cleanup triggered");
    const success = await cronService.runTaskNow("cleanup-expired-sessions");
    if (!success) {
      return c.json(
        new ErrorMessage("Failed to execute session cleanup"),
        BAD_REQUEST
      );
    }
    return c.json(
      {
        success: true,
        message: "Session cleanup executed successfully",
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Manual session cleanup error");
    return c.json(
      new ErrorMessage("Failed to execute session cleanup"),
      INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(startCronTaskRoute, async (c: Context) => {
  try {
    const { taskName } = await c.req.json();
    if (!taskName) {
      return c.json(new ErrorMessage("Task name is required"), BAD_REQUEST);
    }
    const success = cronService.startTask(taskName);
    if (!success) {
      return c.json(
        new ErrorMessage("Task not found or failed to start"),
        BAD_REQUEST
      );
    }
    logger.info({ taskName }, "Cron task started manually");
    return c.json(
      {
        success: true,
        message: `Task '${taskName}' started successfully`,
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Start task error");
    return c.json(
      new ErrorMessage("Failed to start task"),
      INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(stopCronTaskRoute, async (c: Context) => {
  try {
    const { taskName } = await c.req.json();
    if (!taskName) {
      return c.json(new ErrorMessage("Task name is required"), BAD_REQUEST);
    }
    const success = cronService.stopTask(taskName);
    if (!success) {
      return c.json(
        new ErrorMessage("Task not found or failed to stop"),
        BAD_REQUEST
      );
    }
    logger.info({ taskName }, "Cron task stopped manually");
    return c.json(
      {
        success: true,
        message: `Task '${taskName}' stopped successfully`,
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Stop task error");
    return c.json(
      new ErrorMessage("Failed to stop task"),
      INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(executeCronTaskRoute, async (c: Context) => {
  try {
    const { taskName } = await c.req.json();
    if (!taskName) {
      return c.json(new ErrorMessage("Task name is required"), BAD_REQUEST);
    }
    const success = await cronService.runTaskNow(taskName);
    if (!success) {
      return c.json(
        new ErrorMessage("Task not found or failed to execute"),
        BAD_REQUEST
      );
    }
    logger.info({ taskName }, "Cron task executed manually");
    return c.json(
      {
        success: true,
        message: `Task '${taskName}' executed successfully`,
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Execute task error");
    return c.json(
      new ErrorMessage("Failed to execute task"),
      INTERNAL_SERVER_ERROR
    );
  }
});

export default app;
