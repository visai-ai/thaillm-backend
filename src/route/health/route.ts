import { Context } from "hono";
import { healthService } from "@/service/healthService";
import { HTTP_STATUS } from "@/constants/http-status";
import ErrorMessage from "@/util/ErrorMessage";
import { OpenAPIHono } from "@hono/zod-openapi";
import { getHealthRoute } from "./schema";

const app = new OpenAPIHono();

app.openapi(getHealthRoute, async (c: Context) => {
  try {
    const healthStatus = await healthService.getHealthStatus();
    return c.json(healthStatus, HTTP_STATUS.OK);
  } catch (error) {
    return c.json(
      new ErrorMessage("Failed to get health status"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

export default app;
