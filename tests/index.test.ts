import logger from "@/config/logger";
import app from "@/route/health/route";
import { beforeAll, describe, expect, test } from "vitest";

beforeAll(() => {
  logger.level = "silent";
});

describe("Test health check API", async () => {
  test("GET /health", async () => {
    const response = await app.request("/health", {
      method: "GET",
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.status).toEqual("healthy");
  });
});
