import logger from "@/config/logger";
import { beforeAll, describe, expect, it, vi } from "vitest";
import app from "../../../src/route/health/route";

beforeAll(() => {
  logger.level = "silent";
});

vi.mock("../../../src/service/healthService", () => ({
  healthService: {
    getHealthStatus: vi.fn(),
  },
}));

describe("Health Route", () => {
  describe("GET /health", () => {
    it("should return 200 with health status", async () => {
      const { healthService } = await import(
        "../../../src/service/healthService"
      );
      const mockHealthStatus = {
        status: "healthy",
        timestamp: new Date().toISOString(),
        uptime: 12345,
      };
      vi.mocked(healthService.getHealthStatus).mockResolvedValue(
        mockHealthStatus
      );

      const res = await app.request("/health", { method: "GET" });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe("healthy");
      expect(body.uptime).toBe(12345);
      expect(body.timestamp).toBeDefined();
    });

    it("should return 500 on service error", async () => {
      const { healthService } = await import(
        "../../../src/service/healthService"
      );
      vi.mocked(healthService.getHealthStatus).mockRejectedValue(
        new Error("Service error")
      );

      const res = await app.request("/health", { method: "GET" });

      expect(res.status).toBe(500);
    });
  });
});
