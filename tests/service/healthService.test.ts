import { healthService } from "@/service/healthService";
import { describe, expect, it } from "vitest";

describe("HealthService", () => {
  describe("getHealthStatus", () => {
    it("should return health status with uptime", async () => {
      const result = await healthService.getHealthStatus();

      expect(result).toHaveProperty("status");
      expect(result).toHaveProperty("timestamp");
      expect(result).toHaveProperty("uptime");
      expect(result.status).toBe("healthy");
      expect(typeof result.uptime).toBe("number");
      expect(result.uptime).toBeGreaterThanOrEqual(0);
      expect(result.timestamp).toBeDefined();
    });

    it("should return a valid ISO timestamp", async () => {
      const result = await healthService.getHealthStatus();

      expect(() => new Date(result.timestamp)).not.toThrow();
      expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
    });
  });
});
