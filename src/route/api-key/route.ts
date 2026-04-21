import { BAD_REQUEST, NOT_FOUND, OK } from "@/constants/http-status";
import { authRequired, UserAuth } from "@/middleware/auth";
import { apiKeyService } from "@/service/apiKeyService";
import { AppError } from "@/util/error";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import {
  createApiKeyRoute,
  CreateApiKeySchema,
  deleteApiKeyRoute,
  getApiKeyByIdRoute,
  listApiKeysRoute,
  regenerateApiKeyRoute,
  updateApiKeyRoute,
  UpdateApiKeySchema,
} from "./schema";

const app = new OpenAPIHono();

app.use("/api-keys/*", authRequired);

app.openapi(listApiKeysRoute, async (c: Context) => {
  const page = parseInt(c.req.query("page") || "1", 10);
  const limit = parseInt(c.req.query("limit") || "20", 10);
  const safePage = Math.max(1, page || 1);
  const safeLimit = Math.min(Math.max(1, limit || 20), 100);
  const sortBy = c.req.query("sortBy") || "createdAt";
  const sortOrder = (c.req.query("sortOrder") || "desc") as "asc" | "desc";
  const user = c.get("user") as UserAuth;
  const result = await apiKeyService.list(user.id, {
    page: safePage,
    limit: safeLimit,
    sortBy,
    sortOrder,
  });
  return c.json(result, OK);
});

app.openapi(getApiKeyByIdRoute, async (c: Context) => {
  const id = c.req.param("id");
  const user = c.get("user") as UserAuth;
  const data = await apiKeyService.getById(id, user.id);
  if (!data) return c.json(AppError.NOT_FOUND.toJSON(), NOT_FOUND);
  return c.json(data, OK);
});

app.openapi(createApiKeyRoute, async (c: Context) => {
  const body = await c.req.json();
  const parse = CreateApiKeySchema.safeParse(body);
  if (!parse.success) {
    const err = AppError.BAD_REQUEST;
    err.details = parse.error.errors;
    err.error = "Invalid request body";
    return c.json(err.toJSON(), BAD_REQUEST);
  }
  const user = c.get("user") as UserAuth;
  const created = await apiKeyService.create({
    userId: user.id,
    name: parse.data.name,
    isActivated: parse.data.isActivated,
    usageLimit: parse.data.usageLimit ?? null,
    limitPeriod: parse.data.limitPeriod ?? null,
  });
  return c.json(created, OK);
});

app.openapi(updateApiKeyRoute, async (c: Context) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const parse = UpdateApiKeySchema.safeParse(body);
  if (!parse.success) {
    const err = AppError.BAD_REQUEST;
    err.details = parse.error.errors;
    err.error = "Invalid request body";
    return c.json(err.toJSON(), BAD_REQUEST);
  }
  const user = c.get("user") as UserAuth;
  const updated = await apiKeyService.update(id, user.id, parse.data);
  if (!updated) return c.json(AppError.NOT_FOUND.toJSON(), NOT_FOUND);
  return c.json(updated, OK);
});

app.openapi(regenerateApiKeyRoute, async (c: Context) => {
  const id = c.req.param("id");
  const user = c.get("user") as UserAuth;
  const updated = await apiKeyService.regenerate(id, user.id);
  if (!updated) return c.json(AppError.NOT_FOUND.toJSON(), NOT_FOUND);
  return c.json(updated, OK);
});

app.openapi(deleteApiKeyRoute, async (c: Context) => {
  const id = c.req.param("id");
  const user = c.get("user") as UserAuth;
  const success = await apiKeyService.delete(id, user.id);
  if (!success) return c.json(AppError.NOT_FOUND.toJSON(), NOT_FOUND);
  return c.json({ message: "API key deleted" }, OK);
});

export default app;
